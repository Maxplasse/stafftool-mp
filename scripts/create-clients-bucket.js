#!/usr/bin/env node

// Simple script to create the clients bucket and set up RLS policies
// Run with: node scripts/create-clients-bucket.js

// Import the Supabase client functions
const { createClient } = require('@supabase/supabase-js');

// Get the Supabase URL and anon key from environment variables or defaults
const supabaseUrl = process.env.SUPABASE_URL || 'http://localhost:54321';
const supabaseKey = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';

// Create a Supabase client
const supabase = createClient(supabaseUrl, supabaseKey);

async function createClientsStorage() {
  console.log('Creating clients bucket and RLS policies...');
  
  try {
    // First, check if the bucket already exists
    const { data: existingBuckets, error: listError } = await supabase.storage.listBuckets();
    
    if (listError) {
      console.error('Error listing buckets:', listError);
      process.exit(1);
    }
    
    const clientsBucketExists = existingBuckets.some(bucket => bucket.name === 'clients');
    
    if (clientsBucketExists) {
      console.log('The clients bucket already exists. Skipping creation.');
    } else {
      // Create the clients bucket
      const { data, error } = await supabase.storage.createBucket('clients', {
        public: true,
        fileSizeLimit: 10485760,  // 10MB limit
      });
      
      if (error) {
        console.error('Error creating bucket:', error);
        process.exit(1);
      }
      
      console.log('Successfully created clients bucket!');
    }
    
    // Create RLS policies using a service role query
    // Note: This part would ideally be done using the Supabase SQL editor or migrations
    console.log('For RLS policies, please run the SQL from the migration file:');
    console.log('supabase/migrations/create_clients_bucket.sql');
    
    console.log('Bucket setup complete!');
  } catch (err) {
    console.error('Unhandled error:', err);
    process.exit(1);
  }
}

createClientsStorage(); 