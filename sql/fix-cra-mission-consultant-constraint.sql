-- SQL to fix the CRA issue with multiple mission_consultants

-- First, make sure all CRA records have a mission_consultant_id
WITH cra_without_mc AS (
  -- Get all CRAs without mission_consultant_id
  SELECT 
    id AS cra_id,
    mission_id,
    user_id,
    date
  FROM cra
  WHERE mission_consultant_id IS NULL
),
matching_mission_consultants AS (
  -- Find the matching mission_consultant for each CRA
  SELECT 
    cwm.cra_id,
    (SELECT id FROM mission_consultants 
     WHERE mission_id = cwm.mission_id 
     AND consultant_id = cwm.user_id 
     LIMIT 1) AS mission_consultant_id
  FROM cra_without_mc cwm
)
UPDATE cra
SET mission_consultant_id = matching_mission_consultants.mission_consultant_id
FROM matching_mission_consultants
WHERE cra.id = matching_mission_consultants.cra_id
AND matching_mission_consultants.mission_consultant_id IS NOT NULL;

-- Log the number of CRAs still without mission_consultant_id
DO $$
DECLARE
  missing_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO missing_count FROM cra WHERE mission_consultant_id IS NULL;
  IF missing_count > 0 THEN
    RAISE NOTICE 'Warning: % CRA records still have NULL mission_consultant_id', missing_count;
  END IF;
END $$;

-- Add a month column if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'cra' AND column_name = 'month'
  ) THEN
    ALTER TABLE cra ADD COLUMN month DATE;
  END IF;
  
  -- Update the month column for all records
  UPDATE cra SET month = DATE_TRUNC('month', date);
  
  -- Add NOT NULL constraint to month
  ALTER TABLE cra ALTER COLUMN month SET NOT NULL;
  
  RAISE NOTICE 'Updated month column for all CRA records';
END $$;

-- Identify and handle duplicate records
DO $$
DECLARE
  duplicate_record RECORD;
  keep_record_id UUID;
  days_values JSONB;
  duplicate_count INT := 0;
  resolution_count INT := 0;
BEGIN
  -- Find sets of duplicate records
  FOR duplicate_record IN 
    SELECT mission_consultant_id, month, COUNT(*) as count, array_agg(id) as ids
    FROM cra
    GROUP BY mission_consultant_id, month
    HAVING COUNT(*) > 1
    ORDER BY count DESC
  LOOP
    duplicate_count := duplicate_count + 1;
    RAISE NOTICE 'Found % duplicate records for mission_consultant_id=% and month=%', 
      duplicate_record.count, duplicate_record.mission_consultant_id, duplicate_record.month;
    
    -- Choose one record to keep (the one with the most days_values entries)
    SELECT id, days_values 
    INTO keep_record_id, days_values
    FROM cra
    WHERE id = ANY(duplicate_record.ids)
    ORDER BY jsonb_object_keys(days_values) DESC
    LIMIT 1;
    
    RAISE NOTICE 'Keeping record id=%', keep_record_id;
    
    -- Merge days_values from other records into the one we're keeping
    FOR duplicate_record IN 
      SELECT id, days_values
      FROM cra
      WHERE id = ANY(duplicate_record.ids)
      AND id <> keep_record_id
    LOOP
      -- Merge the days_values
      days_values := days_values || duplicate_record.days_values;
      
      -- Delete the duplicate record
      DELETE FROM cra WHERE id = duplicate_record.id;
      RAISE NOTICE 'Deleted duplicate record id=%', duplicate_record.id;
      resolution_count := resolution_count + 1;
    END LOOP;
    
    -- Update the kept record with merged days_values
    UPDATE cra
    SET days_values = days_values
    WHERE id = keep_record_id;
    
    RAISE NOTICE 'Updated kept record with merged days_values';
  END LOOP;
  
  RAISE NOTICE 'Resolved % sets of duplicates, deleted % records', duplicate_count, resolution_count;
END $$;

-- Make mission_consultant_id NOT NULL if needed
DO $$
DECLARE
  null_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO null_count FROM cra WHERE mission_consultant_id IS NULL;
  
  IF null_count = 0 THEN
    -- Check if the constraint already exists
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.table_constraints
      WHERE table_name = 'cra' AND constraint_name = 'cra_mission_consultant_id_not_null'
    ) THEN
      ALTER TABLE cra ALTER COLUMN mission_consultant_id SET NOT NULL;
      RAISE NOTICE 'Added NOT NULL constraint to mission_consultant_id column';
    END IF;
  ELSE
    RAISE NOTICE 'Cannot add NOT NULL constraint: % records still have NULL mission_consultant_id', null_count;
  END IF;
END $$;

-- Now that duplicates are resolved, create the unique constraint
DO $$
BEGIN
  -- Drop the constraint if it exists
  BEGIN
    ALTER TABLE cra DROP CONSTRAINT IF EXISTS unique_mission_consultant_month;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Could not drop constraint, probably does not exist';
  END;
  
  -- Add the unique constraint
  ALTER TABLE cra
  ADD CONSTRAINT unique_mission_consultant_month 
  UNIQUE (mission_consultant_id, month);
  
  RAISE NOTICE 'Successfully added unique constraint on mission_consultant_id and month';
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Failed to add unique constraint: %', SQLERRM;
END $$;

-- Drop the old constraint if it exists
DO $$
BEGIN
  ALTER TABLE cra
  DROP CONSTRAINT IF EXISTS unique_mission_user_month;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Could not drop old constraint, probably does not exist';
END $$;

-- To make sure old approach doesn't accidentally create duplicates,
-- add triggers to maintain consistency

-- Create function to find or create mission_consultant_id
CREATE OR REPLACE FUNCTION get_mission_consultant_id(p_mission_id UUID, p_user_id UUID)
RETURNS UUID AS $$
DECLARE
  v_mission_consultant_id UUID;
BEGIN
  -- Try to find existing mission_consultant
  SELECT id INTO v_mission_consultant_id
  FROM mission_consultants
  WHERE mission_id = p_mission_id AND consultant_id = p_user_id
  LIMIT 1;
  
  -- If not found, create a new one
  IF v_mission_consultant_id IS NULL THEN
    INSERT INTO mission_consultants (
      mission_id,
      consultant_id,
      monthly_days,
      daily_rate,
      status
    ) VALUES (
      p_mission_id,
      p_user_id,
      '[]',
      0,
      'pipeline'
    )
    RETURNING id INTO v_mission_consultant_id;
  END IF;
  
  RETURN v_mission_consultant_id;
END;
$$ LANGUAGE plpgsql;

-- Create a trigger to automatically set mission_consultant_id if not provided
CREATE OR REPLACE FUNCTION set_mission_consultant_id_trigger()
RETURNS TRIGGER AS $$
BEGIN
  -- Set the month based on the date
  NEW.month := DATE_TRUNC('month', NEW.date);
  
  -- Only set mission_consultant_id if it's NULL but we have mission_id and user_id
  IF NEW.mission_consultant_id IS NULL AND NEW.mission_id IS NOT NULL AND NEW.user_id IS NOT NULL THEN
    NEW.mission_consultant_id := get_mission_consultant_id(NEW.mission_id, NEW.user_id);
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Attach the trigger to the CRA table
DROP TRIGGER IF EXISTS before_cra_insert_update ON cra;

CREATE TRIGGER before_cra_insert_update
BEFORE INSERT OR UPDATE ON cra
FOR EACH ROW
EXECUTE FUNCTION set_mission_consultant_id_trigger(); 