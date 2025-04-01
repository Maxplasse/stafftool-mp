-- First, fix the storage bucket permissions
-- Check if bucket exists and create it if it doesn't
DO $$
BEGIN
    -- Create bucket if it doesn't exist
    BEGIN
        INSERT INTO storage.buckets (id, name, public, avif_autodetection)
        VALUES ('rexfiles', 'rexfiles', true, false);
    EXCEPTION
        WHEN unique_violation THEN
            -- Bucket already exists, do nothing
            NULL;
    END;

    -- Enable RLS on the bucket
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

    -- Drop the policy if it exists
    DROP POLICY IF EXISTS "Allow authenticated users to upload files to rexfiles" ON storage.objects;
    
    -- Create a policy to allow all authenticated users to upload files
    CREATE POLICY "Allow authenticated users to upload files to rexfiles"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'rexfiles' AND
        auth.uid() IS NOT NULL
    );

    -- Drop the policy if it exists
    DROP POLICY IF EXISTS "Allow authenticated users to read files from rexfiles" ON storage.objects;
    
    -- Create a policy to allow all authenticated users to read files
    CREATE POLICY "Allow authenticated users to read files from rexfiles"
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'rexfiles'
    );

    -- Drop the policy if it exists
    DROP POLICY IF EXISTS "Allow authenticated users to update and delete their own files in rexfiles" ON storage.objects;
    
    -- Create a policy to allow users to update/delete their own files
    CREATE POLICY "Allow authenticated users to update and delete their own files in rexfiles"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'rexfiles' AND
        owner = auth.uid()
    );
    
    -- Also allow public access to the files (if needed)
    DROP POLICY IF EXISTS "Allow public access to files in rexfiles" ON storage.objects;
    
    CREATE POLICY "Allow public access to files in rexfiles"
    ON storage.objects
    FOR SELECT
    TO public
    USING (
        bucket_id = 'rexfiles'
    );
END $$;

-- Now, fix the mission_feedbacks table permissions
DO $$
BEGIN
    -- Enable RLS on mission_feedbacks table
    ALTER TABLE public.mission_feedbacks ENABLE ROW LEVEL SECURITY;

    -- Drop the existing insert policy if it exists
    DROP POLICY IF EXISTS mission_feedbacks_insert_policy ON public.mission_feedbacks;
    
    -- Create a simpler insert policy that just checks user authentication
    CREATE POLICY mission_feedbacks_insert_policy ON public.mission_feedbacks 
    FOR INSERT 
    TO authenticated
    WITH CHECK (auth.uid() IS NOT NULL);

    -- Update select policy to allow all authenticated users to view feedbacks
    DROP POLICY IF EXISTS mission_feedbacks_select_policy ON public.mission_feedbacks;
    
    CREATE POLICY mission_feedbacks_select_policy ON public.mission_feedbacks 
    FOR SELECT 
    TO authenticated
    USING (auth.uid() IS NOT NULL);
END $$; 