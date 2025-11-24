import React, { useState, useEffect } from 'react';
import moment from 'moment';

const EventModal = ({ event, onSave, onClose, onDelete, selectedEvent, isSingleOccurrence = false }) => {
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    location: '',
    start_time: '',
    end_time: '',
    all_day: false,
    rrule: ''
  });
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceType, setRecurrenceType] = useState('daily');
  const [recurrenceInterval, setRecurrenceInterval] = useState(1);
  const [recurrenceEnd, setRecurrenceEnd] = useState('never');
  const [recurrenceCount, setRecurrenceCount] = useState(10);
  const [recurrenceUntil, setRecurrenceUntil] = useState('');
  const [selectedWeekdays, setSelectedWeekdays] = useState([]);
  const [monthlyType, setMonthlyType] = useState('same_day');
  const [monthlyDay, setMonthlyDay] = useState(1);
  const [monthlyWeekday, setMonthlyWeekday] = useState('MO');
  const [monthlyWeek, setMonthlyWeek] = useState(1);

  useEffect(() => {
    if (event) {
      console.log('EventModal received event:', event);
      const isAllDay = event.all_day || false;
      
      // Helper function to safely format time
      const formatTime = (timeValue, isAllDay) => {
        if (!timeValue) return '';
        
        try {
          // Handle different time formats
          let momentObj;
          if (typeof timeValue === 'string') {
            momentObj = moment(timeValue);
          } else if (timeValue instanceof Date) {
            momentObj = moment(timeValue);
          } else {
            console.error('Invalid time value:', timeValue);
            return '';
          }
          
          if (!momentObj.isValid()) {
            console.error('Invalid moment object for time:', timeValue);
            return '';
          }
          
          return isAllDay ? momentObj.format('YYYY-MM-DD') : momentObj.format('YYYY-MM-DDTHH:mm');
        } catch (error) {
          console.error('Error formatting time:', error, timeValue);
          return '';
        }
      };
      
      const formattedStartTime = formatTime(event.start_time, isAllDay);
      const formattedEndTime = formatTime(event.end_time, isAllDay);
      
      console.log('Original start_time:', event.start_time);
      console.log('Original end_time:', event.end_time);
      console.log('Formatted start_time:', formattedStartTime);
      console.log('Formatted end_time:', formattedEndTime);
      
      setFormData({
        title: event.title || '',
        description: event.description || '',
        location: event.location || '',
        start_time: formattedStartTime,
        end_time: formattedEndTime,
        all_day: isAllDay,
        rrule: event.rrule || ''
      });
      
      // For single occurrence edits, don't allow recurrence changes
      const shouldDisableRecurrence = isSingleOccurrence || event.is_exception;
      setIsRecurring(!!event.rrule && !shouldDisableRecurrence);
      if (event.rrule && !shouldDisableRecurrence) {
        parseRRule(event.rrule);
      }
    }
  }, [event, isSingleOccurrence]);

  const parseRRule = (rrule) => {
    const parts = rrule.split(';');
    const freq = parts.find(p => p.startsWith('FREQ='))?.split('=')[1];
    const interval = parts.find(p => p.startsWith('INTERVAL='))?.split('=')[1] || '1';
    const count = parts.find(p => p.startsWith('COUNT='))?.split('=')[1];
    const until = parts.find(p => p.startsWith('UNTIL='))?.split('=')[1];
    const byday = parts.find(p => p.startsWith('BYDAY='))?.split('=')[1];
    const bymonthday = parts.find(p => p.startsWith('BYMONTHDAY='))?.split('=')[1];
    
    setRecurrenceType(freq?.toLowerCase() || 'daily');
    setRecurrenceInterval(parseInt(interval) || 1);
    
    // Parse weekly recurrence
    if (freq?.toLowerCase() === 'weekly' && byday) {
      setSelectedWeekdays(byday.split(','));
    } else {
      setSelectedWeekdays([]);
    }
    
    // Parse monthly recurrence
    if (freq?.toLowerCase() === 'monthly') {
      if (bymonthday) {
        setMonthlyType('specific_day');
        setMonthlyDay(parseInt(bymonthday));
      } else if (byday) {
        setMonthlyType('specific_weekday');
        // Parse BYDAY format like "1MO" (1st Monday) or "-1SU" (last Sunday)
        const match = byday.match(/^(-?\d+)(MO|TU|WE|TH|FR|SA|SU)$/);
        if (match) {
          setMonthlyWeek(parseInt(match[1]));
          setMonthlyWeekday(match[2]);
        }
      } else {
        setMonthlyType('same_day');
      }
    }
    
    if (count) {
      setRecurrenceEnd('count');
      setRecurrenceCount(parseInt(count) || 10);
    } else if (until) {
      setRecurrenceEnd('until');
      setRecurrenceUntil(moment(until).format('YYYY-MM-DD'));
    } else {
      setRecurrenceEnd('never');
    }
  };

  const generateRRule = () => {
    if (!isRecurring) return '';
    
    let rrule = `FREQ=${recurrenceType.toUpperCase()}`;
    
    if (recurrenceInterval > 1) {
      rrule += `;INTERVAL=${recurrenceInterval}`;
    }
    
    if (recurrenceType === 'weekly' && selectedWeekdays.length > 0) {
      rrule += `;BYDAY=${selectedWeekdays.join(',')}`;
    }
    
    if (recurrenceType === 'monthly') {
      if (monthlyType === 'specific_day') {
        rrule += `;BYMONTHDAY=${monthlyDay}`;
      } else if (monthlyType === 'specific_weekday') {
        const weekPrefix = monthlyWeek === -1 ? -1 : monthlyWeek;
        rrule += `;BYDAY=${weekPrefix}${monthlyWeekday}`;
      }
      // For 'same_day', no additional rule is needed
    }
    
    if (recurrenceEnd === 'count') {
      rrule += `;COUNT=${recurrenceCount}`;
    } else if (recurrenceEnd === 'until' && recurrenceUntil) {
      rrule += `;UNTIL=${moment(recurrenceUntil).format('YYYYMMDDTHHmmss')}Z`;
    }
    
    return rrule;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    
    const generatedRRule = generateRRule();
    console.log('Generated RRule:', generatedRRule);
    console.log('Form data:', formData);
    
    // Convert time values to proper ISO strings for the backend
    const formatTimeForBackend = (timeValue, isAllDay) => {
      console.log('formatTimeForBackend called with:', timeValue, 'isAllDay:', isAllDay);
      
      if (!timeValue) return null;
      
      try {
        if (isAllDay) {
          // For all-day events, ensure it's a date string
          const result = moment(timeValue).format('YYYY-MM-DD');
          console.log('All-day event, formatted as:', result);
          return result;
        } else {
          // For regular events, treat the input as local time
          const momentObj = moment(timeValue);
          if (momentObj.isValid()) {
            // Format as local time without timezone conversion
            const localTime = momentObj.format('YYYY-MM-DDTHH:mm:ss');
            console.log('Regular event, formatted as local time:', localTime);
            return localTime;
          }
        }
      } catch (error) {
        console.error('Error formatting time for backend:', error, timeValue);
        return timeValue; // Fallback to original value
      }
    };
    
    const formattedStartTime = formatTimeForBackend(formData.start_time, formData.all_day);
    const formattedEndTime = formatTimeForBackend(formData.end_time, formData.all_day);
    
    console.log('Original start_time:', formData.start_time);
    console.log('Original end_time:', formData.end_time);
    console.log('Formatted start_time:', formattedStartTime);
    console.log('Formatted end_time:', formattedEndTime);
    
    const eventData = {
      ...formData,
      start_time: formattedStartTime,
      end_time: formattedEndTime,
      rrule: generatedRRule
    };
    
    console.log('Final event data being sent:', eventData);
    onSave(eventData);
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => {
      const newData = {
        ...prev,
        [name]: type === 'checkbox' ? checked : value
      };
      
      // Auto-update end time when start time changes (only for new events, not when editing)
      if (name === 'start_time' && !newData.all_day && value && !event?.event_id) {
        console.log('Auto-updating end time for new event');
        console.log('Start time value:', value);
        const startTime = new Date(value);
        const endTime = new Date(startTime.getTime() + 60 * 60 * 1000); // 1 hour after start
        newData.end_time = endTime.toISOString().slice(0, 16); // Format for datetime-local input
        console.log('Auto-updated end time:', newData.end_time);
      }
      
      return newData;
    });
  };

  const handleAllDayChange = (e) => {
    const allDay = e.target.checked;
    setFormData(prev => {
      const newData = {
        ...prev,
        all_day: allDay
      };
      
      if (allDay) {
        // Converting to all-day: format as date only
        newData.start_time = moment(prev.start_time).format('YYYY-MM-DD');
        newData.end_time = moment(prev.end_time).format('YYYY-MM-DD');
      } else {
        // Converting from all-day: format as datetime and set end time to 1 hour later
        const startMoment = moment(prev.start_time);
        const endMoment = startMoment.clone().add(1, 'hour');
        
        newData.start_time = startMoment.format('YYYY-MM-DDTHH:mm');
        newData.end_time = endMoment.format('YYYY-MM-DDTHH:mm');
      }
      
      return newData;
    });
  };

  return (
    <div className="modal">
      <div className="modal-content">
        <div className="modal-header">
          <h2>
            {event?.event_id ? 
              (isSingleOccurrence || event?.is_exception ? 'Edit This Event Only' : 'Edit Event') 
              : 'Create Event'
            }
          </h2>
          <button className="close-btn" onClick={onClose}>&times;</button>
        </div>
        
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="title">Title *</label>
            <input
              type="text"
              id="title"
              name="title"
              value={formData.title}
              onChange={handleInputChange}
              required
            />
          </div>
          
          <div className="form-group">
            <label htmlFor="description">Description</label>
            <textarea
              id="description"
              name="description"
              value={formData.description}
              onChange={handleInputChange}
            />
          </div>
          
          <div className="form-group">
            <label htmlFor="location">Location</label>
            <input
              type="text"
              id="location"
              name="location"
              value={formData.location}
              onChange={handleInputChange}
            />
          </div>
          
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="start_time">Start Time *</label>
              <input
                type={formData.all_day ? "date" : "datetime-local"}
                id="start_time"
                name="start_time"
                value={formData.start_time}
                onChange={handleInputChange}
                required
              />
            </div>
            
            <div className="form-group">
              <label htmlFor="end_time">End Time *</label>
              <input
                type={formData.all_day ? "date" : "datetime-local"}
                id="end_time"
                name="end_time"
                value={formData.end_time}
                onChange={handleInputChange}
                required
              />
            </div>
          </div>
          
          <div className="form-group">
            <div className="checkbox-group">
              <input
                type="checkbox"
                id="all_day"
                name="all_day"
                checked={formData.all_day}
                onChange={handleAllDayChange}
              />
              <label htmlFor="all_day">All Day Event</label>
            </div>
          </div>
          

          
          <div className="recurrence-section">
            <div className="recurrence-toggle">
              <input
                type="checkbox"
                id="is_recurring"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                disabled={isSingleOccurrence || event?.is_exception}
              />
              <label htmlFor="is_recurring" className={(isSingleOccurrence || event?.is_exception) ? 'disabled' : ''}>
                Make this a recurring event
                {(isSingleOccurrence || event?.is_exception) && <span className="disabled-note"> (not available for single occurrence)</span>}
              </label>
            </div>
            
            {isRecurring && !isSingleOccurrence && !event?.is_exception && (
              <div className="recurrence-options">
                <div className="form-group">
                  <label htmlFor="recurrence_type">Repeat</label>
                  <select
                    id="recurrence_type"
                    value={recurrenceType}
                    onChange={(e) => setRecurrenceType(e.target.value)}
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>
                
                <div className="form-group">
                  <label htmlFor="recurrence_interval">Every</label>
                  <input
                    type="number"
                    id="recurrence_interval"
                    min="1"
                    max="99"
                    value={recurrenceInterval}
                    onChange={(e) => setRecurrenceInterval(parseInt(e.target.value) || 1)}
                  />
                  <span> {recurrenceType === 'daily' ? 'day(s)' : 
                         recurrenceType === 'weekly' ? 'week(s)' :
                         recurrenceType === 'monthly' ? 'month(s)' : 'year(s)'}</span>
                </div>
                
                {recurrenceType === 'weekly' && (
                  <div className="form-group">
                    <label>On weekdays</label>
                    <div className="weekday-checkboxes">
                      {[
                        { value: 'MO', label: 'Mon' },
                        { value: 'TU', label: 'Tue' },
                        { value: 'WE', label: 'Wed' },
                        { value: 'TH', label: 'Thu' },
                        { value: 'FR', label: 'Fri' },
                        { value: 'SA', label: 'Sat' },
                        { value: 'SU', label: 'Sun' }
                      ].map(day => (
                        <label key={day.value} className="weekday-checkbox">
                          <input
                            type="checkbox"
                            checked={selectedWeekdays.includes(day.value)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedWeekdays(prev => [...prev, day.value]);
                              } else {
                                setSelectedWeekdays(prev => prev.filter(d => d !== day.value));
                              }
                            }}
                          />
                          {day.label}
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                
                {recurrenceType === 'monthly' && (
                  <div className="form-group">
                    <label>Monthly recurrence</label>
                    <div className="monthly-options">
                      <div className="monthly-type-options">
                        <label>
                          <input
                            type="radio"
                            name="monthly_type"
                            value="same_day"
                            checked={monthlyType === 'same_day'}
                            onChange={(e) => setMonthlyType(e.target.value)}
                          />
                          Same day of month
                        </label>
                        <label>
                          <input
                            type="radio"
                            name="monthly_type"
                            value="specific_day"
                            checked={monthlyType === 'specific_day'}
                            onChange={(e) => setMonthlyType(e.target.value)}
                          />
                          Day
                          <select
                            value={monthlyDay}
                            onChange={(e) => setMonthlyDay(parseInt(e.target.value))}
                            style={{ width: '60px', margin: '0 5px' }}
                          >
                            {Array.from({length: 31}, (_, i) => i + 1).map(day => (
                              <option key={day} value={day}>{day}</option>
                            ))}
                          </select>
                          of month
                        </label>
                        <label>
                          <input
                            type="radio"
                            name="monthly_type"
                            value="specific_weekday"
                            checked={monthlyType === 'specific_weekday'}
                            onChange={(e) => setMonthlyType(e.target.value)}
                          />
                          <select
                            value={monthlyWeek}
                            onChange={(e) => setMonthlyWeek(parseInt(e.target.value))}
                            style={{ width: '80px', margin: '0 5px' }}
                          >
                            <option value={1}>1st</option>
                            <option value={2}>2nd</option>
                            <option value={3}>3rd</option>
                            <option value={4}>4th</option>
                            <option value={-1}>Last</option>
                          </select>
                          <select
                            value={monthlyWeekday}
                            onChange={(e) => setMonthlyWeekday(e.target.value)}
                            style={{ width: '80px', margin: '0 5px' }}
                          >
                            <option value="MO">Monday</option>
                            <option value="TU">Tuesday</option>
                            <option value="WE">Wednesday</option>
                            <option value="TH">Thursday</option>
                            <option value="FR">Friday</option>
                            <option value="SA">Saturday</option>
                            <option value="SU">Sunday</option>
                          </select>
                        </label>
                      </div>
                    </div>
                  </div>
                )}
                
                <div className="form-group">
                  <label>End</label>
                  <div>
                    <label>
                      <input
                        type="radio"
                        name="recurrence_end"
                        value="never"
                        checked={recurrenceEnd === 'never'}
                        onChange={(e) => setRecurrenceEnd(e.target.value)}
                      />
                      Never
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="recurrence_end"
                        value="count"
                        checked={recurrenceEnd === 'count'}
                        onChange={(e) => setRecurrenceEnd(e.target.value)}
                      />
                      After
                      <input
                        type="number"
                        min="1"
                        max="999"
                        value={recurrenceCount}
                        onChange={(e) => setRecurrenceCount(parseInt(e.target.value) || 1)}
                        style={{ width: '60px', margin: '0 5px' }}
                      />
                      occurrences
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="recurrence_end"
                        value="until"
                        checked={recurrenceEnd === 'until'}
                        onChange={(e) => setRecurrenceEnd(e.target.value)}
                      />
                      On
                      <input
                        type="date"
                        value={recurrenceUntil}
                        onChange={(e) => setRecurrenceUntil(e.target.value)}
                        style={{ margin: '0 5px' }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>
          
          <div className="btn-group">
            {selectedEvent && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => onDelete(selectedEvent)}
              >
                Delete
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {event?.event_id ? 
                (isSingleOccurrence || event?.is_exception ? 'Update This Event Only' : 'Update Event') 
                : 'Create Event'
              }
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EventModal;
