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
  const table = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='diagnostic_results'").get();
  if (table) {
    const cols = sqlite.prepare("PRAGMA table_info(diagnostic_results)").all().map((c: any) => c.name);
    const addCol = (name: string, type: string) => {
      if (!cols.includes(name)) {
        sqlite.prepare(`ALTER TABLE diagnostic_results ADD COLUMN ${name} ${type}`).run();
      }
    };
    addCol("pdf_url", "TEXT");
    addCol("pdf_generated_at", "INTEGER");
  }
  dbInstance = drizzleSqlite(sqlite, { schema });
}

export const db = dbInstance;
