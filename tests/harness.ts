// In-process Postgres with just enough of Supabase to run the real migrations.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const root = new URL('../supabase/migrations/', import.meta.url);

export async function createDb() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    -- Supabase grants these by default; the migrations must take them away
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);
  // 0003 configures Storage and Realtime, which only exist on the platform
  for (const f of ['0001_schema.sql', '0002_functions.sql', '0004_wishlist_style.sql', '0005_delete_event.sql', '0006_notifications.sql', '0007_push.sql', '0008_builtin_avatars.sql']) await db.exec(readFileSync(new URL(f, root), 'utf8'));
  return db;
}

type Role = 'anon' | 'authenticated' | 'service_role';

/** Run one statement as a given role and user, like a PostgREST request. */
export function as(db: PGlite, role: Role, uid: string | null, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [uid ?? '']);
    await tx.exec(`set local role ${role}`);
    return (await tx.query<any>(sql, params)).rows;
  });
}
