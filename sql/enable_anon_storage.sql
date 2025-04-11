-- This script enables anonymous access to the clients bucket
-- ONLY RUN THIS IN DEVELOPMENT ENVIRONMENT!

-- First check if the bucket exists
DO $$
DECLARE
  bucket_exists BOOLEAN;
BEGIN
  SELECT EXISTS(
    SELECT 1 FROM pg_tables 
    WHERE schemaname = 'storage' AND tablename = 'buckets'
  ) INTO bucket_exists;
  
  IF NOT bucket_exists THEN
    RAISE NOTICE 'Storage schema tables not found. Please create the bucket through Supabase Dashboard.';
    RETURN;
  END IF;
  
  -- Check if the clients bucket exists
  PERFORM 1 FROM storage.buckets WHERE name = 'clients';
  IF NOT FOUND THEN
    -- Create the bucket if it doesn't exist
    INSERT INTO storage.buckets (id, name, public) 
    VALUES ('clients', 'clients', true);
    RAISE NOTICE 'Created clients bucket.';
  ELSE
    RAISE NOTICE 'Clients bucket already exists.';
  END IF;
END $$;

-- Now enable anonymous access (this uses direct access to storage.objects)
DO $$
DECLARE
  policy_table_exists BOOLEAN;
  object_table_exists BOOLEAN;
BEGIN
  -- Check if the objects table exists
  SELECT EXISTS(
    SELECT 1 FROM pg_tables 
    WHERE schemaname = 'storage' AND tablename = 'objects'
  ) INTO object_table_exists;
  
  IF NOT object_table_exists THEN
    RAISE NOTICE 'Storage objects table not found. Please create RLS policies through Supabase Dashboard.';
    RETURN;
  END IF;
  
  -- Try to create policies directly on objects table
  
  -- Check if RLS is enabled on the objects table
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'storage' AND c.relname = 'objects' AND c.relrowsecurity = true
  ) THEN
    -- Enable row level security
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    RAISE NOTICE 'Enabled row level security on objects table.';
  END IF;
  
  -- Drop existing policies to avoid conflicts
  DROP POLICY IF EXISTS "Allow anonymous SELECT for clients bucket" ON storage.objects;
  DROP POLICY IF EXISTS "Allow anonymous INSERT for clients bucket" ON storage.objects;
  
  -- Create policy for SELECT (download)
  CREATE POLICY "Allow anonymous SELECT for clients bucket" 
  ON storage.objects FOR SELECT 
  USING (bucket_id = 'clients');
  
  -- Create policy for INSERT (upload)
  CREATE POLICY "Allow anonymous INSERT for clients bucket" 
  ON storage.objects FOR INSERT 
  WITH CHECK (bucket_id = 'clients');
  
  RAISE NOTICE 'Created anonymous access policies for the clients bucket.';
END $$; 