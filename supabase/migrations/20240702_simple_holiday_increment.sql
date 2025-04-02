-- Simple function to increment holidays_count by 2.08333 each month
CREATE OR REPLACE FUNCTION increment_monthly_holidays()
RETURNS VOID AS $$
BEGIN
  -- Add 2.08333 days to holidays_count for all active users
  UPDATE profiles 
  SET holidays_count = COALESCE(holidays_count, 0) + 2.08333
  WHERE departure_date IS NULL OR departure_date > current_date;
  
  RAISE NOTICE 'Successfully incremented holidays_count by 2.08333 for all active users';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function that can be triggered by an API call
CREATE OR REPLACE FUNCTION public.trigger_monthly_holiday_increment(api_key TEXT)
RETURNS JSON AS $$
DECLARE
  v_expected_key TEXT := 'YOUR_SECRET_API_KEY'; -- Replace with your actual secret key
  v_result JSON;
BEGIN
  -- Validate API key
  IF api_key != v_expected_key THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid API key'
    );
  END IF;
  
  -- Run the process
  PERFORM increment_monthly_holidays();
  
  -- Return success
  RETURN json_build_object(
    'success', true,
    'message', 'Monthly holiday increment completed successfully',
    'timestamp', now()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Instructions for setting up the scheduler:
/*
  Option 1: Set up a cron job using pg_cron (if available in your Supabase plan):
  SELECT cron.schedule('0 0 1 * *', $$SELECT increment_monthly_holidays()$$);
  
  Option 2: Use an external scheduler (like GitHub Actions, Vercel Cron, AWS Lambda, etc.)
  to call the trigger_monthly_holiday_increment function at the beginning of each month:
  
  Example curl command:
  curl -X POST "https://your-supabase-url.supabase.co/rest/v1/rpc/trigger_monthly_holiday_increment" \
    -H "apikey: YOUR_SUPABASE_ANON_KEY" \
    -H "Content-Type: application/json" \
    -d '{"api_key": "YOUR_SECRET_API_KEY"}'
*/ 