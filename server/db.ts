import { drizzle } from "drizzle-orm/node-postgres";
import { drizzle as drizzleSqlite } from "drizzle-orm/better-sqlite3";
import pg from "pg";
import Database from "better-sqlite3";
import * as schema from "@shared/schema";
import path from "path";

const { Pool } = pg;

export const dbType = process.env.DATABASE_URL ? 'postgres' : 'sqlite';

let dbInstance: any;
export let pool: pg.Pool | undefined;

if (process.env.DATABASE_URL) {
  console.log("Initializing Postgres Database...");
  pool = new Pool({ connectionString: process.env.DATABASE_URL });
  dbInstance = drizzle(pool, { schema });
} else {
  console.log("Initializing SQLite Database (Fallback)...");
  // Ensure the directory exists or just use root
  const dbPath = path.join(process.cwd(), "sqlite.db");
  const sqlite = new Database(dbPath);
  const ensureSqliteColumn = (tableName: string, columnName: string, type: string) => {
    const table = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?")
      .get(tableName);
    if (!table) return;
    const cols = sqlite.prepare(`PRAGMA table_info(${tableName})`).all().map((c: any) => c.name);
    if (!cols.includes(columnName)) {
      sqlite.prepare(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${type}`).run();
      console.log(`[SQLite] Auto-added missing column ${tableName}.${columnName}`);
    }
  };

  // Lightweight local schema drift fixes (SQLite fallback only).
  ensureSqliteColumn("diagnostic_results", "pdf_url", "TEXT");
  ensureSqliteColumn("diagnostic_results", "pdf_generated_at", "INTEGER");
  ensureSqliteColumn("blog_posts", "cover_image_alt", "TEXT");

  dbInstance = drizzleSqlite(sqlite, { schema });
}

export const db = dbInstance;
