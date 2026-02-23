import "dotenv/config";
import path from "path";
import Database from "better-sqlite3";
import pg from "pg";
import { drizzle as drizzleSqlite } from "drizzle-orm/better-sqlite3";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import {
  blogAutomationRuns,
  blogAutomationRunsSqlite,
  blogPosts,
  blogPostsSqlite,
  contactSubmissions,
  contactSubmissionsSqlite,
  diagnosticResults,
  diagnosticResultsSqlite,
  newsletterSubscribers,
  newsletterSubscribersSqlite,
  systemSettings,
  systemSettingsSqlite,
} from "../shared/schema";

const { Pool } = pg;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

function sqliteTableExists(sqlite: Database.Database, tableName: string): boolean {
  const row = sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?")
    .get(tableName);
  return !!row;
}

function omitUndefined<T extends Record<string, any>>(row: T): T {
  const out: Record<string, any> = {};
  for (const [key, value] of Object.entries(row)) {
    if (value !== undefined) out[key] = value;
  }
  return out as T;
}

function omitKeys<T extends Record<string, any>>(row: T, keys: string[]): Partial<T> {
  const out: Record<string, any> = {};
  for (const [key, value] of Object.entries(row)) {
    if (!keys.includes(key) && value !== undefined) out[key] = value;
  }
  return out as Partial<T>;
}

async function resetSequence(pool: pg.Pool, tableName: string) {
  await pool.query(
    `SELECT setval(
      pg_get_serial_sequence('${tableName}', 'id'),
      COALESCE((SELECT MAX(id) FROM ${tableName}), 1),
      EXISTS (SELECT 1 FROM ${tableName})
    )`,
  );
}

async function main() {
  const sqlitePath = path.resolve(process.cwd(), process.env.SQLITE_PATH || "sqlite.db");
  const databaseUrl = requireEnv("DATABASE_URL");

  console.log(`[migrate] SQLite source: ${sqlitePath}`);
  console.log(`[migrate] Target: Postgres (DATABASE_URL)`);

  const sqliteRaw = new Database(sqlitePath, { readonly: true });
  const sqliteDb = drizzleSqlite(sqliteRaw);

  const pool = new Pool({ connectionString: databaseUrl });
  const pgDb = drizzlePg(pool);

  const summary: Record<string, { read: number; written: number; skipped: number }> = {};

  const runStep = async (
    name: string,
    sqliteTableName: string,
    fn: () => Promise<{ read: number; written: number; skipped: number }>,
  ) => {
    if (!sqliteTableExists(sqliteRaw, sqliteTableName)) {
      summary[name] = { read: 0, written: 0, skipped: 0 };
      console.log(`[migrate] skip ${name}: sqlite table '${sqliteTableName}' not found`);
      return;
    }
    console.log(`[migrate] ${name}...`);
    summary[name] = await fn();
    console.log(
      `[migrate] ${name}: read=${summary[name].read} written=${summary[name].written} skipped=${summary[name].skipped}`,
    );
  };

  try {
    await runStep("system_settings", "system_settings", async () => {
      const rows = await sqliteDb.select().from(systemSettingsSqlite);
      let written = 0;
      for (const row of rows as any[]) {
        const payload = omitUndefined(row);
        await (pgDb as any)
          .insert(systemSettings)
          .values(payload)
          .onConflictDoUpdate({
            target: systemSettings.key,
            set: {
              value: payload.value,
              updatedAt: payload.updatedAt ?? new Date(),
            },
          });
        written++;
      }
      return { read: rows.length, written, skipped: 0 };
    });

    await runStep("blog_posts", "blog_posts", async () => {
      const rows = await sqliteDb.select().from(blogPostsSqlite);
      let written = 0;
      for (const row of rows as any[]) {
        const payload = omitUndefined(row);
        await (pgDb as any)
          .insert(blogPosts)
          .values(payload)
          .onConflictDoUpdate({
            target: blogPosts.slug,
            set: omitKeys(payload, ["id", "slug"]),
          });
        written++;
      }
      await resetSequence(pool, "blog_posts");
      return { read: rows.length, written, skipped: 0 };
    });

    await runStep("newsletter_subscribers", "newsletter_subscribers", async () => {
      const rows = await sqliteDb.select().from(newsletterSubscribersSqlite);
      let written = 0;
      for (const row of rows as any[]) {
        const payload = omitUndefined(row);
        await (pgDb as any)
          .insert(newsletterSubscribers)
          .values(payload)
          .onConflictDoUpdate({
            target: newsletterSubscribers.email,
            set: omitKeys(payload, ["id", "email"]),
          });
        written++;
      }
      await resetSequence(pool, "newsletter_subscribers");
      return { read: rows.length, written, skipped: 0 };
    });

    await runStep("contact_submissions", "contact_submissions", async () => {
      const rows = await sqliteDb.select().from(contactSubmissionsSqlite);
      let written = 0;
      let skipped = 0;
      for (const row of rows as any[]) {
        const payload = omitUndefined(row);
        const result = await (pgDb as any)
          .insert(contactSubmissions)
          .values(payload)
          .onConflictDoNothing({ target: contactSubmissions.id })
          .returning({ id: contactSubmissions.id });
        if (result.length) written++;
        else skipped++;
      }
      await resetSequence(pool, "contact_submissions");
      return { read: rows.length, written, skipped };
    });

    await runStep("diagnostic_results", "diagnostic_results", async () => {
      const rows = await sqliteDb.select().from(diagnosticResultsSqlite);
      let written = 0;
      let skipped = 0;
      for (const row of rows as any[]) {
        const payload = omitUndefined(row);
        const result = await (pgDb as any)
          .insert(diagnosticResults)
          .values(payload)
          .onConflictDoNothing({ target: diagnosticResults.id })
          .returning({ id: diagnosticResults.id });
        if (result.length) written++;
        else skipped++;
      }
      await resetSequence(pool, "diagnostic_results");
      return { read: rows.length, written, skipped };
    });

    await runStep("blog_automation_runs", "blog_automation_runs", async () => {
      const rows = await sqliteDb.select().from(blogAutomationRunsSqlite);
      let written = 0;
      let skipped = 0;
      for (const row of rows as any[]) {
        const payload = omitUndefined(row);
        const result = await (pgDb as any)
          .insert(blogAutomationRuns)
          .values(payload)
          .onConflictDoNothing({ target: blogAutomationRuns.id })
          .returning({ id: blogAutomationRuns.id });
        if (result.length) written++;
        else skipped++;
      }
      await resetSequence(pool, "blog_automation_runs");
      return { read: rows.length, written, skipped };
    });

    console.log("[migrate] done");
    console.table(summary);
  } finally {
    sqliteRaw.close();
    await pool.end();
  }
}

main().catch((error) => {
  console.error("[migrate] failed:", error);
  process.exit(1);
});
