const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const auth = require('../middleware/auth');
const User = require('../models/User');
const Portfolio = require('../models/Portfolio');
const Transaction = require('../models/Transaction');
const YahooFinance = require('yahoo-finance2').default;
const yahooFinance = new YahooFinance({ suppressNotices: ['yahooSurvey', 'ripHistorical'] });
const cache = require('../utils/cache');

// @route   GET api/auth
// @desc    Get logged in user
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json(user);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   GET api/auth/users
// @desc    Get all users (Admin only)
// @access  Private
router.get('/users', auth, async (req, res) => {
    try {
        const user = await User.findById(req.user.id);
        if (!user.isAdmin) {
            return res.status(401).json({ msg: 'Not authorized' });
        }
        
        const users = await User.find().select('-password').sort({ date: -1 });
        
        // Fetch all portfolios
        const portfolios = await Portfolio.find({});
        
        // Fetch all queued buy transactions
        const queuedTransactions = await Transaction.find({ status: 'QUEUED', type: 'BUY' });

        // Get unique symbols (clean and trim)
        const symbols = [...new Set(portfolios
            .map(p => p.symbol)
            .filter(s => s && typeof s === 'string' && s.trim().length > 0)
            .map(s => s.trim().toUpperCase())
        )];
        
        const quoteMap = {};
        
        if (symbols.length > 0) {
            const quotes = [];
            const symbolsToFetch = [];

            // Check cache first
            symbols.forEach(sym => {
                const cachedQuote = cache.get(`quote_${sym}`);
                if (cachedQuote) {
                    quotes.push(cachedQuote);
                } else {
                    symbolsToFetch.push(sym);
                }
            });

            if (symbolsToFetch.length > 0) {
                let fetchedQuotes = [];
                try {
                    fetchedQuotes = await yahooFinance.quote(symbolsToFetch);
                    if (!Array.isArray(fetchedQuotes)) {
                        fetchedQuotes = [fetchedQuotes];
                    }
                } catch (batchError) {
                    console.warn(`Batch fetch failed for users list symbols: ${symbolsToFetch.join(', ')}. Error: ${batchError.message}. Retrying individually...`);
                    for (const symbol of symbolsToFetch) {
                        try {
                            const q = await yahooFinance.quote(symbol);
                            fetchedQuotes.push(q);
                        } catch (singleError) {
                            console.error(`Failed to fetch quote for ${symbol}: ${singleError.message}`);
                        }
                    }
                }

                // Add fetched quotes to main list and cache them
                fetchedQuotes.forEach(q => {
                    if (q && q.symbol) {
                        cache.set(`quote_${q.symbol}`, q);
                        quotes.push(q);
                    }
                });
            }

            quotes.forEach(q => {
                if (q && q.symbol) {
                    quoteMap[q.symbol] = q;
                }
            });
        }
        
        // Calculate portfolio value for each user
        const usersWithPortfolio = users.map(u => {
            const userPortfolio = portfolios.filter(p => p.user.toString() === u._id.toString());
            const portfolioValue = userPortfolio.reduce((acc, item) => {
                const sym = item.symbol ? item.symbol.trim().toUpperCase() : '';
                const quote = quoteMap[sym];
                // Use postMarketPrice if available, otherwise regularMarketPrice
                const price = (quote && (quote.postMarketPrice || quote.regularMarketPrice)) || 0;
                return acc + (price * item.quantity);
            }, 0);
            
            const userQueuedBuys = queuedTransactions.filter(t => t.user.toString() === u._id.toString());
            const queuedBuyValue = userQueuedBuys.reduce((acc, t) => acc + (t.quantity * t.price), 0);

            return {
                ...u.toObject(),
                portfolioValue,
                totalEquity: u.balance + portfolioValue + queuedBuyValue
            };
        });

        res.json(usersWithPortfolio);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   GET api/auth/setup-check
// @desc    Check if the application is set up (has users)
// @access  Public
router.get('/setup-check', async (req, res) => {
  try {
    const count = await User.countDocuments({});
    res.json({ isSetup: count > 0 });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   POST api/auth/register
// @desc    Register user
// @access  Public
router.post('/register', async (req, res) => {
  const { name, email, password } = req.body;

  try {
    let user = await User.findOne({ email });

    if (user) {
      return res.status(400).json({ msg: 'User already exists' });
    }

    // Check if this is the first user
    const isFirstUser = (await User.countDocuments({})) === 0;

    user = new User({
      name,
      email,
      password,
      isAdmin: isFirstUser // Set isAdmin to true if it's the first user
    });

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(password, salt);

    await user.save();

    const payload = {
      user: {
        id: user.id,
      },
    };

    jwt.sign(
      payload,
      process.env.JWT_SECRET || 'secret',
      { expiresIn: 360000 },
      (err, token) => {
        if (err) throw err;
        res.json({ token });
      }
    );
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   POST api/auth/login
// @desc    Authenticate user & get token
// @access  Public
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  console.log('Login attempt for:', email); // Debug log

  try {
    let user = await User.findOne({ email });

    if (!user) {
      console.log('User not found'); // Debug log
      return res.status(400).json({ msg: 'Invalid Credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      console.log('Password mismatch'); // Debug log
      return res.status(400).json({ msg: 'Invalid Credentials' });
    }

    const payload = {
      user: {
        id: user.id,
      },
    };

    jwt.sign(
      payload,
      process.env.JWT_SECRET || 'secret',
      { expiresIn: 360000 },
      (err, token) => {
        if (err) throw err;
        res.json({ token });
      }
    );
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

module.exports = router;
