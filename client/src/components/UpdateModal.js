import React, { useState } from 'react';

const UpdateModal = ({ event, onConfirm, onClose }) => {
  const [selectedOption, setSelectedOption] = useState(null);

  const isRecurring = event?.isRecurring || event?.rrule;

  const handleConfirm = () => {
    if (!selectedOption) return;
    onConfirm(selectedOption);
  };

  if (!isRecurring) {
    // For non-recurring events, proceed directly with update
    onConfirm('single');
    return null;
  }

  return (
    <div className="modal">
      <div className="modal-content">
        <div className="modal-header">
          <h2>Update Recurring Event</h2>
          <button className="close-btn" onClick={onClose}>&times;</button>
        </div>
        
        <div className="update-modal">
          <h3>How would you like to update "{event?.title}"?</h3>
          
          <div className="update-options">
            <div 
              className={`update-option ${selectedOption === 'single' ? 'selected' : ''}`}
              onClick={() => setSelectedOption('single')}
            >
              <h4>This event only</h4>
              <p>Update only this occurrence of the recurring event</p>
            </div>
            
            <div 
              className={`update-option ${selectedOption === 'all' ? 'selected' : ''}`}
              onClick={() => setSelectedOption('all')}
            >
              <h4>All events in the series</h4>
              <p>Update the entire recurring event series</p>
            </div>
          </div>
          
          <div className="btn-group">
            <button className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button 
              className="btn btn-primary" 
              onClick={handleConfirm}
              disabled={!selectedOption}
            >
              Continue
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UpdateModal;
