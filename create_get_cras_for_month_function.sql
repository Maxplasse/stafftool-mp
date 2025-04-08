-- Create a function to get CRAs for a specific month and user
CREATE OR REPLACE FUNCTION public.get_cras_for_month(
    user_id_param UUID,
    month_str_param TEXT
)
RETURNS TABLE (
    id UUID,
    user_id UUID,
    status TEXT
) 
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    WITH jsonb_days AS (
        SELECT 
            cra.id,
            cra.user_id,
            cra.status,
            jsonb_object_keys(days_values) AS day_key
        FROM cra
        WHERE cra.user_id = user_id_param
    )
    SELECT DISTINCT
        jd.id,
        jd.user_id,
        jd.status
    FROM
        jsonb_days jd
    WHERE
        jd.day_key LIKE month_str_param || '%'
        AND jd.status != 'soumis'
        AND jd.status != 'valide';
END;
$$; 