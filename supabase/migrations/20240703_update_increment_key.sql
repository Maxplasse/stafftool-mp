-- Update the API key in the trigger function
CREATE OR REPLACE FUNCTION public.trigger_monthly_holiday_increment(api_key TEXT)
RETURNS JSON AS $$
DECLARE
  -- Replace this with your actual secure key that you'll store in GitHub secrets
  v_expected_key TEXT := 'Dx8q2Z7tL9pF3vR6bN1mK5sJ4gH7cA0e'; 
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