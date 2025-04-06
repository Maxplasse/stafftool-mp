-- Create revenue_targets table
CREATE TABLE IF NOT EXISTS revenue_targets (
  id SERIAL PRIMARY KEY,
  year INTEGER NOT NULL,
  team VARCHAR(50) NULL, -- Allow NULL for total CA target
  january NUMERIC DEFAULT 0,
  february NUMERIC DEFAULT 0,
  march NUMERIC DEFAULT 0,
  april NUMERIC DEFAULT 0,
  may NUMERIC DEFAULT 0,
  june NUMERIC DEFAULT 0,
  july NUMERIC DEFAULT 0,
  august NUMERIC DEFAULT 0,
  september NUMERIC DEFAULT 0,
  october NUMERIC DEFAULT 0,
  november NUMERIC DEFAULT 0,
  december NUMERIC DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(year, team)
);

-- Add index for faster lookups by year
CREATE INDEX IF NOT EXISTS idx_revenue_targets_year ON revenue_targets(year);

-- Add some initial data for 2024
INSERT INTO revenue_targets (
  year, team, 
  january, february, march, april, may, june, 
  july, august, september, october, november, december
)
VALUES 
  (2024, 'marketing', 125000, 125000, 125000, 125000, 125000, 125000, 125000, 125000, 125000, 125000, 125000, 125000),
  (2024, 'product', 166667, 166667, 166667, 166667, 166667, 166667, 166667, 166667, 166667, 166667, 166667, 166663),
  (2024, 'ux', 83333, 83333, 83333, 83333, 83333, 83333, 83333, 83333, 83333, 83333, 83333, 83337),
  (2024, 'transverse', 41667, 41667, 41667, 41667, 41667, 41667, 41667, 41667, 41667, 41667, 41667, 41663),
  (2024, NULL, 416667, 416667, 416667, 416667, 416667, 416667, 416667, 416667, 416667, 416667, 416667, 416663)
ON CONFLICT (year, team) DO UPDATE
SET 
  january = EXCLUDED.january,
  february = EXCLUDED.february,
  march = EXCLUDED.march,
  april = EXCLUDED.april,
  may = EXCLUDED.may,
  june = EXCLUDED.june,
  july = EXCLUDED.july,
  august = EXCLUDED.august,
  september = EXCLUDED.september,
  october = EXCLUDED.october,
  november = EXCLUDED.november,
  december = EXCLUDED.december,
  updated_at = NOW(); 