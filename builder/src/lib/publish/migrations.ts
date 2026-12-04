import "server-only";
import type { CloudflareClient } from "@/lib/cloudflare/client";

const MIGRATION_NAME = /^\d{4}_[a-z0-9_]+\.sql$/;

/**
 * Applies the site's migrations to its own D1 database, in name order, each once.
 * Uses the same d1_migrations table as `wrangler d1 migrations apply`, so either tool can be used later.
 * Returns the names applied by this call.
 */
export async function applyRemoteMigrations(cf: Pick<CloudflareClient, "d1Query">, databaseId: string, migrations: { name: string; sql: string }[]): Promise<string[]> {
  await cf.d1Query(
    databaseId,
    "CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  );
  const applied = new Set((await cf.d1Query<{ name: string }>(databaseId, "SELECT name FROM d1_migrations")).map((r) => r.name));
  const done: string[] = [];
  for (const m of [...migrations].sort((a, b) => a.name.localeCompare(b.name))) {
    if (applied.has(m.name)) continue;
    // Checked again here: the name is written into SQL below.
    if (!MIGRATION_NAME.test(m.name)) throw new Error(`Unexpected migration name: ${m.name.slice(0, 80)}`);
    const body = m.sql.trim().replace(/;\s*$/, "");
    // One batch: the migration and its record succeed or fail together.
    await cf.d1Query(databaseId, `${body};\nINSERT INTO d1_migrations (name) VALUES ('${m.name}');`);
    done.push(m.name);
  }
  return done;
}
