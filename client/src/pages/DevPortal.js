import React, { useEffect, useState, useContext } from 'react';
import api from '../utils/api';
import AuthContext from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

const DevPortal = () => {
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'ascending' });
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();

    useEffect(() => {
        if (user && !user.isAdmin) {
            navigate('/');
            return;
        }

        const fetchUsers = async () => {
            try {
                const res = await api.get('/api/auth/users');
                setUsers(res.data);
                setLoading(false);
            } catch (err) {
                console.error("Error fetching users", err);
                setLoading(false);
            }
        };

        fetchUsers();
    }, [user, navigate]);

    if (loading) return <div className="container">Loading...</div>;

    const filteredUsers = users.filter(u => {
        const matchesSearch = (u.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                               u.email.toLowerCase().includes(searchTerm.toLowerCase()));
        const matchesRole = roleFilter === 'all' 
                            ? true 
                            : roleFilter === 'admin' 
                                ? u.isAdmin 
                                : !u.isAdmin;
        return matchesSearch && matchesRole;
    });

    const sortedUsers = [...filteredUsers].sort((a, b) => {
        if (!sortConfig.key) return 0;
        
        let aValue = a[sortConfig.key];
        let bValue = b[sortConfig.key];

        // Handle derived or special fields
        if (sortConfig.key === 'role') {
             aValue = a.isAdmin ? 1 : 0;
             bValue = b.isAdmin ? 1 : 0;
        }
        
        // Handle numeric fields
        if (['balance', 'portfolioValue', 'totalEquity'].includes(sortConfig.key)) {
             aValue = Number(aValue || 0);
             bValue = Number(bValue || 0);
        }
        
        // Handle date
        if (sortConfig.key === 'date') {
            aValue = new Date(aValue).getTime();
            bValue = new Date(bValue).getTime();
        }
        
        // Handle strings (case insensitive)
        if (typeof aValue === 'string' && typeof bValue === 'string') {
            aValue = aValue.toLowerCase();
            bValue = bValue.toLowerCase();
        }

        if (aValue < bValue) {
            return sortConfig.direction === 'ascending' ? -1 : 1;
        }
        if (aValue > bValue) {
            return sortConfig.direction === 'ascending' ? 1 : -1;
        }
        return 0;
    });

    const requestSort = (key) => {
        let direction = 'ascending';
        if (sortConfig.key === key && sortConfig.direction === 'ascending') {
            direction = 'descending';
        }
        setSortConfig({ key, direction });
    };

    const getSortIndicator = (key) => {
        if (sortConfig.key !== key) return ' ↕';
        return sortConfig.direction === 'ascending' ? ' ↑' : ' ↓';
    };

    return (
        <div className="container">
            <h1 className="my-2">Developer Portal</h1>
            <div className="dashboard-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h3>All Users ({filteredUsers.length})</h3>
                    <div style={{ display: 'flex', gap: '10px' }}>
                        <input 
                            type="text" 
                            placeholder="Search by name or email..." 
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            style={{ padding: '8px', borderRadius: '4px', border: '1px solid #ccc' }}
                        />
                        <select 
                            value={roleFilter} 
                            onChange={(e) => setRoleFilter(e.target.value)}
                            style={{ padding: '8px', borderRadius: '4px', border: '1px solid #ccc' }}
                        >
                            <option value="all">All Roles</option>
                            <option value="admin">Admin</option>
                            <option value="user">User</option>
                        </select>
                    </div>
                </div>
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '1rem' }}>
                        <thead>
                            <tr style={{ borderBottom: '2px solid #eee', textAlign: 'left' }}>
                                <th style={{ padding: '10px', cursor: 'pointer' }} onClick={() => requestSort('name')}>Name{getSortIndicator('name')}</th>
                                <th style={{ padding: '10px', cursor: 'pointer' }} onClick={() => requestSort('email')}>Email{getSortIndicator('email')}</th>
                                <th style={{ padding: '10px', cursor: 'pointer' }} onClick={() => requestSort('balance')}>Cash Balance{getSortIndicator('balance')}</th>
                                <th style={{ padding: '10px', cursor: 'pointer' }} onClick={() => requestSort('portfolioValue')}>Stock Value{getSortIndicator('portfolioValue')}</th>
                                <th style={{ padding: '10px', cursor: 'pointer' }} onClick={() => requestSort('totalEquity')}>Total Account Value{getSortIndicator('totalEquity')}</th>
                                <th style={{ padding: '10px', cursor: 'pointer' }} onClick={() => requestSort('role')}>Role{getSortIndicator('role')}</th>
                                <th style={{ padding: '10px', cursor: 'pointer' }} onClick={() => requestSort('date')}>Joined{getSortIndicator('date')}</th>
                                <th style={{ padding: '10px' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {sortedUsers.map(u => (
                                <tr key={u._id} style={{ borderBottom: '1px solid #eee' }}>
                                    <td style={{ padding: '10px' }}>{u.name}</td>
                                    <td style={{ padding: '10px' }}>{u.email}</td>
                                    <td style={{ padding: '10px' }}>{u.isAdmin ? '-' : `$${u.balance.toFixed(2)}`}</td>
                                    <td style={{ padding: '10px' }}>{u.isAdmin ? '-' : `$${(u.portfolioValue || 0).toFixed(2)}`}</td>
                                    <td style={{ padding: '10px' }}>{u.isAdmin ? '-' : `$${(u.totalEquity || 0).toFixed(2)}`}</td>
                                    <td style={{ padding: '10px' }}>
                                        <span style={{ 
                                            backgroundColor: u.isAdmin ? '#ef4444' : '#10b981',
                                            color: 'white',
                                            padding: '2px 8px',
                                            borderRadius: '10px',
                                            fontSize: '0.8rem'
                                        }}>
                                            {u.isAdmin ? 'Admin' : 'User'}
                                        </span>
                                    </td>
                                    <td style={{ padding: '10px' }}>{new Date(u.date).toLocaleString()}</td>
                                    <td style={{ padding: '10px' }}>
                                        <button 
                                            onClick={() => navigate(`/admin/user/${u._id}`)}
                                            style={{
                                                padding: '5px 10px',
                                                backgroundColor: '#3b82f6',
                                                color: 'white',
                                                border: 'none',
                                                borderRadius: '5px',
                                                cursor: 'pointer'
                                            }}
                                        >
                                            View
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default DevPortal;
