-- Run this script in the SQL Editor in your Supabase Dashboard

-- First, create the clients bucket if it doesn't exist
BEGIN;

-- Check if storage schema exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_namespace WHERE nspname = 'storage'
  ) THEN
    RAISE NOTICE 'Storage schema does not exist. You may need to create this bucket through the Supabase Dashboard interface.';
  END IF;
END
$$;

-- Create clients bucket if storage schema exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_namespace WHERE nspname = 'storage'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM storage.buckets WHERE name = 'clients'
    ) THEN
      INSERT INTO storage.buckets (id, name, public)
      VALUES ('clients', 'clients', true);
      
      RAISE NOTICE 'Created clients bucket successfully.';
    ELSE
      RAISE NOTICE 'Clients bucket already exists.';
    END IF;
  END IF;
END
$$;

COMMIT;

-- Note: For RLS policies, you should use the Storage section of the Supabase Dashboard
-- Go to Storage > Buckets > clients > Policies
-- Then create these policies:
--
-- 1. Allow authenticated uploads
--    Operation: INSERT
--    Policy definition: auth.role() = 'authenticated'
--
-- 2. Allow public downloads
--    Operation: SELECT
--    Policy definition: true
--
-- 3. Allow authenticated updates
--    Operation: UPDATE
--    Policy definition: auth.role() = 'authenticated'
--
-- 4. Allow authenticated deletes
--    Operation: DELETE
--    Policy definition: auth.role() = 'authenticated' 