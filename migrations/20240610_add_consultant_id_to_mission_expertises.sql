-- Migration : Ajout de consultant_id à mission_expertises
ALTER TABLE mission_expertises
ADD COLUMN IF NOT EXISTS consultant_id uuid REFERENCES profiles(id);

-- Index unique pour éviter les doublons
CREATE UNIQUE INDEX IF NOT EXISTS mission_expertises_unique
ON mission_expertises (mission_id, expertise_id, consultant_id); 