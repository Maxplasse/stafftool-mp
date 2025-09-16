-- Fix missions table RLS policies
DO $$
BEGIN
  -- Enable RLS on missions table if not already enabled
  ALTER TABLE public.missions ENABLE ROW LEVEL SECURITY;

  -- Drop existing policies if they exist
  DROP POLICY IF EXISTS missions_select_policy ON public.missions;

  -- Create policy for SELECT - Everyone can see missions they are involved with
  CREATE POLICY missions_select_policy ON public.missions
  FOR SELECT
  TO authenticated
  USING (
    -- Admins and managers can see all missions
    EXISTS (
      SELECT 1 FROM public.user_roles 
      WHERE user_id = auth.uid() AND role IN ('admin', 'manager')
    ) OR
    -- Users can see missions they manage or are responsible for
    manager_id = auth.uid() OR
    responsable_id = auth.uid() OR
    -- Users can see missions they are assigned to as consultants
    EXISTS (
      SELECT 1 FROM public.mission_consultants 
      WHERE mission_id = id AND consultant_id = auth.uid()
    )
  );
END $$; 