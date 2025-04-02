-- Create the pg_cron extension if it doesn't exist
-- Note: This requires superuser privileges, might need to be done by Supabase support
-- CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Setup a function that can be called by a webhook for scheduled processes
CREATE OR REPLACE FUNCTION run_monthly_processes()
RETURNS JSON AS $$
DECLARE
  v_result JSON;
BEGIN
  -- Process holiday accruals
  PERFORM process_monthly_holiday_accruals();
  
  -- Return success result
  v_result := json_build_object(
    'success', true,
    'message', 'Monthly processes completed successfully',
    'timestamp', now()
  );
  
  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create an API endpoint that can be called by an external scheduler
CREATE OR REPLACE FUNCTION public.trigger_monthly_processes(api_key TEXT)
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
  
  -- Run the processes
  v_result := run_monthly_processes();
  
  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Instructions for setting up the scheduler:
/*
  Option 1: Set up a cron job using pg_cron (if available in your Supabase plan):
  SELECT cron.schedule('0 0 1 * *', $$SELECT run_monthly_processes()$$);
  
  Option 2: Use an external scheduler (like GitHub Actions, Vercel Cron, AWS Lambda, etc.)
  to call the trigger_monthly_processes function at the beginning of each month:
  
  Example curl command:
  curl -X POST "https://your-supabase-url.supabase.co/rest/v1/rpc/trigger_monthly_processes" \
    -H "apikey: YOUR_SUPABASE_ANON_KEY" \
    -H "Content-Type: application/json" \
    -d '{"api_key": "YOUR_SECRET_API_KEY"}'
*/ 