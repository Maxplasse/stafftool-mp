-- Function to delete a mission and all related records
-- First drop the existing function
DROP FUNCTION IF EXISTS public.delete_mission_cascade(uuid);

-- Then recreate with the new parameter name
CREATE OR REPLACE FUNCTION public.delete_mission_cascade(p_mission_id uuid)
RETURNS void AS $$
BEGIN
    -- Delete mission_consultants if table exists
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'mission_consultants') THEN
        DELETE FROM mission_consultants WHERE mission_id = p_mission_id;
    END IF;
    
    -- Delete couts_refacturables if table exists
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'couts_refacturables') THEN
        DELETE FROM couts_refacturables WHERE mission_id = p_mission_id;
    END IF;
    
    -- Delete mission_feedbacks if table exists
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'mission_feedbacks') THEN
        DELETE FROM mission_feedbacks WHERE mission_id = p_mission_id;
    END IF;
    
    -- Delete CRAs (time tracking entries) if table exists
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'cra') THEN
        DELETE FROM cra WHERE mission_id = p_mission_id;
    END IF;
    
    -- Finally, delete the mission itself
    DELETE FROM missions WHERE id = p_mission_id;
END;
$$ LANGUAGE plpgsql; 