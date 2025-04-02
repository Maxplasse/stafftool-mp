-- Fix the holiday columns
DO $$ 
BEGIN
  -- Step 1: Check if holidays_count exists and holidays_current_year doesn't
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'profiles' AND column_name = 'holidays_count'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'profiles' AND column_name = 'holidays_current_year'
  ) THEN
    -- Add holidays_current_year column
    ALTER TABLE profiles ADD COLUMN holidays_current_year NUMERIC DEFAULT 0;
    
    -- Copy data from holidays_count to holidays_current_year
    UPDATE profiles SET holidays_current_year = holidays_count;
    
    -- Drop the old column
    ALTER TABLE profiles DROP COLUMN holidays_count;
    
    RAISE NOTICE 'Migrated data from holidays_count to holidays_current_year';
  END IF;
  
  -- Step 2: Ensure holidays_current_year exists
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'profiles' AND column_name = 'holidays_current_year'
  ) THEN
    ALTER TABLE profiles ADD COLUMN holidays_current_year NUMERIC DEFAULT 0;
    RAISE NOTICE 'Added holidays_current_year column';
  END IF;
END $$;

-- Update the increment function to use the correct column
CREATE OR REPLACE FUNCTION increment_monthly_holidays()
RETURNS VOID AS $$
BEGIN
  -- Add 2.08333 days to holidays_current_year for all active users
  UPDATE profiles 
  SET holidays_current_year = COALESCE(holidays_current_year, 0) + 2.08333
  WHERE departure_date IS NULL OR departure_date > current_date;
  
  RAISE NOTICE 'Successfully incremented holidays_current_year by 2.08333 for all active users';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER; 