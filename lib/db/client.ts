import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "platter.db");
const SCHEMA_PATH = path.join(process.cwd(), "lib", "db", "schema.sql");

// Cache the connection on globalThis so both dev-mode hot reload and
// repeated module imports within the same process reuse one handle.
declare global {
  var __platterDb: Database.Database | undefined;
}

function openDb(): Database.Database {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(fs.readFileSync(SCHEMA_PATH, "utf-8"));
  return db;
}

// Lazy on purpose: the connection only opens on first real query, not on
// module import. Next.js's build-time page-data collection imports every
// route module (without invoking the handlers) across several parallel
// worker processes — eagerly opening the db as a top-level import side
// effect raced those workers against the same sqlite file (SQLITE_BUSY on
// `journal_mode = WAL`). Deferring to first use means build-time imports
// never touch the file at all.
export function getDb(): Database.Database {
  if (!globalThis.__platterDb) {
    globalThis.__platterDb = openDb();
  }
  return globalThis.__platterDb;
}
