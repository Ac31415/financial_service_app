import React, { useEffect, useState, useContext } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../utils/api';
import AuthContext from '../context/AuthContext';
import PortfolioChart from '../components/PortfolioChart';

const AdminUserDetail = () => {
    const { userId } = useParams();
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();
    
    const [portfolio, setPortfolio] = useState([]);
    const [transactions, setTransactions] = useState([]);
    const [watchlist, setWatchlist] = useState([]);
    const [targetUser, setTargetUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (user && !user.isAdmin) {
            navigate('/');
            return;
        }

        const fetchData = async () => {
            try {
                const usersRes = await api.get('/api/auth/users');
                const foundUser = usersRes.data.find(u => u._id === userId);
                setTargetUser(foundUser);

                const resPortfolio = await api.get(`/api/portfolio/${userId}`);
                setPortfolio(resPortfolio.data);
                
                const resTransactions = await api.get(`/api/transactions/${userId}`);
                setTransactions(resTransactions.data);

                const resWatchlist = await api.get(`/api/watchlist/${userId}`);
                setWatchlist(resWatchlist.data);
                
                setLoading(false);
            } catch (err) {
                console.error("Error fetching user data", err);
                setLoading(false);
            }
        };

        if (user && user.isAdmin) {
            fetchData();
        }
    }, [user, userId, navigate]);

    if (loading) return <div className="container">Loading...</div>;
    if (!targetUser) return <div className="container">User not found</div>;

    const totalEquity = targetUser.totalEquity || 0;

    return (
        <div className="container">
            <button onClick={() => navigate('/dev-portal')} className="btn btn-secondary mb-3">Back to Users</button>
            <h1 className="my-2">User Details: {targetUser.name}</h1>
            <p>Email: {targetUser.email}</p>
            <p>Cash Balance: ${targetUser.balance.toFixed(2)}</p>
            <p>Total Account Value: ${totalEquity.toFixed(2)}</p>

            <div className="dashboard-grid">
                <div className="dashboard-card">
                    <h3>Portfolio</h3>
                    {portfolio.length > 0 && <PortfolioChart portfolio={portfolio} />}
                    {portfolio.length === 0 ? (
                        <p>No holdings.</p>
                    ) : (
                        <table className="table" style={{ width: '100%' }}>
                            <thead>
                                <tr style={{ textAlign: 'left' }}>
                                    <th>Symbol</th>
                                    <th>Shares</th>
                                    <th>Value</th>
                                </tr>
                            </thead>
                            <tbody>
                                {portfolio.map(item => (
                                    <tr key={item.symbol}>
                                        <td>{item.symbol}</td>
                                        <td>{item.quantity}</td>
                                        <td>${(item.currentValue || 0).toFixed(2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>

                <div className="dashboard-card">
                    <h3>Watchlist</h3>
                    {watchlist.length === 0 ? (
                        <p>Empty watchlist.</p>
                    ) : (
                        <ul className="list-group">
                            {watchlist.map(item => (
                                <li key={item.symbol} className="list-group-item d-flex justify-content-between align-items-center" style={{ padding: '10px 0', borderBottom: '1px solid #eee' }}>
                                    <span>{item.symbol}</span>
                                    <span>${item.price ? item.price.toFixed(2) : '-'}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>

            <div className="dashboard-card mt-3">
                <h3>Transaction History</h3>
                {transactions.length === 0 ? (
                    <p>No transactions.</p>
                ) : (
                    <table className="table" style={{ width: '100%' }}>
                        <thead>
                            <tr style={{ textAlign: 'left' }}>
                                <th>Date</th>
                                <th>Type</th>
                                <th>Symbol</th>
                                <th>Shares</th>
                                <th>Price</th>
                                <th>Total</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {transactions.map(t => (
                                <tr key={t._id}>
                                    <td>{new Date(t.date).toLocaleString()}</td>
                                    <td>{t.type}</td>
                                    <td>{t.symbol}</td>
                                    <td>{t.quantity}</td>
                                    <td>${t.price.toFixed(2)}</td>
                                    <td>${(t.quantity * t.price).toFixed(2)}</td>
                                    <td>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                                            <span style={{ 
                                                padding: '2px 6px', 
                                                borderRadius: '4px', 
                                                backgroundColor: t.status === 'QUEUED' ? '#fef3c7' : (t.status === 'FAILED' || t.status === 'CANCELLED' ? '#fee2e2' : '#dcfce7'),
                                                color: t.status === 'QUEUED' ? '#d97706' : (t.status === 'FAILED' || t.status === 'CANCELLED' ? '#b91c1c' : '#166534'),
                                                fontSize: '0.85rem'
                                            }}>
                                                {t.status || 'EXECUTED'}
                                            </span>
                                            {t.status === 'CANCELLED' && t.cancelledAt && (
                                                <span style={{ fontSize: '0.75rem', color: '#666', marginTop: '4px' }}>
                                                    {new Date(t.cancelledAt).toLocaleString()}
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
};

export default AdminUserDetail;
