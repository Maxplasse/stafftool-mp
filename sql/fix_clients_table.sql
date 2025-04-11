-- This script fixes common issues with the clients table and storage

-- 1. Add logo_url column if it doesn't exist
DO $$
BEGIN
  -- Check if the column exists
  IF NOT EXISTS (
    SELECT FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'clients' 
    AND column_name = 'logo_url'
  ) THEN
    -- Add the column
    ALTER TABLE public.clients ADD COLUMN logo_url TEXT;
    RAISE NOTICE 'Added logo_url column to clients table';
  ELSE
    RAISE NOTICE 'logo_url column already exists in clients table';
  END IF;
END $$;

-- 2. Create storage permissions for clients bucket
DO $$
BEGIN
  -- Check if storage.objects exists
  IF EXISTS (
    SELECT FROM information_schema.tables
    WHERE table_schema = 'storage'
    AND table_name = 'objects'
  ) THEN
    -- Enable RLS
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    
    -- Create policies for the clients bucket
    DROP POLICY IF EXISTS "Anyone can read from clients bucket" ON storage.objects;
    CREATE POLICY "Anyone can read from clients bucket"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'clients');
      
    DROP POLICY IF EXISTS "Authenticated users can upload to clients bucket" ON storage.objects;
    CREATE POLICY "Authenticated users can upload to clients bucket"
      ON storage.objects FOR INSERT
      WITH CHECK (bucket_id = 'clients' AND auth.role() = 'authenticated');
      
    DROP POLICY IF EXISTS "Anyone can upload to clients bucket during development" ON storage.objects;
    CREATE POLICY "Anyone can upload to clients bucket during development"
      ON storage.objects FOR INSERT
      WITH CHECK (bucket_id = 'clients');
      
    RAISE NOTICE 'Created storage policies for clients bucket';
  ELSE
    RAISE NOTICE 'storage.objects table not found, skipping policy creation';
  END IF;
END $$; 