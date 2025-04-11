// This script checks your Supabase authentication status
// Run with: node scripts/check-auth.mjs

import { createClient } from '@supabase/supabase-js';

// These are from your Supabase client.ts file
const supabaseUrl = "https://czwuvdzigpqotktwygji.supabase.co";
const supabaseKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN6d3V2ZHppZ3Bxb3RrdHd5Z2ppIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDM1MTM2MjIsImV4cCI6MjA1OTA4OTYyMn0.8DxLdoFDad5-3IW-0r-1PjEA5wEW7bruEAdQkWKf_-w";

async function checkAuth() {
  console.log('Checking Supabase authentication status...');
  
  // Create Supabase client
  const supabase = createClient(supabaseUrl, supabaseKey);
  
  try {
    // Get current session
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    
    if (sessionError) {
      console.error('Session error:', sessionError);
      return;
    }
    
    if (!session) {
      console.log('Not authenticated. Attempting to sign in anonymously...');
      
      // Try anon sign in
      const { data: signInData, error: signInError } = await supabase.auth.signInAnonymously();
      
      if (signInError) {
        console.error('Anonymous sign in failed:', signInError);
      } else {
        console.log('Anonymous sign in successful:', signInData.session ? 'Session created' : 'No session');
      }
    } else {
      console.log('Authenticated as user ID:', session.user.id);
      console.log('User role:', session.user.role);
      console.log('Session expires at:', new Date(session.expires_at * 1000).toLocaleString());
    }
    
    // Check available buckets
    const { data: buckets, error: bucketsError } = await supabase.storage.listBuckets();
    
    if (bucketsError) {
      console.error('Error listing buckets:', bucketsError);
    } else {
      console.log('Available buckets:', buckets);
    }
    
    // Test upload to clients bucket
    if (buckets && buckets.some(bucket => bucket.name === 'clients')) {
      console.log('Testing upload to clients bucket...');
      
      // Create a simple text file for testing
      const testFile = new Blob(['Test file content'], { type: 'text/plain' });
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('clients')
        .upload(`test-${Date.now()}.txt`, testFile);
      
      if (uploadError) {
        console.error('Test upload failed:', uploadError);
      } else {
        console.log('Test upload successful:', uploadData);
      }
    }
  } catch (error) {
    console.error('Unexpected error:', error);
  }
}

checkAuth(); 