-- Create a simplified create_absence function that uses the direct column values
CREATE OR REPLACE FUNCTION public.create_absence(
  p_user_id UUID,
  p_type absence_type,
  p_start_date TIMESTAMP WITH TIME ZONE,
  p_end_date TIMESTAMP WITH TIME ZONE,
  p_half_day TEXT DEFAULT NULL,
  p_days_count NUMERIC DEFAULT NULL,
  p_dates_list TEXT[] DEFAULT NULL,
  p_dates_with_values JSONB DEFAULT NULL
) RETURNS VOID AS $$
DECLARE
  v_absence_id UUID;
  v_current_balance NUMERIC DEFAULT 0;
  v_balance_column TEXT;
  v_has_balance BOOLEAN;
  v_column_exists BOOLEAN;
BEGIN
  -- First, ensure required columns exist in profiles table
  -- Check if holidays_count column exists
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'holidays_count'
  ) INTO v_column_exists;
  
  IF NOT v_column_exists THEN
    EXECUTE 'ALTER TABLE profiles ADD COLUMN holidays_count NUMERIC DEFAULT 0';
  END IF;
  
  -- Check if holidays_previous_year column exists
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'holidays_previous_year'
  ) INTO v_column_exists;
  
  IF NOT v_column_exists THEN
    EXECUTE 'ALTER TABLE profiles ADD COLUMN holidays_previous_year NUMERIC DEFAULT 0';
  END IF;
  
  -- Check if rtt column exists
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'rtt'
  ) INTO v_column_exists;
  
  IF NOT v_column_exists THEN
    EXECUTE 'ALTER TABLE profiles ADD COLUMN rtt NUMERIC DEFAULT 0';
  END IF;

  -- Now proceed with the absence creation
  -- Determine if this type has a balance and which column to use
  v_has_balance := p_type IN ('holidays_current_year', 'holidays_previous_year', 'rtt');
  
  IF v_has_balance THEN
    -- Map the absence type to the appropriate column name
    CASE p_type
      WHEN 'holidays_current_year' THEN 
        v_balance_column := 'holidays_count';
        -- Use the directly maintained holidays_count value
        SELECT COALESCE(holidays_count, 0) 
        FROM profiles WHERE id = p_user_id INTO v_current_balance;
      WHEN 'holidays_previous_year' THEN 
        v_balance_column := 'holidays_previous_year';
        SELECT COALESCE(holidays_previous_year, 0) 
        FROM profiles WHERE id = p_user_id INTO v_current_balance;
      WHEN 'rtt' THEN 
        v_balance_column := 'rtt';
        SELECT COALESCE(rtt, 0) 
        FROM profiles WHERE id = p_user_id INTO v_current_balance;
    END CASE;

    -- Check if balance is sufficient
    IF v_current_balance < p_days_count THEN
      RAISE EXCEPTION 'Insufficient balance: % days needed, % available for type %', 
                      p_days_count, v_current_balance, p_type;
    END IF;
  END IF;

  -- Insert the absence record
  INSERT INTO absences (
    user_id,
    type,
    start_date,
    end_date,
    half_day,
    days_count,
    dates_list,
    dates_with_values
  ) VALUES (
    p_user_id,
    p_type,
    p_start_date,
    p_end_date,
    p_half_day,
    p_days_count,
    p_dates_list,
    p_dates_with_values
  )
  RETURNING id INTO v_absence_id;

  -- Update the user's balance if needed (only for types with balance)
  IF v_has_balance THEN
    EXECUTE format('
      UPDATE profiles 
      SET %I = COALESCE(%I, 0) - $1 
      WHERE id = $2',
      v_balance_column, v_balance_column
    ) USING p_days_count, p_user_id;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER; 