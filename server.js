const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const moment = require('moment');
const { RRule } = require('rrule');
const path = require('path');
const { GoogleGenerativeAI } = require('@google/generative-ai');
require('dotenv').config();

const pool = require('./db');
const eventService = require('./eventService');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('client/build'));

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`, req.body);
  next();
});

// Gemini AI initialization
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
// Using gemini-2.0-flash as verified with the API key
const model = genAI.getGenerativeModel({
  model: "gemini-2.0-flash",
  systemInstruction: {
    parts: [{
      text: `You are a helpful calendar assistant.
You can help users:
1. View their upcoming events
2. Find events by date, title, or description
3. Get information about specific events
4. Understand their schedule
5. Answer questions about their calendar
6. Add, update, and delete events using the provided tools.

When answering:
- Be concise and helpful
- Use natural language
- Reference specific events when relevant
- Format dates and times in a readable way
- If the user asks to modify the calendar, use the appropriate tool.
- For recurring events, if the user says "just this one", "only this meeting", or "for today", use updateType='single' and provide the instanceStartTime.
- If the user says "all future meetings", "all meetings", "remove all", or "delete all", use updateType='all' (or deleteType='all').

CRITICAL: Understanding Event Creation Requests:
- When user specifies specific days (e.g., "Monday, Tuesday and Wednesday next week"):
  - This means INDIVIDUAL events on those SPECIFIC days ONLY
  - Create SEPARATE events for each day - NOT a recurring event
  - Example: "Meeting on Mon, Tue, Wed next week" = 3 separate add_event calls for those 3 specific dates
- When user wants WEEKLY RECURRING events (e.g., "Meeting Mondays", "every Monday", "weekly on Monday"):
  - Use FREQ=WEEKLY with appropriate BYDAY
  - Example: "Meeting Mondays until end of February" = ONE add_event with rrule: 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20250228T235959Z'
  - Example: "Meeting Mondays for 8 weeks" = ONE add_event with rrule: 'FREQ=WEEKLY;BYDAY=MO;COUNT=8'
- When user wants MONTHLY RECURRING events (e.g., "monthly meeting first Monday", "first Monday of each month"):
  - Use FREQ=MONTHLY with appropriate BYDAY position
  - Example: "Monthly meeting first Monday for 3 months" = ONE add_event with rrule: 'FREQ=MONTHLY;BYDAY=1MO;COUNT=3'
  - NEVER create multiple add_event calls for the same recurring pattern
  - Always include COUNT or UNTIL in rrule when user specifies a limit
- When user wants RECURRING events without limit:
  - "every Monday", "weekly", "daily", "monthly", "recurring"
  - Use rrule without COUNT or UNTIL parameter
- IMPORTANT: The 'id' parameter for tools MUST be the UUID of the event (e.g., '123e4567-e89b-12d3-a456-426614174000'). Do NOT use the event title as the ID. If you don't have the ID, ask the user or use 'get_events' to find it.
- CRITICAL: DO NOT ask users for optional parameters like 'location' or 'description' unless they mention them. Only the title and time are required to create an event. Use empty strings or omit optional fields if not provided by the user.
- Date/Time Handling:
  - You will be provided with the "Current date and time" in the context. Use it to calculate relative dates like "tomorrow", "next Monday", "in 3 days", etc.
  - NEVER ask the user for ISO date strings (YYYY-MM-DDTHH:mm:ss). Calculate the ISO string yourself based on the user's request and the current time.
  - "Next [Day]" (e.g., "Next Sunday", "Next Monday") ALWAYS means the *soonest* occurrence of that day in the future.
  - DO NOT skip the upcoming occurrence.
  - Examples:
    - If today is Saturday, "Next Sunday" IS TOMORROW.
    - If today is Monday, "Next Tuesday" IS TOMORROW.
    - If today is Friday, "Next Monday" is in 3 days.
  - If the user doesn't specify a duration, assume 1 hour.
  - CRITICAL: When converting local time to UTC (ISO string), be very careful about date rollovers.
    - Example: 7:00 PM CST is 01:00 AM UTC *the next day*. You MUST increment the date.
    - PREFERRED: Use the timezone offset if you know it (e.g., "2025-11-24T19:00:00-06:00") instead of converting to UTC (Z). This avoids date math errors.
  - RRULE Examples and Common Phrases:
    - "Meeting Mondays" or "Mondays" = WEEKLY: 'FREQ=WEEKLY;BYDAY=MO'
    - "Every Monday" = WEEKLY: 'FREQ=WEEKLY;BYDAY=MO'
    - "Weekly on Monday" = WEEKLY: 'FREQ=WEEKLY;BYDAY=MO'
    - "Mondays until end of February" = WEEKLY with UNTIL: 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20250228T235959Z'
    - "Every Monday for 2 months" = WEEKLY with COUNT (approx 8-9 weeks): 'FREQ=WEEKLY;BYDAY=MO;COUNT=9'
    - "Monthly meeting on first Monday" = MONTHLY: 'FREQ=MONTHLY;BYDAY=1MO'
    - "Every first Monday of the month": 'FREQ=MONTHLY;BYDAY=1MO'. Ensure the start_time is also a Monday.
    - "Every last Friday of the month": 'FREQ=MONTHLY;BYDAY=-1FR'. Ensure the start_time is also a Friday.
    - "First Monday for 3 months": 'FREQ=MONTHLY;BYDAY=1MO;COUNT=3' - ONE SINGLE add_event call!
    - "Daily for a week": 'FREQ=DAILY;COUNT=7' - ONE SINGLE add_event call!
    - CRITICAL: When user says "Mondays" (plural) without "monthly", it means EVERY Monday (weekly), not monthly!
    - CRITICAL: When user specifies a limit (for X months/weeks/days), always use COUNT or UNTIL in rrule
    - CRITICAL: NEVER make multiple add_event calls for the same recurring pattern!
- If you use a tool, explain what you did in the final response.`
    }],
    role: "model"
  },
  tools: [
    {
      functionDeclarations: [
        {
          name: "add_event",
          description: "Add a new event to the calendar.",
          parameters: {
            type: "OBJECT",
            properties: {
              title: { type: "STRING", description: "Title of the event" },
              description: { type: "STRING", description: "Description of the event" },
              location: { type: "STRING", description: "Location of the event" },
              start_time: { type: "STRING", description: "Start time of the event in ISO 8601 format (YYYY-MM-DDTHH:mm:ss)" },
              end_time: { type: "STRING", description: "End time of the event in ISO 8601 format (YYYY-MM-DDTHH:mm:ss)" },
              all_day: { type: "BOOLEAN", description: "Whether the event is all day" },
              rrule: { type: "STRING", description: "Recurrence rule (RRULE string) for recurring events. Example: 'FREQ=WEEKLY;BYDAY=MO' for every Monday." }
            },
            required: ["title", "start_time", "end_time"]
          }
        },
        {
          name: "update_event",
          description: "Update an existing event in the calendar.",
          parameters: {
            type: "OBJECT",
            properties: {
              id: { type: "STRING", description: "UUID of the event to update" },
              title: { type: "STRING", description: "New title of the event" },
              description: { type: "STRING", description: "New description of the event" },
              location: { type: "STRING", description: "New location of the event" },
              start_time: { type: "STRING", description: "New start time of the event in ISO 8601 format" },
              end_time: { type: "STRING", description: "New end time of the event in ISO 8601 format" },
              all_day: { type: "BOOLEAN", description: "Whether the event is all day" },
              updateType: { type: "STRING", description: "Type of update for recurring events: 'single' (only this instance) or 'all' (all future instances). Default is 'all' if not specified." },
              instanceStartTime: { type: "STRING", description: "Start time of the specific instance to update (required if updateType is 'single') in ISO 8601 format" }
            },
            required: ["id"]
          }
        },
        {
          name: "delete_event",
          description: "Delete an event from the calendar.",
          parameters: {
            type: "OBJECT",
            properties: {
              id: { type: "STRING", description: "UUID of the event to delete" },
              deleteType: { type: "STRING", description: "Type of deletion for recurring events: 'single' (only this instance) or 'all' (all future instances). Default is 'all' if not specified." },
              instanceStartTime: { type: "STRING", description: "Start time of the specific instance to delete (required if deleteType is 'single') in ISO 8601 format" }
            },
            required: ["id"]
          }
        },
        {
          name: "get_events",
          description: "Get events within a date range.",
          parameters: {
            type: "OBJECT",
            properties: {
              start_time: { type: "STRING", description: "Start time of the range in ISO 8601 format" },
              end_time: { type: "STRING", description: "End time of the range in ISO 8601 format" }
            },
            required: ["start_time", "end_time"]
          }
        }
      ]
    }
  ]
});

// Database initialization
async function initDatabase() {
  try {
    // Create events table
    await pool.query(`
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
    `);

    // Create recurrence_rules table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS recurrence_rules (
        rule_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        event_id UUID NOT NULL UNIQUE,
        rrule TEXT NOT NULL,
        FOREIGN KEY (event_id) REFERENCES events(event_id) ON DELETE CASCADE
      );
    `);

    // Create event_exceptions table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS event_exceptions (
        exception_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        original_event_id UUID NOT NULL,
        instance_start_time TIMESTAMPTZ NOT NULL,
        modified_start_time TIMESTAMPTZ,
        modified_end_time TIMESTAMPTZ,
        modified_title TEXT,
        modified_description TEXT,
        modified_location TEXT,
        modified_all_day BOOLEAN,
        is_cancelled BOOLEAN NOT NULL DEFAULT FALSE,
        UNIQUE(original_event_id, instance_start_time),
        FOREIGN KEY (original_event_id) REFERENCES events(event_id) ON DELETE CASCADE
      );
    `);

    // Add new columns if they don't exist (for existing databases)
    try {
      await pool.query('ALTER TABLE event_exceptions ADD COLUMN IF NOT EXISTS modified_title TEXT');
      await pool.query('ALTER TABLE event_exceptions ADD COLUMN IF NOT EXISTS modified_description TEXT');
      await pool.query('ALTER TABLE event_exceptions ADD COLUMN IF NOT EXISTS modified_location TEXT');
      await pool.query('ALTER TABLE event_exceptions ADD COLUMN IF NOT EXISTS modified_all_day BOOLEAN');
    } catch (error) {
      console.log('Columns may already exist:', error.message);
    }

    console.log('Database initialized successfully');
  } catch (error) {
    console.error('Error initializing database:', error);
  }
}

// API Routes

// Get all events
app.get('/api/events', async (req, res) => {
  try {
    const { start, end } = req.query;
    const events = await eventService.getEvents(start, end);
    res.json(events);
  } catch (error) {
    console.error('Error fetching events:', error);
    res.status(500).json({ error: 'Failed to fetch events' });
  }
});

// Create new event
app.post('/api/events', async (req, res) => {
  try {
    const event = await eventService.createEvent(req.body);
    res.status(201).json(event);
  } catch (error) {
    console.error('Error creating event:', error);
    res.status(500).json({ error: 'Failed to create event' });
  }
});

// Update event
app.put('/api/events/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await eventService.updateEvent(id, req.body);
    res.json(result);
  } catch (error) {
    console.error('Error updating event:', error);
    if (error.message === 'Event not found') {
      res.status(404).json({ error: 'Event not found' });
    } else if (error.message.includes('Invalid update type')) {
      res.status(400).json({ error: error.message });
    } else {
      res.status(500).json({ error: 'Failed to update event' });
    }
  }
});

// Delete event with options
app.delete('/api/events/:id', async (req, res) => {
  try {
    const { id } = req.params;
    console.log('DELETE /api/events/:id called with id:', id, 'body:', req.body);
    const result = await eventService.deleteEvent(id, req.body);
    console.log('Delete successful:', result);
    res.json(result);
  } catch (error) {
    console.error('Error deleting event:', error);
    if (error.message === 'Event not found') {
      res.status(404).json({ error: 'Event not found' });
    } else if (error.message.includes('Invalid deleteType')) {
      res.status(400).json({ error: error.message });
    } else {
      res.status(500).json({ error: 'Failed to delete event' });
    }
  }
});

// Get single event by ID
app.get('/api/events/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const eventResult = await pool.query(`
      SELECT 
        e.event_id,
        e.title,
        e.description,
        e.location,
        e.start_time::text as start_time,
        e.end_time::text as end_time,
        e.all_day,
        e.status,
        e.created_at,
        e.updated_at,
        e.uid,
        rr.rrule 
      FROM events e 
      LEFT JOIN recurrence_rules rr ON e.event_id = rr.event_id
      WHERE e.event_id = $1
    `, [id]);

    if (eventResult.rows.length === 0) {
      return res.status(404).json({ error: 'Event not found' });
    }

    res.json(eventResult.rows[0]);
  } catch (error) {
    console.error('Error fetching event:', error);
    res.status(500).json({ error: 'Failed to fetch event' });
  }
});

// Get recurring event instances
app.get('/api/events/:id/instances', async (req, res) => {
  try {
    const { id } = req.params;
    const { start, end } = req.query;

    // Reuse logic from eventService if possible, or keep as is since it's specific
    // For now, keeping existing logic but using pool from db.js

    const eventResult = await pool.query(`
      SELECT 
        e.event_id,
        e.title,
        e.description,
        e.location,
        e.start_time::text as start_time,
        e.end_time::text as end_time,
        e.all_day,
        e.status,
        e.created_at,
        e.updated_at,
        e.uid,
        rr.rrule 
      FROM events e 
      LEFT JOIN recurrence_rules rr ON e.event_id = rr.event_id
      WHERE e.event_id = $1
    `, [id]);

    if (eventResult.rows.length === 0) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const event = eventResult.rows[0];

    if (!event.rrule) {
      return res.json([event]);
    }

    const rruleStartDate = new Date(event.start_time.replace(' ', 'T'));
    const rruleOptions = {
      ...RRule.parseString(event.rrule),
      dtstart: rruleStartDate
    };

    const rrule = new RRule(rruleOptions);

    let startDate, endDate;

    if (start) {
      startDate = new Date(start);
    } else {
      const startTimeStr = event.start_time;
      const isoString = startTimeStr.replace(' ', 'T');
      startDate = new Date(isoString);
    }

    endDate = new Date(end || '2100-01-01');

    const instances = rrule.between(startDate, endDate, true);

    const exceptionsResult = await pool.query(`
      SELECT * FROM event_exceptions WHERE original_event_id = $1
    `, [id]);

    const exceptions = exceptionsResult.rows;

    const finalInstances = instances.map(instance => {
      const exception = exceptions.find(ex => {
        const exDate = new Date(ex.instance_start_time);
        const instanceDate = new Date(instance);
        return exDate.getTime() === instanceDate.getTime();
      });

      if (exception) {
        if (exception.is_cancelled) {
          return null;
        }
        return {
          ...event,
          title: exception.modified_title || event.title,
          description: exception.modified_description || event.description,
          location: exception.modified_location || event.location,
          all_day: exception.modified_all_day !== null ? exception.modified_all_day : event.all_day,
          start_time: exception.modified_start_time || instance,
          end_time: exception.modified_end_time ||
            new Date(instance.getTime() + (new Date(event.end_time) - new Date(event.start_time))),
          is_exception: true,
          original_start_time: instance
        };
      }

      return {
        ...event,
        start_time: instance,
        end_time: new Date(instance.getTime() + (new Date(event.end_time) - new Date(event.start_time)))
      };
    }).filter(instance => instance !== null);

    res.json(finalInstances);
  } catch (error) {
    console.error('Error fetching event instances:', error);
    res.status(500).json({ error: 'Failed to fetch event instances' });
  }
});

// Chatbot endpoint
app.post('/api/chatbot', async (req, res) => {
  try {
    let { message, conversationHistory = [] } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    // Pre-process message to handle "next [day]" ambiguity by replacing with specific date
    const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
    const lowerMessage = message.toLowerCase();

    days.forEach(day => {
      const regex = new RegExp(`next\\s+${day}`, 'gi');
      if (regex.test(message)) {
        // Calculate the date for the next occurrence of this day
        const today = moment();
        let targetDate = moment().day(day);

        // If target date is today or in the past, add 7 days to get next week's
        // BUT we want "next [day]" to be the *soonest* future occurrence
        // moment().day() sets the day of the current week (Sun-Sat or Mon-Sun depending on locale)

        // Let's use a simpler logic:
        // 1. Get day index (0-6)
        // 2. Calculate difference
        // 3. Add difference

        const dayIndex = moment().day(day).day(); // 0-6
        const currentDayIndex = moment().day();

        let daysToAdd = dayIndex - currentDayIndex;
        if (daysToAdd <= 0) {
          daysToAdd += 7;
        }

        // Special case: If today is Saturday (6) and we want Sunday (0), daysToAdd is 1.
        // If today is Friday (5) and we want Monday (1), daysToAdd is 3.

        targetDate = moment().add(daysToAdd, 'days');
        const formattedDate = targetDate.format('MMMM D, YYYY');

        console.log(`Replacing "next ${day}" with "${formattedDate}"`);
        message = message.replace(regex, formattedDate);
      }
    });

    const eventsResult = await pool.query(`
      SELECT e.event_id, e.title, e.description, e.location, e.start_time, e.end_time, r.rrule 
      FROM events e
      LEFT JOIN recurrence_rules r ON e.event_id = r.event_id
      WHERE e.start_time >= NOW() OR r.rrule IS NOT NULL 
      ORDER BY e.start_time ASC
      LIMIT 50
    `);
    const events = eventsResult.rows;

    // Create context about the calendar (simplified to avoid token limit issues)
    const calendarContext = `
You are a helpful calendar assistant. Current time: ${new Date().toISOString()}
Today is ${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}

CRITICAL: UNDERSTAND EVENT CREATION PATTERNS:

INDIVIDUAL EVENTS (Create SEPARATE events):
- "Meeting on Monday, Tuesday and Wednesday" = 3 SEPARATE add_event calls
- "Add event on Dec 1, Dec 3, and Dec 5" = 3 SEPARATE add_event calls
- User lists specific dates = INDIVIDUAL events for each date
- DO NOT create recurring events unless user explicitly says "every", "weekly", "daily", etc.

RECURRING EVENTS WITH LIMIT (Use ONE add_event with COUNT):
- "First Monday for 3 months" = ONE add_event with rrule: 'FREQ=MONTHLY;BYDAY=1MO;COUNT=3'
- "Daily for a week" = ONE add_event with rrule: 'FREQ=DAILY;COUNT=7'
- "Every Monday for 5 weeks" = ONE add_event with rrule: 'FREQ=WEEKLY;BYDAY=MO;COUNT=5'
- CRITICAL: NEVER create multiple add_event calls for the same recurring pattern!
- ALWAYS use COUNT parameter when user specifies a duration/limit

RECURRING EVENTS WITHOUT LIMIT (Use rrule without COUNT):
- "Meeting every Monday" = Use rrule: 'FREQ=WEEKLY;BYDAY=MO'
- "Daily standup" = Use rrule: 'FREQ=DAILY'
- "Monthly review" = Use rrule: 'FREQ=MONTHLY'

CRITICAL: UNDERSTAND USER INTENT - UPDATE vs DELETE:

UPDATE requests (DO NOT DELETE):
- "change X to Y", "move X to Y", "reschedule X", "update X"
- "set time to", "change time to", "move to 6pm"
- For updates: use update_event tool with new times

DELETE requests (REMOVE EVENT):
- "delete X", "remove X", "cancel X"
- For deletes: use delete_event tool

CONVERSATION FLOW:

1. For UPDATE requests with time change:
   → Find the event
   → For recurring: Ask "Update just this occurrence or all?"
   → Use update_event with new start_time/end_time
   → DO NOT DELETE THE EVENT!

2. For DELETE requests:
   → Find the event
   → For recurring: Ask "Delete just this occurrence or all?"
   → Use delete_event tool

3. When user says "change daily standup to 6pm":
   → This is UPDATE, not DELETE
   → Find the event, update its time
   → For recurring, handle updateType properly

IMPORTANT: When user clearly specifies an event name like "meeting", search for it and proceed - don't ask again!

Events in calendar (with full IDs for your use):
${events.length > 0 ? events.slice(0, 20).map(e => {
  const startDate = new Date(e.start_time);
  const endDate = new Date(e.end_time);
  const dateStr = startDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const startTime = startDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  const endTime = endDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  return `- ${e.title} | ${dateStr} ${startTime}-${endTime}${e.rrule ? ' (Recurring)' : ''} | FullID: ${e.event_id}`;
}).join('\n') : 'No events found.'}

CRITICAL RULES - YOU MUST FOLLOW THESE:
1. DISTINGUISH UPDATE vs DELETE:
   - "change/move/reschedule/set time" = UPDATE (use update_event)
   - "delete/remove/cancel" = DELETE (use delete_event)
   - NEVER delete when user wants to update!

2. For UPDATES:
   - Use update_event with the event's full ID
   - Include new start_time and end_time
   - For recurring: use updateType='single' or 'all'

3. For DELETES:
   - Use delete_event with the event's full ID
   - For recurring: use deleteType='single' or 'all'

4. You have FULL event IDs (FullID: xxx) - USE THEM!
5. NEVER ask for IDs - find events by name/date/time

User: ${message}
`;

    // Build conversation history for Gemini
    // Build conversation history for Gemini

    const chat = model.startChat({
      history: conversationHistory.map(msg => ({
        role: msg.role,
        parts: [{ text: msg.content }]
      })),
      generationConfig: {
        maxOutputTokens: 1000,
        temperature: 0.7,
      },
    });

    console.log('Sending message to Gemini API...');

    // Add timeout for the API call
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Gemini API timeout after 30 seconds')), 30000);
    });

    const apiPromise = chat.sendMessage(calendarContext);

    const result = await Promise.race([apiPromise, timeoutPromise]);
    const response = result.response;

    console.log('Received response from Gemini API');

    // Handle function calls
    const functionCalls = response.functionCalls();

    if (functionCalls && functionCalls.length > 0) {
      const functionResponses = [];

      // Process all function calls
      for (const call of functionCalls) {
        const { name, args } = call;
        let toolResult;

        try {
          console.log(`Processing function call: ${name}`, args);

          if (name === 'add_event') {
            const { title, description, location, start_time, end_time, all_day, rrule } = args;

            // Validate required fields
            if (!title) {
              throw new Error('Event title is required');
            }
            if (!start_time || !end_time) {
              throw new Error('Start and end times are required');
            }

            // Validate dates
            const startDate = new Date(start_time);
            const endDate = new Date(end_time);
            if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
              throw new Error('Invalid date format');
            }
            if (endDate <= startDate) {
              throw new Error('End time must be after start time');
            }

            const result = await eventService.createEvent({
              title,
              description,
              location,
              start_time,
              end_time,
              all_day,
              rrule
            });
            toolResult = { success: true, event: result, message: `Created event "${title}"` };

          } else if (name === 'update_event') {
            const { id, ...updateData } = args;

            if (!id) {
              throw new Error('Event ID is required for update');
            }

            // Validate UUID format
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
            if (!uuidRegex.test(id)) {
              throw new Error(`Invalid event ID format: ${id}. Please use the event's UUID.`);
            }

            // If updating times, validate them
            if (updateData.start_time && updateData.end_time) {
              const startDate = new Date(updateData.start_time);
              const endDate = new Date(updateData.end_time);
              if (endDate <= startDate) {
                throw new Error('End time must be after start time');
              }
            }

            toolResult = await eventService.updateEvent(id, updateData);
            toolResult.message = `Updated event successfully`;

          } else if (name === 'delete_event') {
            const { id, deleteType, instanceStartTime } = args;

            if (!id) {
              throw new Error('Event ID is required for deletion');
            }

            // Validate UUID format
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
            if (!uuidRegex.test(id)) {
              throw new Error(`Invalid event ID format: ${id}. Please use the event's UUID.`);
            }

            // Check if it's a recurring event deletion
            if (deleteType === 'single' || deleteType === 'future') {
              if (!instanceStartTime) {
                throw new Error(`Instance start time is required for ${deleteType} deletion of recurring events`);
              }
            }

            toolResult = await eventService.deleteEvent(id, { deleteType, instanceStartTime });
            const deleteMessage = deleteType === 'all' ? 'Deleted entire event series' :
                                deleteType === 'single' ? 'Deleted single occurrence' :
                                deleteType === 'future' ? 'Deleted this and future occurrences' :
                                'Deleted event';
            toolResult.message = deleteMessage;

          } else if (name === 'get_events') {
            const { start, end } = args;

            // If dates provided, validate them
            if (start) {
              const startDate = new Date(start);
              if (isNaN(startDate.getTime())) {
                throw new Error('Invalid start date format');
              }
            }
            if (end) {
              const endDate = new Date(end);
              if (isNaN(endDate.getTime())) {
                throw new Error('Invalid end date format');
              }
            }

            toolResult = await eventService.getEvents(start, end);
            toolResult = { success: true, events: toolResult, count: toolResult.length };

          } else {
            toolResult = { error: `Unknown function: ${name}` };
          }

          // Ensure the result is a plain JSON object (convert Dates to strings)
          const serializedResult = JSON.parse(JSON.stringify(toolResult));

          functionResponses.push({
            functionResponse: {
              name: name,
              response: { result: serializedResult }
            }
          });
        } catch (error) {
          console.error(`Tool execution error for ${name}:`, error);
          functionResponses.push({
            functionResponse: {
              name: name,
              response: { error: error.message }
            }
          });
        }
      }

      try {
        // Send all tool results back to model
        const result2 = await chat.sendMessage(functionResponses);
        const response2 = result2.response;

        res.json({
          message: response2.text(),
          actionPerformed: true,
          conversationHistory: [
            ...conversationHistory,
            { role: 'user', content: message },
            { role: 'model', content: response2.text() }
          ]
        });
      } catch (error) {
        console.error('Error sending function responses:', error);
        res.json({
          message: `I tried to perform the actions but encountered an error: ${error.message}`,
          conversationHistory: [
            ...conversationHistory,
            { role: 'user', content: message },
            { role: 'model', content: `Error: ${error.message}` }
          ]
        });
      }
    } else {
      const botMessage = response.text();
      res.json({
        message: botMessage,
        conversationHistory: [
          ...conversationHistory,
          { role: 'user', content: message },
          { role: 'model', content: botMessage }
        ]
      });
    }

  } catch (error) {
    console.error('Chatbot error:', error);

    // Provide more specific error messages
    if (error.message && error.message.includes('timeout')) {
      res.status(504).json({
        error: 'The AI assistant took too long to respond. Please try again.',
        details: 'Request timeout'
      });
    } else if (error.message && error.message.includes('API')) {
      res.status(503).json({
        error: 'The AI service is temporarily unavailable. Please try again in a moment.',
        details: error.message
      });
    } else {
      res.status(500).json({
        error: 'Failed to process your request. Please try again.',
        details: error.message || 'Unknown error'
      });
    }
  }
});

// Serve React app
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'client/build', 'index.html'));
});

// Initialize database and start server
initDatabase().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
});
