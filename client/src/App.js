import React from 'react';
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import Register from './pages/Register';
import StockDetail from './pages/StockDetail';
import DevPortal from './pages/DevPortal';
import AdminUserDetail from './pages/AdminUserDetail';
import PrivateRoute from './components/PrivateRoute';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import './App.css';

const App = () => {
  return (
    <AuthProvider>
      <ThemeProvider>
        <Router>
          <div className="App">
            <Navbar />
            <div className="container">
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route
                  path="/"
                  element={
                    <PrivateRoute>
                      <Dashboard />
                    </PrivateRoute>
                  }
                />
                <Route
                  path="/stocks/:symbol"
                  element={
                    <PrivateRoute>
                      <StockDetail />
                    </PrivateRoute>
                  }
                />
                <Route
                  path="/dev-portal"
                  element={
                    <PrivateRoute>
                      <DevPortal />
                    </PrivateRoute>
                  }
                />
                <Route
                  path="/admin/user/:userId"
                  element={
                    <PrivateRoute>
                      <AdminUserDetail />
                    </PrivateRoute>
                  }
                />
              </Routes>
            </div>
          </div>
        </Router>
      </ThemeProvider>
    </AuthProvider>
  );
};

export default App;
