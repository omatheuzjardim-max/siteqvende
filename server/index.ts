import "dotenv/config";
import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import session from "express-session";
import createMemoryStore from "memorystore";
import { pool } from "./db";
import { storage } from "./storage";

const MemoryStore = createMemoryStore(session);

const app = express();
const httpServer = createServer(app);

// Trust proxy for rate limiting behind load balancers (Replit, Vercel, etc)
app.set("trust proxy", 1);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

// Session configuration
app.use(
  session({
    store: new MemoryStore({
      checkPeriod: 86400000, // prune expired entries every 24h
    }),
    secret: process.env.SESSION_SECRET || "site_lead_secret_key",
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    },
  })
);

app.use(
  express.json({
    limit: "6mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

// SSR-lite status handling for public blog post routes:
// return real HTTP status for /blog/:slug while still serving the SPA shell.
app.use(async (req, res, next) => {
  try {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    if (req.path.startsWith("/api")) return next();
    if (!/^\/blog\/[^/]+$/.test(req.path)) return next();

    const slug = decodeURIComponent(req.path.replace(/^\/blog\//, "").trim());
    if (!slug) return next();

    const parseJsonValue = <T,>(value: T | string | null | undefined, fallback: T): T => {
      if (value === null || value === undefined) return fallback;
      if (typeof value === "string") {
        try {
          return JSON.parse(value) as T;
        } catch {
          return fallback;
        }
      }
      return value as T;
    };

    const redirectMap = parseJsonValue<Record<string, string>>(
      await storage.getSystemSetting("blog_slug_redirects"),
      {},
    );
    const redirectTarget = typeof redirectMap?.[slug] === "string" ? String(redirectMap[slug]).trim() : "";
    if (redirectTarget) {
      return res.redirect(301, redirectTarget);
    }

    const deletedSlugs = parseJsonValue<any[]>(await storage.getSystemSetting("blog_deleted_slugs"), []);
    const isDeleted = Array.isArray(deletedSlugs) && deletedSlugs.some((entry) => {
      const s = typeof entry === "string" ? entry : entry?.slug;
      return s === slug;
    });
    if (isDeleted) {
      res.locals.spaStatusCode = 410;
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
      return next();
    }

    const post = await storage.getBlogPostBySlug(slug);
    if (!post || post.status !== "published") {
      res.locals.spaStatusCode = 404;
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
    }

    return next();
  } catch (error) {
    console.error("SSR-lite blog route status check failed:", error);
    return next();
  }
});

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        if (path.startsWith("/api/audit")) {
          // For audit, only log essential info to keep logs clean and private
          const { ok, errorCode, url } = capturedJsonResponse;
          logLine += ` :: ${JSON.stringify({ ok, errorCode, url: url?.length > 50 ? url.slice(0, 50) + '...' : url })}`;
        } else {
          logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
        }
      }

      log(logLine);
    }
  });

  next();
});

import { initScheduler } from "./blog/scheduler";

(async () => {
  await registerRoutes(httpServer, app);
  
  // Initialize Scheduler
  initScheduler();

  if (app.get("env") === "development") {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  } else {
    serveStatic(app);
  }

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    console.error("Internal Server Error:", err);
    res.status(status).json({ message });
  });

  if (process.env.NODE_ENV !== "test") {
    const port = Number(process.env.PORT) || 5000;
    httpServer.listen(port, () => {
      log(`serving on port ${port}`);
    });
  }
})();

// Graceful shutdown
const shutdown = async () => {
  console.log('Shutting down...');
  if (pool) {
    console.log('Closing Postgres pool...');
    await pool.end();
  }
  process.exit(0);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
