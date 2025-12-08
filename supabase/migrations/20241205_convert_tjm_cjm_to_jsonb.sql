-- Migration: Convert TJM and CJM columns from numeric to JSONB for yearly values
-- This allows storing different TJM/CJM values per year

-- Step 1: Add new JSONB columns
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS tjm_yearly JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS cjm_yearly JSONB DEFAULT '{}'::jsonb;

-- Step 2: Migrate existing data to new JSONB format
-- Apply current values to 2024, 2025, and 2026
UPDATE profiles
SET 
  tjm_yearly = jsonb_build_object(
    '2024', COALESCE(tjm, 0),
    '2025', COALESCE(tjm, 0),
    '2026', COALESCE(tjm, 0)
  ),
  cjm_yearly = jsonb_build_object(
    '2024', COALESCE(cjm, 0),
    '2025', COALESCE(cjm, 0),
    '2026', COALESCE(cjm, 0)
  )
WHERE tjm IS NOT NULL OR cjm IS NOT NULL;

-- Step 3: Set default empty object for profiles without TJM/CJM
UPDATE profiles
SET 
  tjm_yearly = jsonb_build_object('2024', 0, '2025', 0, '2026', 0),
  cjm_yearly = jsonb_build_object('2024', 0, '2025', 0, '2026', 0)
WHERE tjm_yearly = '{}'::jsonb OR cjm_yearly = '{}'::jsonb;

-- Step 4: Drop old numeric columns
ALTER TABLE profiles 
DROP COLUMN IF EXISTS tjm,
DROP COLUMN IF EXISTS cjm;

-- Step 5: Rename new columns to original names
ALTER TABLE profiles 
RENAME COLUMN tjm_yearly TO tjm;

ALTER TABLE profiles 
RENAME COLUMN cjm_yearly TO cjm;

-- Step 6: Add comments for documentation
COMMENT ON COLUMN profiles.tjm IS 'Taux Journalier Moyen par année. Format: {"2024": 800, "2025": 850, "2026": 900}';
COMMENT ON COLUMN profiles.cjm IS 'Coût Journalier Moyen par année. Format: {"2024": 500, "2025": 520, "2026": 540}';

-- Verification query (run separately to check results)
-- SELECT id, full_name, tjm, cjm FROM profiles LIMIT 10;
