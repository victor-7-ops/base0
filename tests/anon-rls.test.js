// Phase 5: catches the class of bug found 2026-12-30 -- a revoke on
// is_staff_at_least (or any function a manager-write ALL policy calls)
// silently breaks anon SELECT on every table that also carries a
// public-read policy, because Postgres must evaluate both permissive
// policies to OR them. See GAP-REGISTER.md.
const { test } = require('node:test');
const assert = require('node:assert');
const { createClient } = require('@supabase/supabase-js');

const URL = process.env.SUPABASE_LOCAL_URL || 'http://127.0.0.1:54331';
const ANON_KEY = process.env.SUPABASE_LOCAL_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';

// Every table with a public-read policy that sits alongside a manager-write
// ALL policy. If this list and the live schema drift, this test won't catch
// a new one -- rerun the pg_policies query in GAP-REGISTER.md periodically.
const PUBLIC_TABLES = ['addons', 'capacity_bands', 'categories', 'delivery_zones', 'locations', 'opening_hours', 'products'];

test('anon can read every public table without a permission error', async () => {
  const anon = createClient(URL, ANON_KEY, { auth: { persistSession: false } });
  for (const table of PUBLIC_TABLES) {
    const { error } = await anon.from(table).select('*').limit(1);
    assert.ok(!error, `${table}: ${error?.message}`);
  }
});
