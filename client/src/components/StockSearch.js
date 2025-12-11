import React, { useState, useContext } from 'react';
import api from '../utils/api';
import AuthContext from '../context/AuthContext';
import StockChart from './StockChart';
import Modal from './Modal';

const StockSearch = ({ onTradeComplete, onWatchlistChange }) => {
  const [symbol, setSymbol] = useState('');
  const [stockData, setStockData] = useState(null);
  const [inputValue, setInputValue] = useState('');
  const [tradeMode, setTradeMode] = useState('shares'); // 'shares' or 'dollars'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isWatchlisted, setIsWatchlisted] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  
  // Modal State
  const [modal, setModal] = useState({ isOpen: false, title: '', message: '', type: 'info' });
  const [pendingTrade, setPendingTrade] = useState(null);
  
  const { loadUser } = useContext(AuthContext);

  const closeModal = () => {
      setModal({ ...modal, isOpen: false });
      setPendingTrade(null);
  };

  const showInfoModal = (title, message) => {
      setModal({ isOpen: true, title, message, type: 'info' });
  };

  const showConfirmModal = (title, message, tradeDetails) => {
      setPendingTrade(tradeDetails);
      setModal({ isOpen: true, title, message, type: 'confirm_queue' });
  };

  const handleModalConfirm = async () => {
      if (modal.type === 'confirm_queue' && pendingTrade) {
          try {
              const { type, body } = pendingTrade;
              body.queue = true;
              const res = await api.post(`/api/transactions/${type}`, body);
              closeModal();
              showInfoModal('Success', res.data.msg);
              loadUser();
              if (onTradeComplete) onTradeComplete();
          } catch (queueErr) {
              closeModal();
              showInfoModal('Error', queueErr.response?.data?.msg || 'Queue failed');
          }
      } else {
          closeModal();
      }
  };

  const handleInputChange = async (e) => {
      const value = e.target.value;
      setSymbol(value);
      
      if (value.length > 0) {
          try {
              const res = await api.get(`/api/stocks/search/${value}`);
              setSuggestions(res.data);
              setShowSuggestions(true);
          } catch (err) {
              console.error("Search suggestions error", err);
          }
      } else {
          setSuggestions([]);
          setShowSuggestions(false);
      }
  };

  const selectSuggestion = (s) => {
      setSymbol(s.symbol);
      setSuggestions([]);
      setShowSuggestions(false);
      performSearch(s.symbol);
  };

  const performSearch = async (symbolToSearch) => {
    setLoading(true);
    setError('');
    // setStockData(null); // Keep previous data while loading to prevent layout shift/scrolling
    setShowSuggestions(false);
    try {
      const res = await api.get(`/api/stocks/${symbolToSearch}`);
      setStockData(res.data);

      // Check watchlist
      try {
          const resWatchlist = await api.get('/api/watchlist');
          const inWatchlist = resWatchlist.data.some(w => w.symbol === res.data.symbol);
          setIsWatchlisted(inWatchlist);
      } catch (e) { console.error(e); }

    } catch (err) {
      console.error("Stock search error:", err);
      const msg = err.response?.data?.msg || err.message || 'Stock not found or API error';
      setError(msg);
      setStockData(null); // Clear data on error
    }
    setLoading(false);
  };

  const onSearch = async (e) => {
    if (e) e.preventDefault();
    performSearch(symbol);
  };

  const toggleWatchlist = async () => {
      if (!stockData) return;
      try {
          if (isWatchlisted) {
              await api.delete(`/api/watchlist/${stockData.symbol}`);
              setIsWatchlisted(false);
          } else {
              await api.post('/api/watchlist', { symbol: stockData.symbol });
              setIsWatchlisted(true);
          }
          if (onWatchlistChange) onWatchlistChange();
      } catch (err) {
          console.error("Watchlist toggle failed", err);
      }
  };

  const onTrade = async (type) => {
    if (!stockData) return;
    
    const val = parseFloat(inputValue);
    if (isNaN(val) || val <= 0) {
        showInfoModal('Invalid Input', 'Please enter a valid amount');
        return;
    }

    let finalQuantity = 0;
    if (tradeMode === 'shares') {
        finalQuantity = val;
    } else {
        finalQuantity = val / stockData.c;
    }

    try {
      const body = {
        symbol: stockData.symbol,
        quantity: finalQuantity,
        price: stockData.c,
        queue: false
      };
      
      try {
        await api.post(`/api/transactions/${type}`, body);
        showInfoModal('Success', `${type === 'buy' ? 'Bought' : 'Sold'} ${finalQuantity.toFixed(4)} shares of ${stockData.symbol}`);
        loadUser(); // Refresh balance
        if (onTradeComplete) onTradeComplete();
      } catch (err) {
        if (err.response && err.response.status === 400 && err.response.data.msg.includes('Market is closed')) {
            showConfirmModal(
                'Market Closed', 
                "Market is closed. Do you want to queue this order for the next market open?", 
                { type, body }
            );
        } else {
            showInfoModal('Trade Failed', err.response?.data?.msg || 'Trade failed');
        }
      }
    } catch (err) {
      showInfoModal('Error', 'Calculation error');
    }
  };

  return (
    <div className="dashboard-card">
      <h3>Trade Stocks</h3>
      <form onSubmit={onSearch} className="form-group" style={{ display: 'flex', gap: '10px', position: 'relative' }}>
        <div style={{ position: 'relative', flex: 1 }}>
            <input
            type="text"
            placeholder="Enter Symbol (e.g. AAPL)"
            value={symbol}
            onChange={handleInputChange}
            onFocus={() => symbol && setShowSuggestions(true)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
            required
            style={{ width: '100%' }}
            />
            {showSuggestions && suggestions.length > 0 && (
                <ul style={{
                    position: 'absolute',
                    top: '100%',
                    left: 0,
                    right: 0,
                    backgroundColor: 'white',
                    border: '1px solid #ccc',
                    borderRadius: '4px',
                    maxHeight: '200px',
                    overflowY: 'auto',
                    zIndex: 1000,
                    listStyle: 'none',
                    padding: 0,
                    margin: 0,
                    boxShadow: '0 4px 6px rgba(0,0,0,0.1)'
                }}>
                    {suggestions.map((s) => (
                        <li 
                            key={s.symbol}
                            onMouseDown={(e) => e.preventDefault()} // Prevent input blur
                            onClick={() => selectSuggestion(s)}
                            style={{
                                padding: '8px 12px',
                                cursor: 'pointer',
                                borderBottom: '1px solid #eee',
                                display: 'flex',
                                justifyContent: 'space-between'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f5f5f5'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'white'}
                        >
                            <span style={{ fontWeight: 'bold' }}>{s.symbol}</span>
                            <span style={{ color: '#666', fontSize: '0.9em', maxWidth: '150px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.name}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
        <button type="submit" className="btn btn-primary">Search</button>
      </form>

      {loading && <p>Loading...</p>}
      {error && <p className="alert alert-danger">{error}</p>}

      {stockData && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div>
                    <h4 style={{ fontSize: '1.5rem', margin: 0 }}>{stockData.symbol}</h4>
                    <p style={{ fontSize: '0.9rem', color: '#64748b' }}>Current Price</p>
                </div>
                <button 
                    onClick={toggleWatchlist}
                    style={{
                        background: 'none',
                        border: `1px solid ${isWatchlisted ? '#FF5000' : '#ccc'}`,
                        color: isWatchlisted ? '#FF5000' : '#ccc',
                        padding: '0.2rem 0.6rem',
                        borderRadius: '15px',
                        cursor: 'pointer',
                        fontSize: '0.8rem',
                        fontWeight: 'bold'
                    }}
                >
                    {isWatchlisted ? '★' : '☆'}
                </button>
            </div>
            <div style={{ fontSize: '2rem', fontWeight: 'bold' }}>${stockData.c.toFixed(2)}</div>
          </div>

          <div style={{ marginBottom: '1.5rem' }}>
            <StockChart symbol={stockData.symbol} />
          </div>
          
          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <label>Buy in</label>
                <select 
                    value={tradeMode} 
                    onChange={(e) => {
                        setTradeMode(e.target.value);
                        setInputValue('');
                    }}
                    style={{ padding: '2px 5px' }}
                >
                    <option value="shares">Shares</option>
                    <option value="dollars">Dollars</option>
                </select>
            </div>
            <input
              type="number"
              min="0"
              step="any"
              placeholder={tradeMode === 'shares' ? "Number of shares" : "Amount in $"}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
            />
            {inputValue && !isNaN(parseFloat(inputValue)) && (
                <div style={{ fontSize: '0.85rem', color: '#666', marginTop: '5px', textAlign: 'right' }}>
                    {tradeMode === 'shares' 
                        ? `Estimated Cost: $${(parseFloat(inputValue) * stockData.c).toFixed(2)}`
                        : `Estimated Shares: ${(parseFloat(inputValue) / stockData.c).toFixed(4)}`
                    }
                </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button onClick={() => onTrade('buy')} className="btn btn-primary" style={{ flex: 1, backgroundColor: '#10b981' }}>Buy</button>
            <button onClick={() => onTrade('sell')} className="btn btn-primary" style={{ flex: 1, backgroundColor: '#ef4444' }}>Sell</button>
          </div>
        </div>
      )}
      
      <Modal
        isOpen={modal.isOpen}
        title={modal.title}
        message={modal.message}
        type={modal.type}
        onClose={() => setModal({ ...modal, isOpen: false })}
        onConfirm={handleModalConfirm}
      />
    </div>
  );
};

export default StockSearch;
