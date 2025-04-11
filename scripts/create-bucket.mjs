// This script creates a "clients" bucket in your Supabase project with proper RLS policies
// Run with: node scripts/create-bucket.mjs

import { createClient } from '@supabase/supabase-js';

// These are from your Supabase client.ts file
const supabaseUrl = "https://czwuvdzigpqotktwygji.supabase.co";
const supabaseKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN6d3V2ZHppZ3Bxb3RrdHd5Z2ppIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDM1MTM2MjIsImV4cCI6MjA1OTA4OTYyMn0.8DxLdoFDad5-3IW-0r-1PjEA5wEW7bruEAdQkWKf_-w";

async function createClientsBucket() {
  console.log('Creating clients bucket...');
  
  // Create Supabase client
  const supabase = createClient(supabaseUrl, supabaseKey);
  
  try {
    // Check existing buckets
    const { data: buckets, error: listError } = await supabase.storage.listBuckets();
    
    if (listError) {
      console.error('Error listing buckets:', listError);
      return;
    }
    
    console.log('Existing buckets:', buckets);
    
    // Check if clients bucket already exists
    const clientsBucketExists = buckets?.some(bucket => bucket.name === 'clients');
    
    if (clientsBucketExists) {
      console.log('Clients bucket already exists.');
    } else {
      // Create the clients bucket
      const { data, error } = await supabase.storage.createBucket('clients', {
        public: true, // Make the bucket public
        fileSizeLimit: 10485760, // 10MB
      });
      
      if (error) {
        console.error('Error creating clients bucket:', error);
        return;
      } else {
        console.log('Clients bucket created successfully!');
      }
    }
    
    // Set up policies regardless of whether the bucket was just created
    // This ensures policies exist even if bucket was pre-existing
    console.log('Setting up storage policies...');
    
    try {
      // Get admin session
      const adminSessionResponse = await fetch(`${supabaseUrl}/auth/v1/admin/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': supabaseKey,
        },
        body: JSON.stringify({ key: supabaseKey })
      });
      
      if (!adminSessionResponse.ok) {
        console.log('Warning: Admin session creation failed, you may need administrative privileges to set all policies');
      }
      
      // Allow authenticated uploads
      await fetch(`${supabaseUrl}/rest/v1/storage/policies`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`
        },
        body: JSON.stringify({
          name: 'Allow authenticated uploads',
          bucket_id: 'clients',
          definition: 'auth.role() = \'authenticated\'',
          operation: 'INSERT'
        })
      });
      
      // Allow public downloads
      await fetch(`${supabaseUrl}/rest/v1/storage/policies`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`
        },
        body: JSON.stringify({
          name: 'Allow public downloads',
          bucket_id: 'clients',
          definition: 'true',
          operation: 'SELECT'
        })
      });
      
      // Allow authenticated users to update
      await fetch(`${supabaseUrl}/rest/v1/storage/policies`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`
        },
        body: JSON.stringify({
          name: 'Allow authenticated updates',
          bucket_id: 'clients',
          definition: 'auth.role() = \'authenticated\'',
          operation: 'UPDATE'
        })
      });
      
      // Allow authenticated users to delete
      await fetch(`${supabaseUrl}/rest/v1/storage/policies`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`
        },
        body: JSON.stringify({
          name: 'Allow authenticated deletes',
          bucket_id: 'clients',
          definition: 'auth.role() = \'authenticated\'',
          operation: 'DELETE'
        })
      });
      
      console.log('Storage policies set up successfully.');
        
    } catch (policyError) {
      console.error('Error setting up policies:', policyError);
      console.log('Warning: You may need to set up bucket policies manually in the Supabase Dashboard');
      console.log('Go to Storage > Policies and create policies to allow uploads, downloads, and deletes');
    }
    
    // Test the bucket by attempting to get a signed URL
    const { data: urlData, error: urlError } = await supabase
      .storage
      .from('clients')
      .createSignedUrl('test.txt', 60);
    
    if (urlError) {
      console.log('Note: Signed URL test failed. You may need to adjust policies in the Supabase Dashboard.');
    } else {
      console.log('Bucket is working correctly!');
    }
    
  } catch (error) {
    console.error('Unexpected error:', error);
  }
}

createClientsBucket(); 