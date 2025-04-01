-- Fix permissions for mission_feedbacks table
BEGIN;

-- Make sure RLS is enabled
ALTER TABLE public.mission_feedbacks ENABLE ROW LEVEL SECURITY;

-- Drop all existing policies to start fresh
DROP POLICY IF EXISTS mission_feedbacks_insert_policy ON public.mission_feedbacks;
DROP POLICY IF EXISTS mission_feedbacks_select_policy ON public.mission_feedbacks;
DROP POLICY IF EXISTS mission_feedbacks_update_policy ON public.mission_feedbacks;
DROP POLICY IF EXISTS mission_feedbacks_delete_policy ON public.mission_feedbacks;

-- Create a simple insert policy that allows any authenticated user to create feedback
CREATE POLICY mission_feedbacks_insert_policy ON public.mission_feedbacks 
FOR INSERT 
TO authenticated
WITH CHECK (true);  -- Allow inserts from any authenticated user

-- Create a policy to allow all authenticated users to view all feedbacks
CREATE POLICY mission_feedbacks_select_policy ON public.mission_feedbacks 
FOR SELECT 
TO authenticated
USING (true);  -- Allow all authenticated users to view all records

-- Create update and delete policies (users can only modify their own records)
CREATE POLICY mission_feedbacks_update_policy ON public.mission_feedbacks 
FOR UPDATE 
TO authenticated
USING (user_id = auth.uid());

CREATE POLICY mission_feedbacks_delete_policy ON public.mission_feedbacks 
FOR DELETE 
TO authenticated
USING (user_id = auth.uid());

-- Double check that the tables and columns exist
DO $$
BEGIN
  -- Make sure mission_feedbacks table exists
  IF NOT EXISTS (
    SELECT FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'mission_feedbacks'
  ) THEN
    RAISE NOTICE 'Table mission_feedbacks does not exist';
  END IF;

  -- Check that required columns exist
  IF NOT EXISTS (
    SELECT FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'mission_feedbacks' AND column_name = 'mission_id'
  ) THEN
    RAISE NOTICE 'Column mission_id does not exist in mission_feedbacks';
  END IF;

  IF NOT EXISTS (
    SELECT FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'mission_feedbacks' AND column_name = 'user_id'
  ) THEN
    RAISE NOTICE 'Column user_id does not exist in mission_feedbacks';
  END IF;

  IF NOT EXISTS (
    SELECT FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'mission_feedbacks' AND column_name = 'attachments'
  ) THEN
    RAISE NOTICE 'Column attachments does not exist in mission_feedbacks';
  END IF;
END $$;

COMMIT; 