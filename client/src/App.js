import React, { useState, useEffect } from 'react';
import { Calendar, momentLocalizer } from 'react-big-calendar';
import moment from 'moment';
import axios from 'axios';
import EventModal from './components/EventModal';
import DeleteModal from './components/DeleteModal';
import UpdateModal from './components/UpdateModal';
import Chatbot from './components/Chatbot';
import 'react-big-calendar/lib/css/react-big-calendar.css';

const localizer = momentLocalizer(moment);

function App() {
  const [events, setEvents] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [editingEvent, setEditingEvent] = useState(null);
  const [deleteEvent, setDeleteEvent] = useState(null);
  const [pendingEventData, setPendingEventData] = useState(null);
  const [isSingleOccurrence, setIsSingleOccurrence] = useState(false);
  const [isChatbotOpen, setIsChatbotOpen] = useState(false);

  useEffect(() => {
    fetchEvents();
  }, []);

  const fetchEvents = async () => {
    try {
      const response = await axios.get('/api/events');
      console.log('Raw events from API:', response.data);
      const processedEvents = [];

      for (const event of response.data) {
        if (event.rrule) {
          // For recurring events, the server now provides processed instances
          // Each instance needs to be formatted for the calendar
          const instance = {
            ...event,
            id: `${event.event_id}-${event.start_time}`,
            event_id: event.event_id,
            originalEventId: event.event_id,
            isRecurring: true,
            is_exception: event.is_exception || false,
            start: new Date(event.start_time),
            end: new Date(event.end_time)
          };
          processedEvents.push(instance);
        } else {
          // Single event
          processedEvents.push({
            ...event,
            id: event.event_id,
            start: new Date(event.start_time),
            end: new Date(event.end_time)
          });
        }
      }

      console.log('Final processed events:', processedEvents);
      setEvents(processedEvents);
    } catch (error) {
      console.error('Error fetching events:', error);
    }
  };

  const handleSelect = ({ start, end }) => {
    const endTime = new Date(start.getTime() + 60 * 60 * 1000); // 1 hour after start
    setEditingEvent({
      title: '',
      description: '',
      location: '',
      start_time: start.toISOString(),
      end_time: endTime.toISOString(),
      all_day: false,
      rrule: ''
    });
    setIsModalOpen(true);
  };

  const handleEventSelect = async (event) => {
    setSelectedEvent(event);

    // For recurring events, fetch the original event data to get the rrule
    let originalEventData = null;
    if (event.originalEventId) {
      try {
        const response = await axios.get(`/api/events/${event.originalEventId}`);
        originalEventData = response.data;
      } catch (error) {
        console.error('Error fetching original event:', error);
      }
    }

    // Check if this is a recurring event
    const isRecurring = event.isRecurring || originalEventData?.rrule;

    if (isRecurring) {
      // For recurring events, show update choice modal first
      setIsUpdateModalOpen(true);
    } else {
      // For non-recurring events, open edit modal directly
      console.log('Setting up editing event for non-recurring event:', event);
      console.log('Event start_time:', event.start_time);
      console.log('Event start:', event.start);
      console.log('Event end_time:', event.end_time);
      console.log('Event end:', event.end);

      // Use the most reliable time source
      const startTime = event.start_time || (event.start ? event.start.toISOString() : null);
      const endTime = event.end_time || (event.end ? event.end.toISOString() : null);

      console.log('Selected startTime:', startTime);
      console.log('Selected endTime:', endTime);

      setEditingEvent({
        event_id: event.originalEventId || event.event_id,
        title: event.title,
        description: event.description,
        location: event.location,
        start_time: startTime,
        end_time: endTime,
        all_day: event.all_day,
        rrule: originalEventData?.rrule || event.rrule || ''
      });
      setIsModalOpen(true);
    }
  };

  const handleSaveEvent = async (eventData) => {
    try {
      console.log('handleSaveEvent called with:', eventData);
      console.log('selectedEvent:', selectedEvent);
      console.log('isSingleOccurrence:', isSingleOccurrence);

      // Check if this is a recurring event
      const isRecurring = selectedEvent?.isRecurring || selectedEvent?.rrule || eventData.rrule;
      console.log('isRecurring:', isRecurring);

      // Determine the correct event ID for recurring events
      const eventId = isRecurring ? (selectedEvent?.originalEventId || selectedEvent?.event_id) : eventData.event_id;
      console.log('Using eventId:', eventId);

      if (eventId) {
        if (isRecurring && !isSingleOccurrence) {
          // Update all events in series
          console.log('Updating all events in series');
          console.log('Event data being sent:', {
            ...eventData,
            event_id: eventId,
            updateType: 'all'
          });
          const response = await axios.put(`/api/events/${eventId}`, {
            ...eventData,
            event_id: eventId,
            updateType: 'all'
          });
          console.log('Update response:', response.data);
        } else if (isRecurring && isSingleOccurrence) {
          // Update single occurrence of recurring event
          console.log('Updating single occurrence of recurring event');
          console.log('Selected event start_time:', selectedEvent?.start_time);
          console.log('Selected event start:', selectedEvent?.start);

          // Use the most reliable time source for instanceStartTime
          const instanceStartTime = selectedEvent?.start_time ||
            (selectedEvent?.start ? moment(selectedEvent.start).format('YYYY-MM-DDTHH:mm:ss') : null);

          console.log('Using instanceStartTime:', instanceStartTime);

          const response = await axios.put(`/api/events/${eventId}`, {
            ...eventData,
            event_id: eventId,
            updateType: 'single',
            instanceStartTime: instanceStartTime
          });
          console.log('Single occurrence update response:', response.data);
        } else {
          // Update existing non-recurring event
          console.log('Updating non-recurring event');
          await axios.put(`/api/events/${eventId}`, {
            ...eventData,
            event_id: eventId
          });
        }
      } else {
        // Create new event
        console.log('Creating new event');
        console.log('Event data for creation:', eventData);
        const response = await axios.post('/api/events', eventData);
        console.log('Creation response:', response.data);
      }

      setIsModalOpen(false);
      setEditingEvent(null);
      setSelectedEvent(null);
      setIsSingleOccurrence(false);
      fetchEvents();
    } catch (error) {
      console.error('Error saving event:', error);
    }
  };

  const handleUpdateChoice = async (updateType) => {
    try {
      if (updateType === 'single') {
        // For single occurrence, set up the editing event and continue
        setIsSingleOccurrence(true);
        setIsUpdateModalOpen(false);

        // Set up the editing event for single occurrence
        const event = selectedEvent;
        let originalEventData = null;
        if (event.originalEventId) {
          try {
            const response = await axios.get(`/api/events/${event.originalEventId}`);
            originalEventData = response.data;
          } catch (error) {
            console.error('Error fetching original event:', error);
          }
        }

        console.log('Setting up editing event for single occurrence:', event);
        console.log('Event start_time:', event.start_time);
        console.log('Event start:', event.start);
        console.log('Event end_time:', event.end_time);
        console.log('Event end:', event.end);

        // Use the most reliable time source - avoid toISOString() which converts to UTC
        const startTime = event.start_time || (event.start ? moment(event.start).format('YYYY-MM-DDTHH:mm:ss') : null);
        const endTime = event.end_time || (event.end ? moment(event.end).format('YYYY-MM-DDTHH:mm:ss') : null);

        console.log('Selected startTime:', startTime);
        console.log('Selected endTime:', endTime);

        setEditingEvent({
          event_id: event.originalEventId || event.event_id,
          title: event.title,
          description: event.description,
          location: event.location,
          start_time: startTime,
          end_time: endTime,
          all_day: event.all_day,
          rrule: originalEventData?.rrule || event.rrule || ''
        });
        setIsModalOpen(true);
      } else {
        // For series update, set up the editing event normally
        setIsSingleOccurrence(false);
        setIsUpdateModalOpen(false);

        // Set up the editing event for series update
        const event = selectedEvent;
        let originalEventData = null;
        if (event.originalEventId) {
          try {
            const response = await axios.get(`/api/events/${event.originalEventId}`);
            originalEventData = response.data;
          } catch (error) {
            console.error('Error fetching original event:', error);
          }
        }

        console.log('Setting up editing event for series update:', event);
        console.log('Event start_time:', event.start_time);
        console.log('Event start:', event.start);
        console.log('Event end_time:', event.end_time);
        console.log('Event end:', event.end);

        // Use the most reliable time source - avoid toISOString() which converts to UTC
        const startTime = event.start_time || (event.start ? moment(event.start).format('YYYY-MM-DDTHH:mm:ss') : null);
        const endTime = event.end_time || (event.end ? moment(event.end).format('YYYY-MM-DDTHH:mm:ss') : null);

        console.log('Selected startTime:', startTime);
        console.log('Selected endTime:', endTime);

        setEditingEvent({
          event_id: event.originalEventId || event.event_id,
          title: event.title,
          description: event.description,
          location: event.location,
          start_time: startTime,
          end_time: endTime,
          all_day: event.all_day,
          rrule: originalEventData?.rrule || event.rrule || ''
        });
        setIsModalOpen(true);
      }
    } catch (error) {
      console.error('Error handling update choice:', error);
    }
  };

  const handleDeleteEvent = (event) => {
    // Ensure the event has all necessary properties for recurring events
    // For recurring events that went through UpdateModal, we need to use editingEvent
    // which contains the rrule and proper event_id
    const eventToDelete = {
      ...event,
      // Make sure we preserve the rrule from editingEvent if it exists
      rrule: event.rrule || editingEvent?.rrule || selectedEvent?.rrule,
      // For recurring events, use the main event_id (not originalEventId for instances)
      event_id: editingEvent?.event_id || event.event_id || event.originalEventId,
      // Preserve the originalEventId for reference
      originalEventId: event.originalEventId || editingEvent?.event_id || event.event_id,
      // Include other necessary fields
      title: event.title || editingEvent?.title,
      start_time: event.start_time || editingEvent?.start_time,
      isRecurring: !!(event.rrule || editingEvent?.rrule || selectedEvent?.rrule)
    };
    setDeleteEvent(eventToDelete);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async (deleteType, instanceStartTime) => {
    try {
      // For "all" deletion type, we want to delete the main recurring event
      // For "single" or "future", we use the originalEventId if it's an instance
      let eventId;
      if (deleteType === 'all') {
        // For deleting all events in series, use the main event ID
        eventId = deleteEvent.event_id || deleteEvent.originalEventId;
      } else {
        // For single/future deletions, use originalEventId if it's an instance
        eventId = deleteEvent.originalEventId || deleteEvent.event_id;
      }

      console.log('Deleting event with:', { eventId, deleteType, instanceStartTime });
      console.log('deleteEvent object:', deleteEvent);

      if (!eventId) {
        console.error('No event ID found for deletion');
        alert('Unable to delete event: No event ID found');
        return;
      }

      const response = await axios.delete(`/api/events/${eventId}`, {
        data: { deleteType, instanceStartTime }
      });

      console.log('Delete response:', response.data);

      // Close all modals
      setIsDeleteModalOpen(false);
      setDeleteEvent(null);
      setIsModalOpen(false);
      setEditingEvent(null);
      setSelectedEvent(null);

      // Refresh events with a small delay to ensure database has updated
      setTimeout(() => {
        fetchEvents();
      }, 300);
    } catch (error) {
      console.error('Error deleting event:', error);
      alert(`Failed to delete event: ${error.response?.data?.error || error.message}`);
    }
  };

  const eventStyleGetter = (event) => {
    let style = {
      backgroundColor: '#667eea',
      borderRadius: '4px',
      opacity: 0.8,
      color: 'white',
      border: '0px',
      display: 'block'
    };

    if (event.isRecurring) {
      style.borderLeft = '4px solid #764ba2';
    }

    return {
      style
    };
  };

  const EventComponent = ({ event }) => {
    const formatTime = (date) => {
      if (!date) return '';
      const momentDate = moment(date);
      return momentDate.format('h:mm A');
    };

    const formatDate = (date) => {
      if (!date) return '';
      const momentDate = moment(date);
      return momentDate.format('MMM D');
    };

    const isAllDay = event.all_day;
    const startTime = formatTime(event.start);
    const endTime = formatTime(event.end);
    const dateStr = formatDate(event.start);

    return (
      <div className="custom-event">
        <div className="event-title">{event.title}</div>
        {!isAllDay && (
          <div className="event-time">
            {startTime} - {endTime}
          </div>
        )}
        {isAllDay && (
          <div className="event-time">All Day</div>
        )}
        {event.isRecurring && (
          <div className="event-recurring">🔄</div>
        )}
      </div>
    );
  };

  return (
    <div className="app">
      <div className="container">
        <div className="header">
          <h1>Calendar App</h1>
          <p>Manage your events with chatbot support</p>
        </div>

        <button
          className="add-event-btn"
          onClick={() => {
            setEditingEvent({
              title: '',
              description: '',
              location: '',
              start_time: new Date().toISOString(),
              end_time: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
              all_day: false,
              rrule: ''
            });
            setIsModalOpen(true);
          }}
        >
          + Add Event
        </button>

        <div className="calendar-container">
          <Calendar
            localizer={localizer}
            events={events}
            startAccessor="start"
            endAccessor="end"
            style={{ height: 600 }}
            onSelectSlot={handleSelect}
            onSelectEvent={handleEventSelect}
            eventPropGetter={eventStyleGetter}
            components={{
              event: EventComponent
            }}
            selectable
            popup
            defaultView="month"
            views={['month', 'week', 'day']}
          />
        </div>
      </div>

      {isModalOpen && (
        <EventModal
          event={editingEvent}
          onSave={handleSaveEvent}
          onClose={() => {
            setIsModalOpen(false);
            setEditingEvent(null);
            setSelectedEvent(null);
            setIsSingleOccurrence(false);
          }}
          onDelete={handleDeleteEvent}
          selectedEvent={selectedEvent}
          isSingleOccurrence={isSingleOccurrence}
        />
      )}

      {isDeleteModalOpen && (
        <DeleteModal
          event={deleteEvent}
          onConfirm={handleConfirmDelete}
          onClose={() => {
            setIsDeleteModalOpen(false);
            setDeleteEvent(null);
          }}
        />
      )}

      {isUpdateModalOpen && (
        <UpdateModal
          event={selectedEvent}
          onConfirm={handleUpdateChoice}
          onClose={() => {
            setIsUpdateModalOpen(false);
            setPendingEventData(null);
          }}
        />
      )}

      {!isChatbotOpen && (
        <button
          className="chatbot-toggle-btn"
          onClick={() => setIsChatbotOpen(true)}
          title="Open AI Assistant"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
          </svg>
        </button>
      )}

      <Chatbot
        isOpen={isChatbotOpen}
        onClose={() => setIsChatbotOpen(false)}
        onRefresh={fetchEvents}
      />
    </div>
  );
}

export default App;
