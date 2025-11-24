-- Delete all calendar events from the database
-- This will cascade delete related data due to foreign key constraints

-- First delete exceptions for recurring events
DELETE FROM event_exceptions;

-- Delete recurrence rules
DELETE FROM recurrence_rules;

-- Delete all events
DELETE FROM events;

-- Optional: Reset the sequences if you want fresh IDs
-- ALTER SEQUENCE events_event_id_seq RESTART WITH 1;