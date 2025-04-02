-- First ensure the absence_type exists
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'absence_type') THEN
    CREATE TYPE absence_type AS ENUM (
      'rtt',
      'holidays_current_year',
      'holidays_previous_year',
      'sick_leave',
      'exceptional_leave',
      'unpaid_leave',
      'paid_leave',
      'other'
    );
  ELSE
    -- If the type already exists, make sure it has all required values
    -- Check and add 'holidays_current_year' if it doesn't exist
    IF NOT EXISTS (
      SELECT 1 FROM pg_enum 
      WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'absence_type') 
      AND enumlabel = 'holidays_current_year'
    ) THEN
      ALTER TYPE absence_type ADD VALUE 'holidays_current_year';
    END IF;
    
    -- Check and add 'holidays_previous_year' if it doesn't exist
    IF NOT EXISTS (
      SELECT 1 FROM pg_enum 
      WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'absence_type') 
      AND enumlabel = 'holidays_previous_year'
    ) THEN
      ALTER TYPE absence_type ADD VALUE 'holidays_previous_year';
    END IF;
  END IF;
END $$;

-- Ensure the absences table has dates_with_values column
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'absences' AND column_name = 'dates_with_values'
  ) THEN
    ALTER TABLE absences ADD COLUMN dates_with_values JSONB;
  END IF;
END $$;

-- Update the create_absence function to handle dates_with_values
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
  v_has_balance BOOLEAN DEFAULT FALSE;
BEGIN
  -- Skip balance check for absence types without balance or without columns in profiles table
  -- Note: 'rtt' doesn't have a corresponding column in the profiles table
  v_has_balance := p_type IN ('holidays_current_year', 'holidays_previous_year', 'rtt');
  
  -- Only check balance for types that need it
  IF v_has_balance THEN
    -- Get the balance for the specific type
    IF p_type = 'holidays_current_year' THEN
      -- Check if holidays_count column exists, use 0 if it doesn't
      BEGIN
        -- For current year CP, add accrued days (2.08333 per month)
        -- Using the exact same logic as frontend: current month (1-indexed) * rate
        SELECT COALESCE(holidays_count, 0) + 
              CAST(format('%%.2f', EXTRACT(MONTH FROM CURRENT_DATE) * 2.08333) AS NUMERIC)
        FROM profiles 
        WHERE id = p_user_id
        INTO v_current_balance;
      EXCEPTION WHEN undefined_column THEN
        -- Column doesn't exist
        v_current_balance := CAST(format('%%.2f', EXTRACT(MONTH FROM CURRENT_DATE) * 2.08333) AS NUMERIC);
      END;
    ELSIF p_type = 'holidays_previous_year' THEN
      BEGIN
        SELECT COALESCE(holidays_previous_year, 0)
        FROM profiles 
        WHERE id = p_user_id
        INTO v_current_balance;
      EXCEPTION WHEN undefined_column THEN
        -- Column doesn't exist
        v_current_balance := 0;
      END;
    ELSIF p_type = 'rtt' THEN
      BEGIN
        SELECT COALESCE(rtt, 0)
        FROM profiles 
        WHERE id = p_user_id
        INTO v_current_balance;
      EXCEPTION WHEN undefined_column THEN
        -- Column doesn't exist
        v_current_balance := 0;
      END;
    END IF;

    -- Debug output to log
    RAISE NOTICE 'User ID: %, Type: %, Days Count: %, Current Balance: %', 
      p_user_id, p_type, p_days_count, v_current_balance;
      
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

  -- Update the user's balance if needed
  IF v_has_balance THEN
    IF p_type = 'holidays_current_year' THEN
      -- For holidays_current_year, we only update the base holidays_count
      -- The accrued days are calculated on demand and not stored
      BEGIN
        UPDATE profiles 
        SET holidays_count = COALESCE(holidays_count, 0) - p_days_count
        WHERE id = p_user_id;
      EXCEPTION WHEN undefined_column THEN
        -- Column doesn't exist, add it first
        ALTER TABLE profiles ADD COLUMN holidays_count NUMERIC DEFAULT 0;
        UPDATE profiles 
        SET holidays_count = -p_days_count
        WHERE id = p_user_id;
      END;
    ELSIF p_type = 'holidays_previous_year' THEN
      BEGIN
        UPDATE profiles 
        SET holidays_previous_year = COALESCE(holidays_previous_year, 0) - p_days_count
        WHERE id = p_user_id;
      EXCEPTION WHEN undefined_column THEN
        -- Column doesn't exist, add it first
        ALTER TABLE profiles ADD COLUMN holidays_previous_year NUMERIC DEFAULT 0;
        UPDATE profiles 
        SET holidays_previous_year = -p_days_count
        WHERE id = p_user_id;
      END;
    ELSIF p_type = 'rtt' THEN
      BEGIN
        UPDATE profiles 
        SET rtt = COALESCE(rtt, 0) - p_days_count
        WHERE id = p_user_id;
      EXCEPTION WHEN undefined_column THEN
        -- Column doesn't exist, add it first
        ALTER TABLE profiles ADD COLUMN rtt NUMERIC DEFAULT 0;
        UPDATE profiles 
        SET rtt = -p_days_count
        WHERE id = p_user_id;
      END;
    END IF;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER; 