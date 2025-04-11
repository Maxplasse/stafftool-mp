#!/usr/bin/env node

// Simple script to create the clients bucket using ESM syntax
// Run with: node scripts/create-clients-bucket.mjs

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

// Get Supabase credentials from .env file or use defaults
const supabaseUrl = process.env.VITE_SUPABASE_URL || 'http://localhost:54321';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseKey) {
  console.error('Error: Missing SUPABASE_ANON_KEY environment variable');
  process.exit(1);
}

// Create Supabase client
const supabase = createClient(supabaseUrl, supabaseKey);

async function createClientsBucket() {
  console.log(`Creating clients bucket in ${supabaseUrl}...`);
  
  try {
    // Check if bucket exists
    const { data: buckets, error: listError } = await supabase.storage.listBuckets();
    
    if (listError) {
      console.error('Error listing buckets:', listError);
      process.exit(1);
    }
    
    const clientsBucket = buckets.find(bucket => bucket.name === 'clients');
    
    if (clientsBucket) {
      console.log('Clients bucket already exists.');
    } else {
      // Create bucket
      const { data, error } = await supabase.storage.createBucket('clients', {
        public: true,
        fileSizeLimit: 10485760, // 10MB
      });
      
      if (error) {
        console.error('Error creating bucket:', error);
        process.exit(1);
      }
      
      console.log('Successfully created clients bucket!');
    }
    
    console.log('\nBucket created. For RLS policies, please run this SQL in your database:');
    console.log('-------------------------------------------------------------------');
    console.log(`
-- Enable RLS on storage.objects
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Allow uploads for authenticated users
CREATE POLICY "Allow authenticated users to upload files to clients"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'clients' AND auth.uid() IS NOT NULL);

-- Allow reading for authenticated users
CREATE POLICY "Allow authenticated users to read files from clients"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'clients');

-- Allow public access for reading
CREATE POLICY "Allow public access to files in clients"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'clients');
`);
    
  } catch (err) {
    console.error('Unexpected error:', err);
    process.exit(1);
  }
}

createClientsBucket(); 