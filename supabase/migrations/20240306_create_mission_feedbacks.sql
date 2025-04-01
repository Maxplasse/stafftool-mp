-- Create mission_feedbacks table
CREATE TABLE IF NOT EXISTS public.mission_feedbacks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  mission_id UUID NOT NULL REFERENCES public.missions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  attachments TEXT[] DEFAULT '{}',
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes for better query performance
CREATE INDEX IF NOT EXISTS mission_feedbacks_mission_id_idx ON public.mission_feedbacks(mission_id);
CREATE INDEX IF NOT EXISTS mission_feedbacks_user_id_idx ON public.mission_feedbacks(user_id);

-- Add RLS (Row Level Security) policies
ALTER TABLE public.mission_feedbacks ENABLE ROW LEVEL SECURITY;

-- Check if policy exists before creating it
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'mission_feedbacks' 
    AND policyname = 'mission_feedbacks_select_policy'
  ) THEN
    -- Policy to allow users to view feedbacks for missions they have access to
    CREATE POLICY mission_feedbacks_select_policy ON public.mission_feedbacks 
    FOR SELECT 
    USING (
      -- Admins can see all feedbacks
      EXISTS (
        SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'
      ) OR 
      -- Managers can see all feedbacks
      EXISTS (
        SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'manager'
      ) OR
      -- Users can see their own feedbacks
      user_id = auth.uid() OR
      -- Users can see feedbacks for missions they are assigned to
      EXISTS (
        SELECT 1 FROM public.mission_consultants 
        WHERE mission_id = mission_feedbacks.mission_id 
        AND consultant_id = auth.uid()
      )
    );
  END IF;
END $$;

-- Check if policy exists before creating it
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'mission_feedbacks' 
    AND policyname = 'mission_feedbacks_insert_policy'
  ) THEN
    -- Policy to allow users to create feedbacks
    CREATE POLICY mission_feedbacks_insert_policy ON public.mission_feedbacks 
    FOR INSERT 
    WITH CHECK (
      -- Users can only create feedbacks as themselves
      user_id = auth.uid() AND
      -- Users can only create feedbacks for missions they are assigned to
      EXISTS (
        SELECT 1 FROM public.mission_consultants 
        WHERE mission_id = mission_feedbacks.mission_id 
        AND consultant_id = auth.uid()
      )
    );
  END IF;
END $$;

-- Check if policy exists before creating it
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'mission_feedbacks' 
    AND policyname = 'mission_feedbacks_update_policy'
  ) THEN
    -- Policy to allow users to update their own feedbacks
    CREATE POLICY mission_feedbacks_update_policy ON public.mission_feedbacks 
    FOR UPDATE 
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- Check if policy exists before creating it
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'mission_feedbacks' 
    AND policyname = 'mission_feedbacks_delete_policy'
  ) THEN
    -- Policy to allow users to delete their own feedbacks
    CREATE POLICY mission_feedbacks_delete_policy ON public.mission_feedbacks 
    FOR DELETE 
    USING (user_id = auth.uid());
  END IF;
END $$; 