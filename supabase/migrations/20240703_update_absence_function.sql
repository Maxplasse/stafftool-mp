-- Update the absence function to use holidays_current_year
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
  v_forecasted_balance NUMERIC;
  v_current_month INTEGER;
  v_selected_month INTEGER;
  v_month_diff INTEGER;
BEGIN
  -- Determine if this type has a balance and which column to use
  v_has_balance := p_type IN ('holidays_current_year', 'holidays_previous_year', 'rtt');
  
  IF v_has_balance THEN
    -- Map the absence type directly to the appropriate column name
    CASE p_type
      WHEN 'holidays_current_year' THEN 
        v_balance_column := 'holidays_current_year';
        SELECT COALESCE(holidays_current_year, 0) 
        FROM profiles WHERE id = p_user_id INTO v_current_balance;
        
        -- Calculate forecasted balance for holidays_current_year
        v_current_month := EXTRACT(MONTH FROM NOW());
        v_selected_month := EXTRACT(MONTH FROM p_start_date);
        v_month_diff := v_selected_month - v_current_month;
        
        -- Only apply forecasting for future months
        IF v_month_diff > 0 THEN
          -- Add 2.08 days per month (standard French CP accrual)
          v_forecasted_balance := v_current_balance + (v_month_diff * 2.08);
          
          -- Check if forecasted balance would be negative after absence
          IF v_forecasted_balance < p_days_count THEN
            RAISE EXCEPTION 'Solde prévisionnel insuffisant: % jours demandés, % jours prévisionnels disponibles pour le type %', 
                      p_days_count, v_forecasted_balance, p_type;
          END IF;
        END IF;
        
      WHEN 'holidays_previous_year' THEN 
        v_balance_column := 'holidays_previous_year';
        SELECT COALESCE(holidays_previous_year, 0) 
        FROM profiles WHERE id = p_user_id INTO v_current_balance;
      WHEN 'rtt' THEN 
        v_balance_column := 'rtt';
        SELECT COALESCE(rtt, 0) 
        FROM profiles WHERE id = p_user_id INTO v_current_balance;
    END CASE;

    -- Check if balance is sufficient for non-holidays_current_year types
    -- or for holidays_current_year in current month
    IF v_current_balance < p_days_count AND (p_type != 'holidays_current_year' OR 
       (p_type = 'holidays_current_year' AND (v_selected_month = v_current_month OR v_selected_month < v_current_month))) THEN
      RAISE EXCEPTION 'Solde insuffisant: % jours demandés, % jours disponibles pour le type %', 
                      p_days_count, v_current_balance, p_type;
    END IF;
  END IF;

  -- Insert the absence record with explicit UUID generation
  INSERT INTO absences (
    id,
    user_id,
    type,
    start_date,
    end_date,
    half_day,
    days_count,
    dates_list,
    dates_with_values,
    status,
    created_at
  ) VALUES (
    gen_random_uuid(),
    p_user_id,
    p_type,
    p_start_date,
    p_end_date,
    p_half_day,
    p_days_count,
    p_dates_list,
    p_dates_with_values,
    'pending',
    NOW()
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