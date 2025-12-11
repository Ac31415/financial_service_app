import React, { useContext } from 'react';
import { Link } from 'react-router-dom';
import AuthContext from '../context/AuthContext';
import ThemeContext from '../context/ThemeContext';

const Navbar = () => {
  const authContext = useContext(AuthContext);
  const themeContext = useContext(ThemeContext);
  
  const { isAuthenticated, logout, user } = authContext;
  const { theme, setTheme } = themeContext;

  const onLogout = () => {
    logout();
  };

  const authLinks = (
    <>
      <li style={{ marginRight: '1.5rem' }}>Hello {user && user.name}</li>
      {user && user.isAdmin && (
          <li>
              <Link to="/dev-portal" style={{ marginRight: '1rem', fontWeight: 'bold', color: '#ef4444' }}>
                  Dev Portal
              </Link>
          </li>
      )}
      <li>
        <select 
            value={theme}  
            onChange={(e) => setTheme(e.target.value)}
            style={{
                padding: '5px',
                borderRadius: '5px',
                border: '1px solid #ccc',
                marginRight: '10px',
                backgroundColor: 'var(--white)',
                color: 'var(--dark-color)'
            }}
        >
            <option value="light">☀️ Day</option>
            <option value="dark">🌙 Night</option>
            <option value="auto">⚙️ Auto</option>
        </select>
      </li>
      <li>
        <a onClick={onLogout} href="#!">
          <i className="fas fa-sign-out-alt" /> <span className="hide-sm">Logout</span>
        </a>
      </li>
    </>
  );

  const guestLinks = (
    <>
      <li>
        <select 
            value={theme} 
            onChange={(e) => setTheme(e.target.value)}
            style={{
                padding: '5px',
                borderRadius: '5px',
                border: '1px solid #ccc',
                marginRight: '10px',
                backgroundColor: 'var(--white)',
                color: 'var(--dark-color)'
            }}
        >
            <option value="light">☀️ Day</option>
            <option value="dark">🌙 Night</option>
            <option value="auto">⚙️ Auto</option>
        </select>
      </li>
      <li>
        <Link to="/register">Register</Link>
      </li>
      <li>
        <Link to="/login">Login</Link>
      </li>
    </>
  );

  return (
    <div className="navbar">
      <h1>
        <Link to="/">
           Financial App
        </Link>
      </h1>
      <ul>{isAuthenticated ? authLinks : guestLinks}</ul>
    </div>
  );
};

export default Navbar;
