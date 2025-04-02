-- Check and add holiday-related columns to the profiles table
DO $$
BEGIN
  -- Check and add holidays_count column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'profiles' AND column_name = 'holidays_count'
  ) THEN
    ALTER TABLE profiles ADD COLUMN holidays_count NUMERIC DEFAULT 0;
    RAISE NOTICE 'Added holidays_count column to profiles table';
  END IF;

  -- Check and add holidays_previous_year column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'profiles' AND column_name = 'holidays_previous_year'
  ) THEN
    ALTER TABLE profiles ADD COLUMN holidays_previous_year NUMERIC DEFAULT 0;
    RAISE NOTICE 'Added holidays_previous_year column to profiles table';
  END IF;

  -- Check and add rtt column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'profiles' AND column_name = 'rtt'
  ) THEN
    ALTER TABLE profiles ADD COLUMN rtt NUMERIC DEFAULT 0;
    RAISE NOTICE 'Added rtt column to profiles table';
  END IF;
END $$; 