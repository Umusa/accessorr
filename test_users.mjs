import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://qehhwizgjftfobsxwzjt.supabase.co';
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFlaGh3aXpnamZ0Zm9ic3h3emp0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4MjcxODQsImV4cCI6MjA5NzQwMzE4NH0.XXoPWcIfh7maA6qO7jIbtGOevI-rtBBO4CyBNCcrt3M';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function main() {
  console.log('Logging in...');
  const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
    email: 'adaeze@firstbank.ng',
    password: 'admin123'
  });

  if (authErr) {
    console.error('Login error:', authErr.message);
    return;
  }

  console.log('Logged in as', authData.user.id);

  console.log('Fetching user profile...');
  const { data: profile, error: profErr } = await supabase
    .from('users')
    .select('*, orgs(*)')
    .eq('auth_user_id', authData.user.id)
    .single();

  if (profErr) {
    console.error('Profile error:', profErr);
    return;
  }
  
  console.log('Profile loaded, org_id:', profile.org_id);

  console.log('Fetching org users...');
  const { data: users, error: usersErr } = await supabase
    .from('users')
    .select('*')
    .eq('org_id', profile.org_id)
    .order('created_at', { ascending: true });

  if (usersErr) {
    console.error('Users error:', usersErr);
  } else {
    console.log('Users loaded:', users.length, 'rows');
  }
}

main();
