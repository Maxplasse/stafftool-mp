-- Fix consultants_targets table to auto-generate UUID for id column
-- This migration adds a default value to the id column using gen_random_uuid()

-- First, check if the table exists and create it if needed
CREATE TABLE IF NOT EXISTS consultants_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  month DATE NOT NULL,
  target_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(team_id, month)
);

-- If the table already exists, alter the id column to add default value
ALTER TABLE consultants_targets 
  ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- Add updated_at trigger if it doesn't exist
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_consultants_targets_updated_at ON consultants_targets;

CREATE TRIGGER update_consultants_targets_updated_at
  BEFORE UPDATE ON consultants_targets
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Enable RLS
ALTER TABLE consultants_targets ENABLE ROW LEVEL SECURITY;

-- Create policies for consultants_targets
DROP POLICY IF EXISTS "Anyone can view consultants targets" ON consultants_targets;
CREATE POLICY "Anyone can view consultants targets" 
  ON consultants_targets FOR SELECT 
  USING (true);

DROP POLICY IF EXISTS "Admins can manage consultants targets" ON consultants_targets;
CREATE POLICY "Admins can manage consultants targets" 
  ON consultants_targets FOR ALL 
  USING (
    EXISTS (
      SELECT 1 FROM user_roles 
      WHERE user_roles.user_id = auth.uid() 
      AND user_roles.role IN ('admin', 'manager')
    )
  );

