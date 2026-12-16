
ALTER TABLE placement_history 
ADD COLUMN IF NOT EXISTS package_lpa NUMERIC(8,2) DEFAULT NULL;

COMMENT ON COLUMN placement_history.package_lpa IS 'Package offered to the student in Lakhs Per Annum (LPA). Nullable for historical records.';

NOTIFY pgrst, 'reload schema';
