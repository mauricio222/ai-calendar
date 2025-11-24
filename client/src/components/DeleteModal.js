import React, { useState } from 'react';
import moment from 'moment';

const DeleteModal = ({ event, onConfirm, onClose }) => {
  const [selectedOption, setSelectedOption] = useState(null);
  const [instanceStartTime, setInstanceStartTime] = useState('');

  const isRecurring = event?.isRecurring || event?.rrule;

  const handleConfirm = () => {
    if (!selectedOption) return;
    
    let deleteType = 'all';
    let startTime = null;
    
    switch (selectedOption) {
      case 'single':
        deleteType = 'single';
        // Ensure we have the correct format for the start time
        if (event?.start_time) {
          // Handle both string and Date object
          startTime = typeof event.start_time === 'string' ? event.start_time : event.start_time.toISOString();
        } else if (event?.start) {
          startTime = event.start.toISOString();
        }
        break;
      case 'future':
        deleteType = 'future';
        // Ensure we have the correct format for the start time
        if (event?.start_time) {
          // Handle both string and Date object
          startTime = typeof event.start_time === 'string' ? event.start_time : event.start_time.toISOString();
        } else if (event?.start) {
          startTime = event.start.toISOString();
        }
        break;
      case 'all':
        deleteType = 'all';
        break;
      default:
        return;
    }
    
    onConfirm(deleteType, startTime);
  };

  const formatEventTime = (time) => {
    return moment(time).format('MMMM D, YYYY [at] h:mm A');
  };

  if (!isRecurring) {
    return (
      <div className="modal">
        <div className="modal-content">
          <div className="modal-header">
            <h2>Delete Event</h2>
            <button className="close-btn" onClick={onClose}>&times;</button>
          </div>
          
          <div className="delete-modal">
            <h3>Are you sure you want to delete this event?</h3>
            <p><strong>{event?.title}</strong></p>
            <p>{formatEventTime(event?.start_time)}</p>
            
            <div className="btn-group">
              <button className="btn btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button className="btn btn-danger" onClick={() => onConfirm('all')}>
                Delete Event
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal">
      <div className="modal-content">
        <div className="modal-header">
          <h2>Delete Recurring Event</h2>
          <button className="close-btn" onClick={onClose}>&times;</button>
        </div>
        
        <div className="delete-modal">
          <h3>How would you like to delete "{event?.title}"?</h3>
          
          <div className="delete-options">
            <div 
              className={`delete-option ${selectedOption === 'single' ? 'selected' : ''}`}
              onClick={() => setSelectedOption('single')}
            >
              <h4>This event only</h4>
              <p>Delete only this occurrence of the recurring event</p>
            </div>
            
            <div 
              className={`delete-option ${selectedOption === 'future' ? 'selected' : ''}`}
              onClick={() => setSelectedOption('future')}
            >
              <h4>This and following events</h4>
              <p>Delete this occurrence and all future occurrences</p>
            </div>
            
            <div 
              className={`delete-option ${selectedOption === 'all' ? 'selected' : ''}`}
              onClick={() => setSelectedOption('all')}
            >
              <h4>All events in the series</h4>
              <p>Delete the entire recurring event series</p>
            </div>
          </div>
          

          

          
          <div className="btn-group">
            <button className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button 
              className="btn btn-danger" 
              onClick={handleConfirm}
              disabled={!selectedOption}
            >
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeleteModal;
