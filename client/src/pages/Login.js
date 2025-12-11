import React, { useState, useContext, useEffect } from 'react';
import AuthContext from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import api from '../utils/api';

const Login = () => {
  const authContext = useContext(AuthContext);
  const { login, error, clearErrors, isAuthenticated } = authContext;
  const navigate = useNavigate();
  const [isSetup, setIsSetup] = useState(true);

  useEffect(() => {
    const checkSetup = async () => {
      try {
        const res = await api.get('/api/auth/setup-check');
        setIsSetup(res.data.isSetup);
      } catch (err) {
        console.error('Error checking setup status:', err);
      }
    };
    checkSetup();

    if (isAuthenticated) {
      navigate('/');
    }

    if (error === 'Invalid Credentials') {
      alert(error);
      clearErrors();
    }
    // eslint-disable-next-line
  }, [error, isAuthenticated, navigate]);

  const [user, setUser] = useState({
    email: '',
    password: '',
  });

  const { email, password } = user;

  const onChange = e => setUser({ ...user, [e.target.name]: e.target.value });

  const onSubmit = e => {
    e.preventDefault();
    if (email === '' || password === '') {
      alert('Please fill in all fields');
    } else {
      login({
        email,
        password,
      });
    }
  };

  if (!isSetup) {
    return (
      <div className='form-container'>
        <h1>
          System <span className='text-primary'>Setup</span>
        </h1>
        <p className='lead'>
          No users found. Please create the Admin account to get started.
        </p>
        <Link to='/register' className='btn btn-primary btn-block'>
          Create Admin Account
        </Link>
      </div>
    );
  }

  return (
    <div className='form-container'>
      <h1>
        Account <span className='text-primary'>Login</span>
      </h1>
      <form onSubmit={onSubmit}>
        <div className='form-group'>
          <label htmlFor='email'>Email Address</label>
          <input
            type='email'
            name='email'
            value={email}
            onChange={onChange}
            required
          />
        </div>
        <div className='form-group'>
          <label htmlFor='password'>Password</label>
          <input
            type='password'
            name='password'
            value={password}
            onChange={onChange}
            required
          />
        </div>
        <input
          type='submit'
          value='Login'
          className='btn btn-primary btn-block'
        />
      </form>
    </div>
  );
};

export default Login;
