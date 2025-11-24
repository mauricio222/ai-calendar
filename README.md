# AI Calendar

An intelligent calendar application powered by Google's Gemini AI that understands natural language commands. Manage your schedule by simply talking to it like you would to a personal assistant.

## Key AI Features

### Natural Language Processing
Talk to your calendar naturally - no need to fill out forms or click through menus:
- **"Add Meeting with John tomorrow at 3pm"** - Creates the event instantly
- **"Schedule lunch on Monday, Tuesday and Wednesday next week at noon"** - Creates individual events for specific days
- **"Team standup every Monday at 9am for 5 weeks"** - Creates recurring events with proper limits
- **"Move today's meeting to 4pm"** - Updates event times intelligently
- **"Cancel all meetings with Sarah"** - Deletes events based on content

### Intelligent Event Understanding
The AI distinguishes between different types of requests:
- **Specific dates**: "Mon, Tue, Wed next week" → Creates 3 separate events
- **Recurring events**: "Every Monday" → Creates a recurring series
- **Limited recurrence**: "Daily for a week" → Recurring event with COUNT limit
- **One-time changes**: "Just this meeting" → Modifies single occurrence
- **Series updates**: "All future meetings" → Updates entire series

### Smart Context Awareness
- Understands relative dates: "tomorrow", "next week", "in 3 days"
- Handles time zones correctly
- Infers duration when not specified (defaults to 1 hour)
- Distinguishes between UPDATE requests ("change", "move") and DELETE requests ("cancel", "remove")

### Conversational Interface
- Multi-turn conversations for clarification
- Asks for confirmation on ambiguous requests
- Provides helpful feedback on what was done
- Remembers context within a conversation

## Traditional Features

### Event Management
- ✅ Create, edit, and delete events
- ✅ Full recurring event support (daily, weekly, monthly, yearly)
- ✅ Multiple deletion options for recurring events:
  - Delete single occurrence
  - Delete this and future occurrences
  - Delete entire series
- ✅ All-day events support
- ✅ Event details: title, description, location, time

### Calendar Views
- ✅ Month view
- ✅ Week view
- ✅ Day view
- ✅ Modern, responsive UI

## Technology Stack

### Backend
- **Node.js** - Runtime environment
- **Express** - Web framework
- **PostgreSQL** - Database for event storage
- **Google Gemini AI** - Natural language processing and function calling
- **rrule** - RRULE (RFC 5545) parsing for recurring events
- **moment** - Date/time handling

### Frontend
- **React** - UI framework
- **react-big-calendar** - Calendar component
- **axios** - HTTP client for API communication
- **CSS3** - Modern styling

## Database Schema

### Events Table
Stores the base event information:
```sql
CREATE TABLE events (
    event_id UUID PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    location TEXT,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    all_day BOOLEAN DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'confirmed',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    uid TEXT UNIQUE NOT NULL
);
```

### Recurrence Rules Table
Stores RRULE strings for recurring events:
```sql
CREATE TABLE recurrence_rules (
    rule_id UUID PRIMARY KEY,
    event_id UUID NOT NULL UNIQUE,
    rrule TEXT NOT NULL,
    FOREIGN KEY (event_id) REFERENCES events(event_id) ON DELETE CASCADE
);
```

### Event Exceptions Table
Handles modifications to specific instances of recurring events:
```sql
CREATE TABLE event_exceptions (
    exception_id UUID PRIMARY KEY,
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
```

## Prerequisites

- Node.js (v14 or higher)
- PostgreSQL (v12 or higher)
- npm or yarn
- Google Gemini API key ([Get one here](https://ai.google.dev/))

## Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/ai-calendar.git
   cd ai-calendar
   ```

2. **Install server dependencies**
   ```bash
   npm install
   ```

3. **Install client dependencies**
   ```bash
   cd client
   npm install
   cd ..
   ```

4. **Set up PostgreSQL database**
   ```bash
   # Create a PostgreSQL database
   createdb ai_calendar
   ```

5. **Configure environment variables**
   Create a `.env` file in the root directory:
   ```env
   DATABASE_URL=postgresql://username:password@localhost:5432/ai_calendar
   PORT=5000
   NODE_ENV=development
   GEMINI_API_KEY=your_gemini_api_key_here
   ```

   To get a Gemini API key:
   - Visit [Google AI Studio](https://ai.google.dev/)
   - Sign in with your Google account
   - Create a new API key
   - Copy it to your `.env` file

## Running the Application

### Development Mode

1. **Start the backend server**
   ```bash
   npm run dev
   ```
   The server will run on http://localhost:5000

2. **Start the frontend** (in a new terminal)
   ```bash
   npm run client
   ```
   The client will run on http://localhost:3000

3. **Access the application**
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:5000

### Production Mode

1. **Build the client**
   ```bash
   npm run build
   ```

2. **Start the server**
   ```bash
   npm start
   ```

## API Endpoints

### Events
- `GET /api/events` - Get all events
- `GET /api/events/:id` - Get a specific event
- `POST /api/events` - Create a new event
- `PUT /api/events/:id` - Update an event
- `DELETE /api/events/:id` - Delete an event

### AI Chatbot
- `POST /api/chatbot` - Send natural language commands to the AI assistant

### Event Instances
- `GET /api/events/:id/instances` - Get instances of a recurring event

## Example Natural Language Commands

### Creating Events
- "Add team meeting tomorrow at 10am"
- "Schedule dentist appointment on Friday at 2:30pm"
- "Create daily standup every weekday at 9am"
- "Add monthly review on the first Monday of each month"
- "Meeting with clients on Dec 1, Dec 5, and Dec 10 at 3pm"

### Updating Events
- "Move tomorrow's meeting to 4pm"
- "Change the location of today's standup to Conference Room B"
- "Reschedule Friday's lunch to next Monday"
- "Update all future team meetings to start at 11am"

### Deleting Events
- "Cancel today's meeting"
- "Delete all events with John"
- "Remove the team standup series"
- "Cancel just this one occurrence"

### Querying
- "What meetings do I have today?"
- "Show me next week's schedule"
- "Do I have any meetings on Monday?"

## Recurring Events

The application supports full RRULE (RFC 5545) specification:

### Supported Frequencies
- **DAILY**: `FREQ=DAILY`
- **WEEKLY**: `FREQ=WEEKLY;BYDAY=MO,WE,FR`
- **MONTHLY**: `FREQ=MONTHLY;BYDAY=1MO` (first Monday)
- **YEARLY**: `FREQ=YEARLY`

### Examples
- Daily for 7 days: `FREQ=DAILY;COUNT=7`
- Every Monday for 5 weeks: `FREQ=WEEKLY;BYDAY=MO;COUNT=5`
- First Monday for 3 months: `FREQ=MONTHLY;BYDAY=1MO;COUNT=3`
- Weekly every 2 weeks: `FREQ=WEEKLY;INTERVAL=2`
- Until specific date: `FREQ=MONTHLY;UNTIL=20241231T235959Z`

## Project Structure

```
ai-calendar/
├── server.js              # Express server with AI integration
├── eventService.js        # Event CRUD operations and business logic
├── db.js                  # Database connection configuration
├── package.json           # Server dependencies
├── .env                   # Environment variables (not in git)
├── .gitignore            # Git ignore rules
├── README.md             # This file
├── CHATBOT_SETUP.md      # AI chatbot configuration details
├── client/               # React frontend
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Calendar.js        # Main calendar view
│   │   │   ├── EventModal.js      # Event creation/editing modal
│   │   │   ├── DeleteModal.js     # Deletion confirmation modal
│   │   │   └── Chatbot.js         # AI chatbot interface
│   │   ├── App.js                 # Main application component
│   │   ├── index.js               # React entry point
│   │   └── index.css              # Global styles
│   └── package.json
└── node_modules/
```

## How the AI Works

The application uses **Google's Gemini 2.0 Flash** model with function calling capabilities:

1. **User Input**: You type a natural language command in the chatbot
2. **Context Building**: The system sends your message along with:
   - Current date/time
   - Your existing events
   - Instructions for understanding different request patterns
3. **AI Processing**: Gemini analyzes your intent and decides which function to call:
   - `add_event` - Create new events
   - `update_event` - Modify existing events
   - `delete_event` - Remove events
   - `get_events` - Retrieve event information
4. **Function Execution**: The selected function runs with AI-determined parameters
5. **Response**: The AI generates a natural language confirmation

### AI System Prompts
The AI is trained with specific instructions to:
- Distinguish between individual events and recurring patterns
- Understand the difference between updating and deleting
- Handle time zones correctly
- Use proper RRULE syntax for recurring events
- Ask for clarification when requests are ambiguous

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request. For major changes:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## Future Enhancements

- [ ] Voice input support
- [ ] Calendar sharing and collaboration
- [ ] Email notifications and reminders
- [ ] Integration with Google Calendar, Outlook
- [ ] Mobile app (React Native)
- [ ] Event templates and quick actions
- [ ] Analytics and insights on schedule patterns
- [ ] Multi-language support
- [ ] Dark mode

## License

MIT License - see LICENSE file for details

## Acknowledgments

- Built with [Google Gemini AI](https://ai.google.dev/)
- Calendar UI powered by [react-big-calendar](https://github.com/jquense/react-big-calendar)
- RRULE handling by [rrule.js](https://github.com/jakubroztocil/rrule)

## Support

For issues, questions, or contributions, please open an issue on GitHub.

---

**Made with ❤️ and AI**
