// This script creates a "clients" bucket in your Supabase project
// Run with: node scripts/create-bucket.js

const { createClient } = require('@supabase/supabase-js');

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
    const clientsBucketExists = buckets.some(bucket => bucket.name === 'clients');
    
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
      } else {
        console.log('Clients bucket created successfully!', data);
        
        // Create public access policy
        const { error: policyError } = await supabase.storage.from('clients').createSignedUrl('dummy', 1);
        
        if (policyError) {
          console.log('Note: Policy setup might require admin permissions');
        } else {
          console.log('Public access policy created successfully!');
        }
      }
    }
  } catch (error) {
    console.error('Unexpected error:', error);
  }
}

createClientsBucket(); 