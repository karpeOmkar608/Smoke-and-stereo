import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

export async function openCommerceTestDatabase() {
  const db = new PGlite({ extensions: { pgcrypto } });
  try {
    // These stand-ins supply the Auth and Storage definitions needed by our
    // migrations. The integration tests still need Supabase's hosted services.
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create schema storage;
      create table auth.users (id uuid primary key, email text, raw_app_meta_data jsonb);
      create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
      grant usage on schema auth to authenticated;
      create table storage.buckets (id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    `);
    const directory = new URL('../supabase/migrations/', import.meta.url);
    const migrations = (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort();
    for (const name of migrations) {
      try {
        await db.exec(await readFile(new URL(name, directory), 'utf8'));
      } catch (error) {
        throw new Error('Migration failed: ' + name, { cause: error });
      }
    }
    return { db, migrations };
  } catch (error) {
    await db.close();
    throw error;
  }
}
