import React from 'react';

const Modal = ({ isOpen, title, message, children, type = 'info', onClose, onConfirm }) => {
  if (!isOpen) return null;

  const isConfirm = type === 'confirm';

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 1000
    }}>
      <div style={{
        backgroundColor: 'var(--white)',
        padding: '2rem',
        borderRadius: 'var(--radius)',
        boxShadow: 'var(--shadow-lg)',
        maxWidth: '400px',
        width: '90%'
      }}>
        <h3 style={{ marginBottom: '1rem', color: 'var(--primary-color)' }}>{title}</h3>
        {children ? children : <p style={{ marginBottom: '1.5rem', color: 'var(--gray-color)' }}>{message}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: children ? '1.5rem' : 0 }}>
          {isConfirm && (
            <button 
              onClick={onClose}
              style={{
                padding: '0.5rem 1rem',
                border: '1px solid var(--gray-color)',
                borderRadius: 'var(--radius)',
                background: 'transparent',
                cursor: 'pointer',
                color: 'var(--gray-color)'
              }}
            >
              Cancel
            </button>
          )}
          <button 
            onClick={() => {
                if (onConfirm) onConfirm();
                onClose();
            }}
            style={{
              padding: '0.5rem 1rem',
              border: 'none',
              borderRadius: 'var(--radius)',
              background: 'var(--primary-color)',
              color: 'white',
              cursor: 'pointer'
            }}
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

export default Modal;
