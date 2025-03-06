-- First check if the type exists, if not create it
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'absence_type') THEN
        CREATE TYPE absence_type AS ENUM (
            'rtt',
            'holidays_current_year',
            'holidays_previous_year',
            'sick_leave',
            'exceptional_leave',
            'unpaid_leave'
        );
    ELSE
        -- If the type exists, add new values
        ALTER TYPE absence_type ADD VALUE IF NOT EXISTS 'sick_leave';
        ALTER TYPE absence_type ADD VALUE IF NOT EXISTS 'exceptional_leave';
        ALTER TYPE absence_type ADD VALUE IF NOT EXISTS 'unpaid_leave';
    END IF;
END $$;

-- First alter the column to VARCHAR if it isn't already
ALTER TABLE absences 
    ALTER COLUMN type TYPE VARCHAR;

-- Update any invalid values to a default value (e.g., 'rtt')
UPDATE absences 
SET type = 'rtt' 
WHERE type NOT IN (
    'rtt', 
    'holidays_current_year', 
    'holidays_previous_year',
    'sick_leave',
    'exceptional_leave',
    'unpaid_leave'
);

-- Then add the constraint
ALTER TABLE absences 
    ADD CONSTRAINT type_values_check 
    CHECK (
        type IN (
            'rtt', 
            'holidays_current_year', 
            'holidays_previous_year',
            'sick_leave',
            'exceptional_leave',
            'unpaid_leave'
        )
    ); 