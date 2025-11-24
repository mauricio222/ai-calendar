-- Migration script to remove time_zone column and fix timestamp columns
-- Run this script if you have an existing database with time_zone column

-- First, create a backup of the events table (optional but recommended)
CREATE TABLE IF NOT EXISTS events_backup AS SELECT * FROM events;

-- Remove the time_zone column from the events table
ALTER TABLE events DROP COLUMN IF EXISTS time_zone;

-- Convert TIMESTAMPTZ columns to TIMESTAMP to store local times
-- This will preserve the local time values without timezone conversion
ALTER TABLE events 
ALTER COLUMN start_time TYPE TIMESTAMP USING start_time AT TIME ZONE 'UTC',
ALTER COLUMN end_time TYPE TIMESTAMP USING end_time AT TIME ZONE 'UTC';

-- Verify the changes
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'events' 
ORDER BY ordinal_position;

-- Note: If you want to restore from backup, you can run:
-- DROP TABLE events;
-- ALTER TABLE events_backup RENAME TO events;
