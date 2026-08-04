import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import fs from "node:fs";
import path from "node:path";

const SCHEMA_PATH = path.join(process.cwd(), "lib", "db", "schema.sql");

let cachedSql: NeonQueryFunction<false, false> | undefined;

// Lazy on purpose, same reasoning as the old sqlite client: reading
// DATABASE_URL and constructing the client at module-import time would
// throw during Next's build-time page-data collection (which imports every
// route module without invoking it) whenever the env var isn't set yet —
// e.g. before a Postgres store has been attached to the Vercel project.
export function getSql(): NeonQueryFunction<false, false> {
  if (!cachedSql) {
    const connectionString = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
    if (!connectionString) {
      throw new Error(
        "DATABASE_URL (or POSTGRES_URL) is not set — attach a Postgres store to this project (Vercel Postgres / Neon) and pull its env vars."
      );
    }
    cachedSql = neon(connectionString);
  }
  return cachedSql;
}

// Memoized per warm instance. CREATE TABLE/INDEX IF NOT EXISTS is
// idempotent, so re-running it on a cold start is harmless — just a few
// extra ms, not a correctness issue.
let schemaReady: Promise<void> | null = null;

export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      // Strip comment LINES before splitting on ";" — a comment block sitting
      // between two statements would otherwise get bundled onto the front of
      // the next statement, and a naive "does this chunk start with --" check
      // would then filter out that entire (comment + real statement) chunk.
      const withoutComments = fs
        .readFileSync(SCHEMA_PATH, "utf-8")
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n");

      const statements = withoutComments
        .split(";")
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      for (const statement of statements) {
        await getSql().query(statement);
      }
    })();
  }
  return schemaReady;
}
