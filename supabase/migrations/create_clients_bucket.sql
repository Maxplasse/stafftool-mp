-- Create clients bucket for storing client logos
BEGIN;

-- Create bucket if it doesn't exist
BEGIN
    INSERT INTO storage.buckets (id, name, public, avif_autodetection)
    VALUES ('clients', 'clients', true, false);
EXCEPTION
    WHEN unique_violation THEN
        -- Bucket already exists, do nothing
        NULL;
END;

-- Enable RLS on the storage.objects table if not already enabled
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Allow authenticated users to upload files to clients" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to read files from clients" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to update and delete their own files in clients" ON storage.objects;
DROP POLICY IF EXISTS "Allow public access to files in clients" ON storage.objects;

-- Create policy to allow all authenticated users to upload files to the clients bucket
CREATE POLICY "Allow authenticated users to upload files to clients"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'clients' AND
    auth.uid() IS NOT NULL
);

-- Create policy to allow all authenticated users to read files from the clients bucket
CREATE POLICY "Allow authenticated users to read files from clients"
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'clients'
);

-- Create policy to allow authenticated users to update/delete their own files in the clients bucket
CREATE POLICY "Allow authenticated users to update and delete their own files in clients"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'clients' AND
    owner = auth.uid()
);

-- Allow public access to the files in the clients bucket
CREATE POLICY "Allow public access to files in clients"
ON storage.objects
FOR SELECT
TO public
USING (
    bucket_id = 'clients'
);

-- Add logo_url column to clients table if it doesn't exist
DO $$
BEGIN
    -- Check if the column exists
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
        AND table_name = 'clients'
        AND column_name = 'logo_url'
    ) THEN
        -- Add the column
        ALTER TABLE public.clients ADD COLUMN logo_url TEXT;
    END IF;
END $$;

COMMIT; 