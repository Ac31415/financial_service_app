const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const connectDB = require('./config/db');
const startOrderProcessor = require('./cron/orderProcessor');
const User = require('./models/User');
const bcrypt = require('bcryptjs');

// Explicitly load .env from the server directory
dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();

// Connect Database
connectDB();

// Start Order Processor
startOrderProcessor();

// Init Middleware
app.use(express.json({ extended: false }));
app.use(cors({
  origin: '*', // Allow all origins for debugging
  allowedHeaders: ['Content-Type', 'x-auth-token']
}));

// Define Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/portfolio', require('./routes/portfolio'));
app.use('/api/stocks', require('./routes/stocks'));
app.use('/api/transactions', require('./routes/transactions'));
app.use('/api/watchlist', require('./routes/watchlist'));

const PORT = parseInt(process.env.PORT || 5000, 10);

const startServer = (port) => {
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Server started on port ${port}`);
    if (port !== PORT) {
      console.warn(`WARNING: Server port changed from ${PORT} to ${port}. Please update client/src/setupProxy.js and client/src/utils/api.js if necessary.`);
    }
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`Port ${port} is busy, trying ${port + 1}...`);
      startServer(port + 1);
    } else {
      console.error('Server error:', err);
    }
  });
};

startServer(PORT);
