-- Function to delete a mission and all related records
-- First drop the existing function
DROP FUNCTION IF EXISTS public.delete_mission_cascade(uuid);

-- Then recreate with the updated logic
CREATE OR REPLACE FUNCTION public.delete_mission_cascade(p_mission_id uuid)
RETURNS void AS $$
DECLARE
    v_count integer;
    v_error_message text;
    v_diagnostics text := '';
    v_row_exists boolean;
    v_current_user text;
    v_mission_record record;
    v_was_deleted boolean := false;
BEGIN
    -- Start transaction
    BEGIN
        -- Capture current user info
        SELECT current_user INTO v_current_user;
        v_diagnostics := v_diagnostics || format('Current user: %s. ', v_current_user);
        
        -- First check if the mission exists
        SELECT EXISTS(SELECT 1 FROM missions WHERE id = p_mission_id) INTO v_row_exists;
        IF NOT v_row_exists THEN
            -- If we're calling this function directly, raise an exception
            -- Otherwise, just return as the mission might have been deleted already
            v_diagnostics := v_diagnostics || 'Mission does not exist at function start. ';
            RETURN;
        END IF;

        -- Retrieve mission record for diagnostics
        BEGIN
            SELECT * INTO v_mission_record FROM missions WHERE id = p_mission_id;
            v_diagnostics := v_diagnostics || format('Mission record: %s. ', v_mission_record);
        EXCEPTION WHEN OTHERS THEN
            v_diagnostics := v_diagnostics || format('Error retrieving mission record: %s. ', SQLERRM);
        END;

        -- Delete from various mission-related tables
        -- Delete mission_consultants if table exists
        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'mission_consultants') THEN
            DELETE FROM mission_consultants WHERE mission_id = p_mission_id;
            GET DIAGNOSTICS v_count = ROW_COUNT;
            v_diagnostics := v_diagnostics || format('Deleted %s rows from mission_consultants. ', v_count);
        END IF;
        
        -- Delete couts_refacturables if table exists
        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'couts_refacturables') THEN
            DELETE FROM couts_refacturables WHERE mission_id = p_mission_id;
            GET DIAGNOSTICS v_count = ROW_COUNT;
            v_diagnostics := v_diagnostics || format('Deleted %s rows from couts_refacturables. ', v_count);
        END IF;
        
        -- Delete mission_feedbacks if table exists
        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'mission_feedbacks') THEN
            DELETE FROM mission_feedbacks WHERE mission_id = p_mission_id;
            GET DIAGNOSTICS v_count = ROW_COUNT;
            v_diagnostics := v_diagnostics || format('Deleted %s rows from mission_feedbacks. ', v_count);
        END IF;
        
        -- Delete CRAs (time tracking entries) if table exists
        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'cra') THEN
            DELETE FROM cra WHERE mission_id = p_mission_id;
            GET DIAGNOSTICS v_count = ROW_COUNT;
            v_diagnostics := v_diagnostics || format('Deleted %s rows from cra. ', v_count);
        END IF;
        
        -- Delete from mission_expertises if table exists
        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'mission_expertises') THEN
            DELETE FROM mission_expertises WHERE mission_id = p_mission_id;
            GET DIAGNOSTICS v_count = ROW_COUNT;
            v_diagnostics := v_diagnostics || format('Deleted %s rows from mission_expertises. ', v_count);
        END IF;
        
        -- Set references to NULL in other tables
        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'activities') THEN
            UPDATE activities SET mission_id = NULL WHERE mission_id = p_mission_id;
            GET DIAGNOSTICS v_count = ROW_COUNT;
            v_diagnostics := v_diagnostics || format('Updated %s rows in activities. ', v_count);
        END IF;
        
        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'mission_activities') THEN
            DELETE FROM mission_activities WHERE mission_id = p_mission_id;
            GET DIAGNOSTICS v_count = ROW_COUNT;
            v_diagnostics := v_diagnostics || format('Deleted %s rows from mission_activities. ', v_count);
        END IF;
        
        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'mission_documents') THEN
            DELETE FROM mission_documents WHERE mission_id = p_mission_id;
            GET DIAGNOSTICS v_count = ROW_COUNT;
            v_diagnostics := v_diagnostics || format('Deleted %s rows from mission_documents. ', v_count);
        END IF;
        
        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'mission_comments') THEN
            DELETE FROM mission_comments WHERE mission_id = p_mission_id;
            GET DIAGNOSTICS v_count = ROW_COUNT;
            v_diagnostics := v_diagnostics || format('Deleted %s rows from mission_comments. ', v_count);
        END IF;
        
        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'mission_tasks') THEN
            DELETE FROM mission_tasks WHERE mission_id = p_mission_id;
            GET DIAGNOSTICS v_count = ROW_COUNT;
            v_diagnostics := v_diagnostics || format('Deleted %s rows from mission_tasks. ', v_count);
        END IF;

        -- Check if mission still exists before proceeding
        SELECT EXISTS(SELECT 1 FROM missions WHERE id = p_mission_id) INTO v_row_exists;
        IF NOT v_row_exists THEN
            v_diagnostics := v_diagnostics || 'Mission no longer exists after clearing related records. ';
            RAISE NOTICE 'Mission with ID % was already deleted', p_mission_id;
            RETURN;
        END IF;

        -- Force reset of foreign keys on the mission itself
        UPDATE missions 
        SET 
            client_id = NULL,
            responsable_id = NULL
        WHERE id = p_mission_id;

        -- Try direct deletion first
        BEGIN
            DELETE FROM missions WHERE id = p_mission_id;
            GET DIAGNOSTICS v_count = ROW_COUNT;
            
            IF v_count > 0 THEN
                v_was_deleted := true;
                v_diagnostics := v_diagnostics || 'Mission deleted successfully. ';
                RAISE NOTICE 'Successfully deleted mission with ID %', p_mission_id;
                RETURN;
            ELSE
                v_diagnostics := v_diagnostics || 'Delete query ran but affected 0 rows. ';
            END IF;
        EXCEPTION WHEN OTHERS THEN
            v_diagnostics := v_diagnostics || format('Standard delete error: %s. ', SQLERRM);
        END;
        
        -- Check if mission still exists
        SELECT EXISTS(SELECT 1 FROM missions WHERE id = p_mission_id) INTO v_row_exists;
        IF NOT v_row_exists THEN
            v_was_deleted := true;
            v_diagnostics := v_diagnostics || 'Mission no longer exists after standard delete. ';
            RAISE NOTICE 'Successfully deleted mission with ID %', p_mission_id;
            RETURN;
        END IF;

        -- Try EXECUTE deletion with explicit UUID casting
        BEGIN
            EXECUTE 'DELETE FROM missions WHERE id = $1::uuid' USING p_mission_id;
            GET DIAGNOSTICS v_count = ROW_COUNT;
            
            IF v_count > 0 THEN
                v_was_deleted := true;
                v_diagnostics := v_diagnostics || 'Mission deleted successfully with EXECUTE. ';
                RAISE NOTICE 'Successfully deleted mission with ID %', p_mission_id;
                RETURN;
            ELSE
                v_diagnostics := v_diagnostics || 'EXECUTE delete ran but affected 0 rows. ';
            END IF;
        EXCEPTION WHEN OTHERS THEN
            v_diagnostics := v_diagnostics || format('EXECUTE delete error: %s. ', SQLERRM);
        END;
        
        -- Check if mission still exists
        SELECT EXISTS(SELECT 1 FROM missions WHERE id = p_mission_id) INTO v_row_exists;
        IF NOT v_row_exists THEN
            v_was_deleted := true;
            v_diagnostics := v_diagnostics || 'Mission no longer exists after EXECUTE delete. ';
            RAISE NOTICE 'Successfully deleted mission with ID %', p_mission_id;
            RETURN;
        END IF;

        -- Final direct attempt
        BEGIN
            -- Try direct SQL format with explicit schema.table
            EXECUTE format('DELETE FROM public.missions WHERE id = %L', p_mission_id);
            GET DIAGNOSTICS v_count = ROW_COUNT;
            
            IF v_count > 0 THEN
                v_was_deleted := true;
                v_diagnostics := v_diagnostics || 'Mission deleted successfully with direct format SQL. ';
                RAISE NOTICE 'Successfully deleted mission with ID %', p_mission_id;
                RETURN;
            ELSE
                v_diagnostics := v_diagnostics || 'Direct format SQL ran but affected 0 rows. ';
            END IF;
        EXCEPTION WHEN OTHERS THEN
            v_diagnostics := v_diagnostics || format('Direct format SQL error: %s. ', SQLERRM);
        END;

        -- Final check if mission exists
        SELECT EXISTS(SELECT 1 FROM missions WHERE id = p_mission_id) INTO v_row_exists;
        IF NOT v_row_exists THEN
            v_was_deleted := true;
            v_diagnostics := v_diagnostics || 'Mission no longer exists after all deletion attempts. ';
            RAISE NOTICE 'Successfully deleted mission with ID %', p_mission_id;
            RETURN;
        END IF;

        -- If we get here, all deletion attempts failed
        RAISE EXCEPTION 'Could not delete mission. Diagnostics: %', v_diagnostics;
    EXCEPTION WHEN OTHERS THEN
        -- If mission was actually deleted but we got an error for some reason
        -- just check one last time if it exists
        SELECT EXISTS(SELECT 1 FROM missions WHERE id = p_mission_id) INTO v_row_exists;
        IF NOT v_row_exists THEN
            RETURN; -- Silently return success if mission is gone
        END IF;
        
        -- Otherwise, propagate the error
        GET STACKED DIAGNOSTICS v_error_message = MESSAGE_TEXT;
        RAISE EXCEPTION 'Error during mission deletion: %. Diagnostics: %', v_error_message, v_diagnostics;
    END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER; 