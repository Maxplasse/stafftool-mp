-- Create a table to track holiday accrual history
CREATE TABLE IF NOT EXISTS holiday_accruals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id),
  accrual_date DATE NOT NULL,
  days_accrued NUMERIC NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create an index for efficient lookups
CREATE INDEX IF NOT EXISTS holiday_accruals_user_id_idx ON holiday_accruals(user_id);
CREATE INDEX IF NOT EXISTS holiday_accruals_date_idx ON holiday_accruals(accrual_date);

-- Function to process monthly holiday accruals for all active employees
CREATE OR REPLACE FUNCTION process_monthly_holiday_accruals()
RETURNS VOID AS $$
DECLARE
  v_accrual_date DATE := date_trunc('month', current_date)::DATE;
  v_accrual_amount NUMERIC := 2.08333;
  v_user_record RECORD;
BEGIN
  -- Check if accruals have already been processed for this month
  IF EXISTS (SELECT 1 FROM holiday_accruals WHERE accrual_date = v_accrual_date LIMIT 1) THEN
    RAISE NOTICE 'Holiday accruals already processed for %', v_accrual_date;
    RETURN;
  END IF;
  
  -- Process accruals for each active employee (those without a departure_date or with a future departure_date)
  FOR v_user_record IN 
    SELECT id FROM profiles 
    WHERE departure_date IS NULL OR departure_date > current_date
  LOOP
    -- Add accrued days to the user's balance
    UPDATE profiles 
    SET holidays_count = COALESCE(holidays_count, 0) + v_accrual_amount
    WHERE id = v_user_record.id;
    
    -- Record the accrual
    INSERT INTO holiday_accruals (user_id, accrual_date, days_accrued)
    VALUES (v_user_record.id, v_accrual_date, v_accrual_amount);
    
    RAISE NOTICE 'Processed accrual of % days for user %', v_accrual_amount, v_user_record.id;
  END LOOP;
  
  RAISE NOTICE 'Successfully processed holiday accruals for %', v_accrual_date;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check and process any missing accruals for a specific user
CREATE OR REPLACE FUNCTION catch_up_holiday_accruals(p_user_id UUID)
RETURNS VOID AS $$
DECLARE
  v_start_date DATE;
  v_current_date DATE := date_trunc('month', current_date)::DATE;
  v_accrual_date DATE;
  v_accrual_amount NUMERIC := 2.08333;
  v_total_accrued NUMERIC := 0;
BEGIN
  -- Get user's arrival date or default to beginning of year
  SELECT COALESCE(arrival_date, date_trunc('year', current_date))
  FROM profiles
  WHERE id = p_user_id
  INTO v_start_date;
  
  v_start_date := date_trunc('month', v_start_date)::DATE;
  
  -- Loop through each month from start date to current month
  v_accrual_date := v_start_date;
  WHILE v_accrual_date <= v_current_date LOOP
    -- Check if accrual already exists for this month
    IF NOT EXISTS (
      SELECT 1 FROM holiday_accruals 
      WHERE user_id = p_user_id AND accrual_date = v_accrual_date
    ) THEN
      -- Record the accrual
      INSERT INTO holiday_accruals (user_id, accrual_date, days_accrued)
      VALUES (p_user_id, v_accrual_date, v_accrual_amount);
      
      v_total_accrued := v_total_accrued + v_accrual_amount;
    END IF;
    
    -- Move to next month
    v_accrual_date := (v_accrual_date + interval '1 month')::DATE;
  END LOOP;
  
  -- Update the user's balance with total accrued days
  IF v_total_accrued > 0 THEN
    UPDATE profiles 
    SET holidays_count = COALESCE(holidays_count, 0) + v_total_accrued
    WHERE id = p_user_id;
    
    RAISE NOTICE 'Caught up % missing accrual months for user %, added % days', 
                (v_current_date - v_start_date) / 30, p_user_id, v_total_accrued;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get actual accrued CP balance including properly tracked accruals
CREATE OR REPLACE FUNCTION get_holiday_balance(p_user_id UUID)
RETURNS NUMERIC AS $$
DECLARE
  v_base_balance NUMERIC;
BEGIN
  -- First, ensure any missing accruals are added
  PERFORM catch_up_holiday_accruals(p_user_id);
  
  -- Return the actual balance from the database
  SELECT COALESCE(holidays_count, 0)
  FROM profiles
  WHERE id = p_user_id
  INTO v_base_balance;
  
  RETURN v_base_balance;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER; 