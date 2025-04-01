-- Simple fix to allow file uploads to the rexfiles bucket
BEGIN;

-- Make sure RLS is enabled on storage objects
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Drop existing policy if it exists
DROP POLICY IF EXISTS "Allow uploads to rexfiles" ON storage.objects;

-- Create simple upload policy for authenticated users
CREATE POLICY "Allow uploads to rexfiles"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'rexfiles'
);

-- Also ensure reads are allowed (needed to get URLs)
DROP POLICY IF EXISTS "Allow reads from rexfiles" ON storage.objects;

CREATE POLICY "Allow reads from rexfiles"
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'rexfiles'
);

COMMIT; 