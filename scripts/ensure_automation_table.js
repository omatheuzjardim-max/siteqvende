
import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.join(process.cwd(), 'sqlite.db');
const db = new Database(dbPath);

console.log('Checking database schema...');

// blog_automation_runs
db.exec(`
  CREATE TABLE IF NOT EXISTS blog_automation_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at INTEGER DEFAULT (unixepoch() * 1000),
    finished_at INTEGER,
    status TEXT NOT NULL,
    reason TEXT,
    analysis_snapshot TEXT,
    decision_snapshot TEXT,
    generation_snapshot TEXT,
    post_id INTEGER
  )
`);

console.log('Ensured table: blog_automation_runs');

// Check if columns exist (simple check)
const tableInfo = db.pragma('table_info(blog_automation_runs)');
const columns = tableInfo.map(c => c.name);
console.log('Columns:', columns);

db.close();
console.log('Done.');
