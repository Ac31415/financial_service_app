import React, { useState } from 'react';
import api from '../utils/api';
import Modal from './Modal';

const TransactionHistory = ({ transactions, onRefresh }) => {
  const [modal, setModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    type: 'info'
  });
  const [pendingCancelId, setPendingCancelId] = useState(null);

  const showInfoModal = (title, message) => {
    setModal({ isOpen: true, title, message, type: 'info' });
  };

  const initiateCancel = (id) => {
    setPendingCancelId(id);
    setModal({
        isOpen: true,
        title: 'Cancel Order',
        message: 'Are you sure you want to cancel this queued order?',
        type: 'confirm'
    });
  };

  const handleConfirmCancel = async () => {
    if (!pendingCancelId) return;
    
    try {
        await api.post(`/api/transactions/${pendingCancelId}/cancel`);
        showInfoModal('Success', 'Order cancelled successfully');
        if (onRefresh) onRefresh();
    } catch (err) {
        showInfoModal('Error', err.response?.data?.msg || 'Failed to cancel order');
    }
    setPendingCancelId(null);
  };

  return (
    <div className="dashboard-card">
      <h3>Transaction History</h3>
      {transactions.length === 0 ? (
        <p>No transactions yet.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '1rem' }}>
            <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                <th style={{ padding: '0.5rem' }}>Type</th>
                <th style={{ padding: '0.5rem' }}>Symbol</th>
                <th style={{ padding: '0.5rem' }}>Qty</th>
                <th style={{ padding: '0.5rem' }}>Price</th>
                <th style={{ padding: '0.5rem' }}>Status</th>
                <th style={{ padding: '0.5rem' }}>Date</th>
                <th style={{ padding: '0.5rem' }}>Action</th>
                </tr>
            </thead>
            <tbody>
                {transactions.map((t) => (
                <tr key={t._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '0.5rem', color: (t.type === 'BUY' || t.type === 'DEPOSIT') ? '#10b981' : '#ef4444', fontWeight: 'bold' }}>{t.type}</td>
                    <td style={{ padding: '0.5rem' }}>{t.symbol}</td>
                    <td style={{ padding: '0.5rem' }}>{t.quantity}</td>
                    <td style={{ padding: '0.5rem' }}>${t.price.toFixed(2)}</td>
                    <td style={{ padding: '0.5rem', fontSize: '0.85rem' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                            <span style={{ 
                                padding: '2px 6px', 
                                borderRadius: '4px', 
                                backgroundColor: t.status === 'QUEUED' ? '#fef3c7' : (t.status === 'FAILED' || t.status === 'CANCELLED' ? '#fee2e2' : '#dcfce7'),
                                color: t.status === 'QUEUED' ? '#d97706' : (t.status === 'FAILED' || t.status === 'CANCELLED' ? '#b91c1c' : '#166534')
                            }}>
                                {t.status || 'EXECUTED'}
                            </span>
                            {t.status === 'CANCELLED' && t.cancelledAt && (
                                <span style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '2px' }}>
                                    {new Date(t.cancelledAt).toLocaleString()}
                                </span>
                            )}
                        </div>
                    </td>
                    <td style={{ padding: '0.5rem', fontSize: '0.85rem', color: '#64748b' }}>{new Date(t.date).toLocaleString()}</td>
                    <td style={{ padding: '0.5rem' }}>
                        {t.status === 'QUEUED' && (
                            <button 
                                onClick={() => initiateCancel(t._id)}
                                style={{
                                    padding: '2px 8px',
                                    fontSize: '0.8rem',
                                    color: '#ef4444',
                                    border: '1px solid #ef4444',
                                    borderRadius: '4px',
                                    background: 'transparent',
                                    cursor: 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                        )}
                    </td>
                </tr>
                ))}
            </tbody>
            </table>
        </div>
      )}
      
      <Modal
        isOpen={modal.isOpen}
        title={modal.title}
        message={modal.message}
        type={modal.type}
        onClose={() => setModal({ ...modal, isOpen: false })}
        onConfirm={handleConfirmCancel}
      />
    </div>
  );
};

export default TransactionHistory;
