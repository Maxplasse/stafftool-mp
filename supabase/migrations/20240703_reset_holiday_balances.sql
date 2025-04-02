-- Reset all holiday balances to 0
UPDATE profiles 
SET holidays_current_year = 0
WHERE holidays_current_year > 0;

-- Optional: Set holiday balance to a specific starting value for testing
-- Replace 'your-user-id' with an actual user ID if needed
-- UPDATE profiles 
-- SET holidays_current_year = 10
-- WHERE id = 'your-user-id'; 