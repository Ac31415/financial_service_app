import React, { useState, useEffect, useContext } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../utils/api';
import StockChart from '../components/StockChart';
import TransactionHistory from '../components/TransactionHistory';
import AuthContext from '../context/AuthContext';
import Modal from '../components/Modal';

const formatNumber = (num) => {
    if (!num) return '-';
    if (num >= 1.0e+12) return (num / 1.0e+12).toFixed(2) + "T";
    if (num >= 1.0e+9) return (num / 1.0e+9).toFixed(2) + "B";
    if (num >= 1.0e+6) return (num / 1.0e+6).toFixed(2) + "M";
    return num.toLocaleString();
};

const StockDetail = () => {
  const { symbol } = useParams();
  const navigate = useNavigate();
  const { loadUser } = useContext(AuthContext);
  
  const [stockData, setStockData] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [tradeMode, setTradeMode] = useState('shares'); // 'shares' or 'dollars'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isWatchlisted, setIsWatchlisted] = useState(false);

  // Modal state
  const [modal, setModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    type: 'info' // 'info' or 'confirm'
  });
  const [pendingTrade, setPendingTrade] = useState(null);

  const showInfoModal = (title, message) => {
    setModal({ isOpen: true, title, message, type: 'info' });
  };

  const showConfirmModal = (title, message, tradeDetails) => {
    setPendingTrade(tradeDetails);
    setModal({ isOpen: true, title, message, type: 'confirm' });
  };

  const handleModalConfirm = async () => {
    if (!pendingTrade) return;
    
    try {
        const { type, body } = pendingTrade;
        body.queue = true;
        const res = await api.post(`/api/transactions/${type}`, body);
        showInfoModal('Success', res.data.msg);
        loadUser();
        navigate('/');
    } catch (err) {
        showInfoModal('Error', err.response?.data?.msg || 'Queue failed');
    }
    setPendingTrade(null);
  };

  const fetchStockData = async () => {
    try {
      const res = await api.get(`/api/stocks/${symbol}`);
      setStockData(res.data);
      
      const resTx = await api.get(`/api/transactions?symbol=${symbol}`);
      setTransactions(resTx.data);

      // Check watchlist status
      const resWatchlist = await api.get('/api/watchlist');
      const inWatchlist = resWatchlist.data.some(w => w.symbol === symbol.toUpperCase());
      setIsWatchlisted(inWatchlist);
      
      setLoading(false);
    } catch (err) {
      setError('Stock not found');
      setLoading(false);
    }
  };

  const toggleWatchlist = async () => {
      try {
          if (isWatchlisted) {
              await api.delete(`/api/watchlist/${symbol}`);
              setIsWatchlisted(false);
          } else {
              await api.post('/api/watchlist', { symbol });
              setIsWatchlisted(true);
          }
      } catch (err) {
          console.error("Watchlist toggle failed", err);
      }
  };

  useEffect(() => {
    fetchStockData();
  }, [symbol]);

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
        symbol: symbol.toUpperCase(),
        quantity: finalQuantity,
        price: stockData.c,
        queue: false
      };
      
      try {
        await api.post(`/api/transactions/${type}`, body);
        showInfoModal('Success', `${type === 'buy' ? 'Bought' : 'Sold'} ${finalQuantity.toFixed(4)} shares of ${symbol.toUpperCase()}`);
        loadUser(); // Refresh balance
        setTimeout(() => navigate('/'), 1500); // Go back to dashboard after delay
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

  if (loading) return <div className="container">Loading...</div>;
  if (error) return <div className="container">{error}</div>;

  return (
    <div className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button onClick={() => navigate('/')} className="btn btn-light my-1">Back to Dashboard</button>
        <button 
            onClick={toggleWatchlist}
            style={{
                background: 'none',
                border: `1px solid ${isWatchlisted ? '#FF5000' : '#ccc'}`,
                color: isWatchlisted ? '#FF5000' : '#ccc',
                padding: '0.5rem 1rem',
                borderRadius: '20px',
                cursor: 'pointer',
                fontWeight: 'bold'
            }}
        >
            {isWatchlisted ? '★ Following' : '☆ Follow'}
        </button>
      </div>
      
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '2rem' }}>
        <div>
            <h1>{symbol.toUpperCase()}</h1>
            <h2 className="large">${stockData.c.toFixed(2)}</h2>
            <p style={{ color: stockData.d >= 0 ? '#00C805' : '#FF5000' }}>
                {stockData.d >= 0 ? '+' : ''}{stockData.d.toFixed(2)} ({stockData.dp.toFixed(2)}%) Today
            </p>
            <StockChart symbol={symbol} />
        </div>

        <div className="dashboard-card">
            <h3>Trade {symbol.toUpperCase()}</h3>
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
            </div>
            <div className="form-group">
                <p>Market Price: ${stockData.c.toFixed(2)}</p>
                {inputValue && !isNaN(parseFloat(inputValue)) && (
                    <p>
                        {tradeMode === 'shares' 
                            ? `Estimated Cost: $${(parseFloat(inputValue) * stockData.c).toFixed(2)}`
                            : `Estimated Shares: ${(parseFloat(inputValue) / stockData.c).toFixed(4)}`
                        }
                    </p>
                )}
            </div>
            <button onClick={() => onTrade('buy')} className="btn btn-primary btn-block">Buy</button>
            <button onClick={() => onTrade('sell')} className="btn btn-danger btn-block my-1">Sell</button>
        </div>
      </div>

      <div style={{ marginTop: '3rem', display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '3rem' }}>
          <div>
              <h3>About</h3>
              <p style={{ lineHeight: '1.6', color: '#333', fontSize: '0.95rem' }}>
                  {stockData.description || 'No description available.'}
              </p>
              
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginTop: '1.5rem' }}>
                  <div>
                      <small style={{ color: '#666', fontWeight: 'bold' }}>Sector</small>
                      <p>{stockData.sector || '-'}</p>
                  </div>
                  <div>
                      <small style={{ color: '#666', fontWeight: 'bold' }}>Industry</small>
                      <p>{stockData.industry || '-'}</p>
                  </div>
                  <div>
                      <small style={{ color: '#666', fontWeight: 'bold' }}>Employees</small>
                      <p>{stockData.employees ? stockData.employees.toLocaleString() : '-'}</p>
                  </div>
              </div>
          </div>

          <div>
              <h3>Key Statistics</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', borderTop: '1px solid #eee', paddingTop: '1rem' }}>
                  <div>
                      <small style={{ color: '#666' }}>Market Cap</small>
                      <p><strong>{formatNumber(stockData.marketCap)}</strong></p>
                  </div>
                  <div>
                      <small style={{ color: '#666' }}>Price-Earnings Ratio</small>
                      <p><strong>{stockData.peRatio ? stockData.peRatio.toFixed(2) : '-'}</strong></p>
                  </div>
                  <div>
                      <small style={{ color: '#666' }}>Dividend Yield</small>
                      <p><strong>{stockData.dividendYield ? (stockData.dividendYield * 100).toFixed(2) + '%' : '-'}</strong></p>
                  </div>
                  <div>
                      <small style={{ color: '#666' }}>Revenue</small>
                      <p><strong>{formatNumber(stockData.totalRevenue)}</strong></p>
                  </div>
                  <div>
                      <small style={{ color: '#666' }}>Average Volume</small>
                      <p><strong>{formatNumber(stockData.averageVolume)}</strong></p>
                  </div>
                  <div>
                      <small style={{ color: '#666' }}>High Today</small>
                      <p><strong>${stockData.h ? stockData.h.toFixed(2) : '-'}</strong></p>
                  </div>
                  <div>
                      <small style={{ color: '#666' }}>Low Today</small>
                      <p><strong>${stockData.l ? stockData.l.toFixed(2) : '-'}</strong></p>
                  </div>
                  <div>
                      <small style={{ color: '#666' }}>52 Week High</small>
                      <p><strong>${stockData.fiftyTwoWeekHigh ? stockData.fiftyTwoWeekHigh.toFixed(2) : '-'}</strong></p>
                  </div>
                  <div>
                      <small style={{ color: '#666' }}>52 Week Low</small>
                      <p><strong>${stockData.fiftyTwoWeekLow ? stockData.fiftyTwoWeekLow.toFixed(2) : '-'}</strong></p>
                  </div>
              </div>
          </div>
      </div>

      <div style={{ marginTop: '2rem' }}>
        <TransactionHistory transactions={transactions} onRefresh={fetchStockData} />
      </div>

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

export default StockDetail;
