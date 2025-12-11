import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../utils/api';
import AuthContext from '../context/AuthContext';
import StockSearch from '../components/StockSearch';
import PortfolioChart from '../components/PortfolioChart';
import PortfolioHistoryChart from '../components/PortfolioHistoryChart';
import TransactionHistory from '../components/TransactionHistory';
import Modal from '../components/Modal';

const Dashboard = () => {
  const authContext = useContext(AuthContext);
  const { user, loadUser } = authContext;
  const navigate = useNavigate();
  
  const [portfolio, setPortfolio] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [watchlist, setWatchlist] = useState([]);
  const [showFundModal, setShowFundModal] = useState(false);
  const [fundMode, setFundMode] = useState('deposit'); // 'deposit' or 'withdraw'
  const [fundAmount, setFundAmount] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'value', direction: 'desc' });
  const [watchlistSortConfig, setWatchlistSortConfig] = useState({ key: 'symbol', direction: 'asc' });

  const fetchData = async () => {
    try {
      const resPortfolio = await api.get('/api/portfolio');
      setPortfolio(resPortfolio.data);
      
      const resTransactions = await api.get('/api/transactions');
      setTransactions(resTransactions.data);

      const resWatchlist = await api.get('/api/watchlist');
      setWatchlist(resWatchlist.data);
      
      loadUser();
    } catch (err) {
      console.error("Error fetching data", err);
    }
  };

  useEffect(() => {
    if (user && user.isAdmin) {
        navigate('/dev-portal');
    } else {
        fetchData();
    }
  }, [user, navigate]);

  const handleFundAction = async () => {
    if (!fundAmount || parseFloat(fundAmount) <= 0) return;
    try {
        const endpoint = fundMode === 'deposit' ? '/api/transactions/deposit' : '/api/transactions/withdraw';
        await api.post(endpoint, { amount: fundAmount });
        setShowFundModal(false);
        setFundAmount('');
        fetchData();
        loadUser();
    } catch (err) {
        console.error(`${fundMode} failed`, err);
        alert(err.response?.data?.msg || 'Transaction failed');
    }
  };

  const openFundModal = (mode) => {
      setFundMode(mode);
      setFundAmount('');
      setShowFundModal(true);
  };

  const removeFromWatchlist = async (symbol) => {
      try {
          await api.delete(`/api/watchlist/${symbol}`);
          fetchData();
      } catch (err) {
          console.error("Failed to remove from watchlist", err);
      }
  };

  const queuedBuyValue = transactions
    .filter(t => t.status === 'QUEUED' && t.type === 'BUY')
    .reduce((acc, t) => acc + (t.quantity * t.price), 0);

  const queuedSellValue = transactions
    .filter(t => t.status === 'QUEUED' && t.type === 'SELL')
    .reduce((acc, t) => acc + (t.quantity * t.price), 0);

  const totalEquity = user ? user.balance + portfolio.reduce((acc, item) => acc + (item.currentValue || 0), 0) + queuedBuyValue + queuedSellValue : 0;

  const sortedPortfolio = [...portfolio].sort((a, b) => {
    if (sortConfig.key === 'symbol') {
        return sortConfig.direction === 'asc' 
            ? a.symbol.localeCompare(b.symbol)
            : b.symbol.localeCompare(a.symbol);
    } else if (sortConfig.key === 'value') {
        return sortConfig.direction === 'asc'
            ? (a.currentValue || 0) - (b.currentValue || 0)
            : (b.currentValue || 0) - (a.currentValue || 0);
    } else if (sortConfig.key === 'quantity') {
        return sortConfig.direction === 'asc'
            ? a.quantity - b.quantity
            : b.quantity - a.quantity;
    } else if (sortConfig.key === 'dayReturn') {
        return sortConfig.direction === 'asc'
            ? (a.dayChangePercent || 0) - (b.dayChangePercent || 0)
            : (b.dayChangePercent || 0) - (a.dayChangePercent || 0);
    } else if (sortConfig.key === 'totalReturn') {
        const getReturn = (item) => {
            if (!item.averagePrice || item.averagePrice === 0) return 0;
            return ((item.currentPrice - item.averagePrice) / item.averagePrice);
        };
        return sortConfig.direction === 'asc'
            ? getReturn(a) - getReturn(b)
            : getReturn(b) - getReturn(a);
    }
    return 0;
  });

  const sortedWatchlist = [...watchlist].sort((a, b) => {
    if (watchlistSortConfig.key === 'symbol') {
        return watchlistSortConfig.direction === 'asc' 
            ? a.symbol.localeCompare(b.symbol)
            : b.symbol.localeCompare(a.symbol);
    } else if (watchlistSortConfig.key === 'price') {
        return watchlistSortConfig.direction === 'asc'
            ? (a.price || 0) - (b.price || 0)
            : (b.price || 0) - (a.price || 0);
    } else if (watchlistSortConfig.key === 'dayReturn') {
        return watchlistSortConfig.direction === 'asc'
            ? (a.change || 0) - (b.change || 0)
            : (b.change || 0) - (a.change || 0);
    }
    return 0;
  });

  return (
    <div className="container">
      <h1 className="my-2">Dashboard</h1>
      {user && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(500px, 1fr))', gap: '2rem' }}>
          
          {/* Left Column */}
          <div>
            <div className="balance-card">
                <h2>Total Investing</h2>
                <div className="amount">${totalEquity.toFixed(2)}</div>
                <div style={{ fontSize: '0.9rem', color: '#666', marginTop: '5px' }}>Buying Power: ${user.balance.toFixed(2)}</div>
                <div style={{ display: 'flex', gap: '10px', marginTop: '1rem' }}>
                    <button 
                        onClick={() => openFundModal('deposit')}
                        style={{
                            flex: 1,
                            padding: '0.5rem 1rem',
                            backgroundColor: 'var(--accent-color)',
                            color: 'white',
                            border: 'none',
                            borderRadius: 'var(--radius)',
                            cursor: 'pointer',
                            fontWeight: 'bold'
                        }}
                    >
                        Deposit
                    </button>
                    <button 
                        onClick={() => openFundModal('withdraw')}
                        style={{
                            flex: 1,
                            padding: '0.5rem 1rem',
                            backgroundColor: 'var(--white)',
                            color: 'var(--dark-color)',
                            border: '1px solid var(--gray-color)',
                            borderRadius: 'var(--radius)',
                            cursor: 'pointer',
                            fontWeight: 'bold'
                        }}
                    >
                        Withdraw
                    </button>
                </div>
            </div>
            <PortfolioHistoryChart />
            <StockSearch onTradeComplete={fetchData} onWatchlistChange={fetchData} />
          </div>

          {/* Right Column */}
          <div>
            <div className="dashboard-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3>Your Portfolio</h3>
                    <select 
                        style={{ padding: '2px 5px', fontSize: '0.8rem', borderRadius: '4px', border: '1px solid #ccc' }}
                        onChange={(e) => {
                            const [key, direction] = e.target.value.split('-');
                            setSortConfig({ key, direction });
                        }}
                        value={`${sortConfig.key}-${sortConfig.direction}`}
                    >
                        <option value="value-desc">Value (High-Low)</option>
                        <option value="value-asc">Value (Low-High)</option>
                        <option value="symbol-asc">Symbol (A-Z)</option>
                        <option value="symbol-desc">Symbol (Z-A)</option>
                        <option value="quantity-desc">Quantity (High-Low)</option>
                        <option value="quantity-asc">Quantity (Low-High)</option>
                        <option value="dayReturn-desc">Daily Return (High-Low)</option>
                        <option value="dayReturn-asc">Daily Return (Low-High)</option>
                        <option value="totalReturn-desc">Total Return (High-Low)</option>
                        <option value="totalReturn-asc">Total Return (Low-High)</option>
                    </select>
                </div>
                {portfolio.length > 0 ? (
                    <>
                        <PortfolioChart portfolio={sortedPortfolio} />
                        <ul style={{ marginTop: '1rem' }}>
                            {sortedPortfolio.map(p => (
                                <li key={p._id} style={{ padding: '0.5rem 0', borderBottom: '1px solid #eee' }}>
                                    <Link to={`/stocks/${p.symbol}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>
                                        <div>
                                            <strong>{p.symbol}</strong>
                                            <div style={{ fontSize: '0.8rem', color: '#666' }}>{p.quantity} shares</div>
                                        </div>
                                        <div style={{ textAlign: 'right' }}>
                                            <div>${(p.currentValue || 0).toFixed(2)}</div>
                                            <div 
                                                style={{ fontSize: '0.8rem', color: (p.dayChangePercent >= 0 ? '#00C805' : '#FF5000') }}
                                                title={`Daily Change: $${(p.dayChange || 0).toFixed(2)}/share × ${p.quantity} shares`}
                                            >
                                                {p.dayChangePercent ? `${p.dayChangePercent > 0 ? '+' : ''}${p.dayChangePercent.toFixed(2)}%` : '-'}
                                                {p.dayChange ? ` (${p.dayChange * p.quantity > 0 ? '+' : (p.dayChange * p.quantity < 0 ? '-' : '')}$${Math.abs(p.dayChange * p.quantity).toFixed(2)})` : ''}
                                            </div>
                                        </div>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </>
                ) : (
                    <p className="my-1">No stocks yet.</p>
                )}
            </div>

            <div className="dashboard-card" style={{ marginTop: '2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3>Watchlist</h3>
                    <select 
                        style={{ padding: '2px 5px', fontSize: '0.8rem', borderRadius: '4px', border: '1px solid #ccc' }}
                        onChange={(e) => {
                            const [key, direction] = e.target.value.split('-');
                            setWatchlistSortConfig({ key, direction });
                        }}
                        value={`${watchlistSortConfig.key}-${watchlistSortConfig.direction}`}
                    >
                        <option value="symbol-asc">Symbol (A-Z)</option>
                        <option value="symbol-desc">Symbol (Z-A)</option>
                        <option value="price-desc">Price (High-Low)</option>
                        <option value="price-asc">Price (Low-High)</option>
                        <option value="dayReturn-desc">Daily Return (High-Low)</option>
                        <option value="dayReturn-asc">Daily Return (Low-High)</option>
                    </select>
                </div>
                {watchlist.length > 0 ? (
                    <ul style={{ marginTop: '1rem' }}>
                        {sortedWatchlist.map(w => (
                            <li key={w._id} style={{ padding: '0.5rem 0', borderBottom: '1px solid #eee', display: 'flex', alignItems: 'center' }}>
                                <Link to={`/stocks/${w.symbol}`} style={{ flex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>
                                    <div>
                                        <strong>{w.symbol}</strong>
                                        <div style={{ fontSize: '0.8rem', color: '#666' }}>{w.name || 'Stock'}</div>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                        <div>${(w.price || 0).toFixed(2)}</div>
                                        <div style={{ fontSize: '0.8rem', color: (w.change >= 0 ? '#00C805' : '#FF5000') }}>
                                            {w.change ? `${w.change > 0 ? '+' : ''}${w.change.toFixed(2)}%` : '-'}
                                        </div>
                                    </div>
                                </Link>
                                <button 
                                    onClick={() => removeFromWatchlist(w.symbol)}
                                    style={{
                                        marginLeft: '10px',
                                        background: 'none',
                                        border: 'none',
                                        color: '#999',
                                        fontSize: '1.2rem',
                                        cursor: 'pointer',
                                        padding: '0 5px'
                                    }}
                                    title="Remove from watchlist"
                                >
                                    &times;
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="my-1">No stocks in watchlist.</p>
                )}
            </div>

            <TransactionHistory transactions={transactions} onRefresh={fetchData} />
          </div>

        </div>
      )}
      
      <Modal
        isOpen={showFundModal}
        title={fundMode === 'deposit' ? "Deposit Funds" : "Withdraw Funds"}
        type="confirm"
        onClose={() => setShowFundModal(false)}
        onConfirm={handleFundAction}
      >
        <div className="form-group">
            <label>Amount ($)</label>
            <input 
                type="number" 
                min="0.01" 
                step="0.01" 
                value={fundAmount} 
                onChange={(e) => setFundAmount(e.target.value)}
                placeholder="Enter amount"
                style={{ width: '100%', padding: '0.5rem', marginTop: '0.5rem', borderRadius: 'var(--radius)', border: '1px solid #ccc' }}
            />
            {fundMode === 'withdraw' && (
                <p style={{ fontSize: '0.8rem', color: '#666', marginTop: '5px' }}>
                    Available to withdraw: ${user.balance.toFixed(2)}
                </p>
            )}
        </div>
      </Modal>
    </div>
  );
};

export default Dashboard;
