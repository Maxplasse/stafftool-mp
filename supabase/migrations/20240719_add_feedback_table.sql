-- Create feedback table
CREATE TABLE IF NOT EXISTS feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL,
  description TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT 'Anonymous',
  severity TEXT,
  screenshot TEXT,
  url TEXT,
  user_agent TEXT,
  screen_size TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL
);

-- Add RLS policies
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;

-- Policy for inserting feedback (anyone can submit feedback)
CREATE POLICY "Anyone can insert feedback" ON feedback
  FOR INSERT WITH CHECK (true);

-- Policy for selecting feedback (only authenticated users can view)
CREATE POLICY "Authenticated users can view feedback" ON feedback
  FOR SELECT USING (auth.role() = 'authenticated');

-- Policy for admin users to manage feedback
CREATE POLICY "Admins can manage feedback" ON feedback
  FOR ALL USING (
    auth.uid() IN (
      SELECT id FROM profiles 
      WHERE role = 'admin'
    )
  );

-- Grant permissions
GRANT SELECT, INSERT ON feedback TO authenticated;
GRANT ALL ON feedback TO service_role; 