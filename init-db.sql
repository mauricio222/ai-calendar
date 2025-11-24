-- Calendar App Database Initialization
-- Run this script in your PostgreSQL database

-- Create events table
CREATE TABLE IF NOT EXISTS events (
    event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT,
    location TEXT,
    start_time TIMESTAMP NOT NULL,
    end_time TIMESTAMP NOT NULL,
    all_day BOOLEAN DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'confirmed',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    uid TEXT UNIQUE NOT NULL DEFAULT ('uid-' || gen_random_uuid())
);

-- Create recurrence_rules table
CREATE TABLE IF NOT EXISTS recurrence_rules (
    rule_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL UNIQUE,
    rrule TEXT NOT NULL,
    FOREIGN KEY (event_id) REFERENCES events(event_id) ON DELETE CASCADE
);

-- Create event_exceptions table
CREATE TABLE IF NOT EXISTS event_exceptions (
    exception_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    original_event_id UUID NOT NULL,
    instance_start_time TIMESTAMPTZ NOT NULL,
    modified_start_time TIMESTAMPTZ,
    modified_end_time TIMESTAMPTZ,
    is_cancelled BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE(original_event_id, instance_start_time),
    FOREIGN KEY (original_event_id) REFERENCES events(event_id) ON DELETE CASCADE
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_events_start_time ON events(start_time);
CREATE INDEX IF NOT EXISTS idx_events_end_time ON events(end_time);
CREATE INDEX IF NOT EXISTS idx_event_exceptions_original_event_id ON event_exceptions(original_event_id);
CREATE INDEX IF NOT EXISTS idx_event_exceptions_instance_start_time ON event_exceptions(instance_start_time);

-- Insert sample data (optional)
INSERT INTO events (title, description, location, start_time, end_time, all_day) VALUES
('Sample Meeting', 'A sample meeting for testing', 'Conference Room A', 
 '2024-01-15 10:00:00+00', '2024-01-15 11:00:00+00', false),
('Daily Standup', 'Daily team standup meeting', 'Virtual', 
 '2024-01-16 09:00:00+00', '2024-01-16 09:30:00+00', false);

-- Insert sample recurrence rule
INSERT INTO recurrence_rules (event_id, rrule) 
SELECT event_id, 'FREQ=DAILY;COUNT=10' 
FROM events 
WHERE title = 'Daily Standup';

COMMIT;
