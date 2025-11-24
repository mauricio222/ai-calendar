# AI Chatbot Setup Guide

Your Calendar App now includes an AI-powered chatbot using Google's Gemini API!

## Features

The chatbot can help you:
- View upcoming events
- Find events by date, title, or description
- Get information about specific events
- Understand your schedule
- Answer questions about your calendar

## Setup Instructions

### 1. Get a Gemini API Key

1. Visit [Google AI Studio](https://makersuite.google.com/app/apikey)
2. Sign in with your Google account
3. Click "Create API Key"
4. Copy your API key

### 2. Configure the API Key

Open the `.env` file in the root directory and replace `YOUR_GEMINI_API_KEY_HERE` with your actual API key:

```env
GEMINI_API_KEY=your_actual_api_key_here
```

### 3. Restart the Server

After updating the `.env` file, restart the server:

```bash
# Stop the current server (Ctrl+C)
# Then restart it
npm run dev
```

## Using the Chatbot

1. Open your calendar app at http://localhost:3000
2. Click the purple chat button in the bottom-right corner
3. Start asking questions about your calendar!

### Example Questions

- "What events do I have today?"
- "Show me my meetings this week"
- "Do I have anything scheduled for tomorrow?"
- "What's on my calendar for [specific date]?"
- "Tell me about the [event name] event"
- "When is my next meeting?"

## Gemini API Free Tier

The free tier includes:
- 15 requests per minute
- 1 million tokens per day
- 1,500 requests per day

This is more than enough for personal calendar use!

## Troubleshooting

### "Failed to process chatbot request" error

- Make sure you've set up your Gemini API key in the `.env` file
- Verify the API key is valid
- Check that you haven't exceeded the free tier rate limits

### Chatbot not responding

- Ensure the backend server is running on port 5000
- Check the browser console for errors
- Verify the database has events (the chatbot needs calendar data to work with)

## Technical Details

- **Backend**: Node.js with `@google/generative-ai` package
- **Frontend**: React with custom chat UI
- **Model**: Gemini 1.5 Flash (fast and efficient)
- **API Endpoint**: `/api/chatbot` (POST)

The chatbot has access to your calendar events and uses them as context when answering questions. It maintains conversation history during the session for more natural interactions.

## Privacy Note

Your calendar data is sent to Google's Gemini API to generate responses. No data is stored permanently by Gemini, but if you have privacy concerns, you may want to review [Google's AI principles](https://ai.google/principles/).
