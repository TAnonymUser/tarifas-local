// Seed only the embedded database that belongs to this copy. Preserve any
// explicit choice of cities made later from the admin panel.
import { existsSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

if (existsSync('.data/db/PG_VERSION') && existsSync('public/thessaloniki/pieces/first.json')) {
  const db = new PGlite('.data/db');
  try {
    await db.exec(`insert into settings (key, value) values ('open', '["thessaloniki"]'::jsonb) on conflict (key) do nothing`);
  } finally { await db.close(); }
}
