// Phase 4 Task 5. Talks to the LOCAL Supabase stack only (127.0.0.1) --
// these are the fixed demo-project keys `supabase start` always prints,
// not a real secret. Never point this at the cloud project.
const { createClient } = require('@supabase/supabase-js');

const URL = process.env.SUPABASE_LOCAL_URL || 'http://127.0.0.1:54331';
const ANON_KEY = process.env.SUPABASE_LOCAL_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_KEY = process.env.SUPABASE_LOCAL_SERVICE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

function serviceClient() {
  return createClient(URL, SERVICE_KEY, { auth: { persistSession: false } });
}

async function signInAs(email, password) {
  const client = createClient(URL, ANON_KEY, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return client;
}

/** Creates (or reuses) a real auth user + staff row for the given role. */
async function ensureStaff(admin, { email, password, role }) {
  const { data: existing } = await admin.auth.admin.listUsers();
  let user = existing.users.find((u) => u.email === email);
  if (!user) {
    const { data, error } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
    });
    if (error) throw error;
    user = data.user;
  }
  const { data: staff, error: staffErr } = await admin
    .from('staff')
    .upsert({ auth_user_id: user.id, display_name: `Test ${role}`, role, active: true }, { onConflict: 'auth_user_id' })
    .select('id')
    .single();
  if (staffErr) throw staffErr;
  return { userId: user.id, staffId: staff.id };
}

module.exports = { serviceClient, signInAs, ensureStaff, URL, ANON_KEY };
