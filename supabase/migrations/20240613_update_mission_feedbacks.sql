-- Add a new column for attachments
ALTER TABLE IF EXISTS public.mission_feedbacks
ADD COLUMN IF NOT EXISTS attachments TEXT[] DEFAULT '{}';

-- If the table exists and has the old columns, migrate data
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'mission_feedbacks' 
    AND column_name IN ('google_slide_url', 'whiteboard_url')
  ) THEN
    -- Update the attachments column with existing URLs
    UPDATE public.mission_feedbacks
    SET attachments = ARRAY_REMOVE(ARRAY[google_slide_url, whiteboard_url], NULL)
    WHERE google_slide_url IS NOT NULL OR whiteboard_url IS NOT NULL;
    
    -- Drop the old columns
    ALTER TABLE public.mission_feedbacks
    DROP COLUMN IF EXISTS google_slide_url,
    DROP COLUMN IF EXISTS whiteboard_url;
  END IF;
END $$; 