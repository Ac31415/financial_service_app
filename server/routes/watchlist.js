const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Watchlist = require('../models/Watchlist');
const User = require('../models/User');
const YahooFinance = require('yahoo-finance2').default;
const yahooFinance = new YahooFinance({ suppressNotices: ['yahooSurvey', 'ripHistorical'] });
const cache = require('../utils/cache');

// @route   GET api/watchlist
// @desc    Get user watchlist
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const watchlist = await Watchlist.find({ user: req.user.id }).sort({ date: -1 });
    
    if (watchlist.length === 0) {
        return res.json([]);
    }

    const symbols = watchlist.map(w => w.symbol).filter(s => s && typeof s === 'string' && s.trim().length > 0);
    
    if (symbols.length === 0) {
        return res.json(watchlist);
    }

    try {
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
                console.warn(`Batch fetch failed for symbols: ${symbolsToFetch.join(', ')}. Error: ${batchError.message}. Retrying individually...`);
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

        const priceMap = {};
        quotes.forEach(q => {
            if (q && q.symbol) {
                priceMap[q.symbol] = q;
            }
        });

        const enrichedWatchlist = watchlist.map(w => {
            const quote = priceMap[w.symbol];
            return {
                _id: w._id,
                symbol: w.symbol,
                price: quote ? quote.regularMarketPrice : null,
                change: quote ? quote.regularMarketChangePercent : null,
                name: quote ? quote.shortName : null
            };
        });
        res.json(enrichedWatchlist);
    } catch (e) {
        console.error("Error fetching quotes for watchlist:", e.message);
        // Return basic list if quote fetch fails
        res.json(watchlist);
    }
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   POST api/watchlist
// @desc    Add stock to watchlist
// @access  Private
router.post('/', auth, async (req, res) => {
  const { symbol } = req.body;
  try {
    let item = await Watchlist.findOne({ user: req.user.id, symbol: symbol.toUpperCase() });
    if (item) {
        return res.status(400).json({ msg: 'Stock already in watchlist' });
    }

    item = new Watchlist({
        user: req.user.id,
        symbol: symbol.toUpperCase()
    });

    await item.save();
    res.json(item);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   DELETE api/watchlist/:id
// @desc    Remove stock from watchlist
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    await Watchlist.findOneAndDelete({ 
        user: req.user.id, 
        symbol: req.params.symbol.toUpperCase() 
    });
    res.json({ msg: 'Removed from watchlist' });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   GET api/watchlist/:userId
// @desc    Get watchlist for a specific user (Admin only)
// @access  Private
router.get('/:userId', auth, async (req, res) => {
    try {
        // Check if requester is admin
        const requester = await User.findById(req.user.id);
        if (!requester.isAdmin) {
            return res.status(401).json({ msg: 'Not authorized' });
        }

        const watchlist = await Watchlist.find({ user: req.params.userId }).sort({ date: -1 });
        
        if (watchlist.length === 0) {
            return res.json([]);
        }
    
        const symbols = watchlist.map(w => w.symbol).filter(s => s && typeof s === 'string' && s.trim().length > 0);
        
        if (symbols.length === 0) {
            return res.json(watchlist);
        }
    
        try {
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
                    console.warn(`Batch fetch failed for symbols: ${symbolsToFetch.join(', ')}. Error: ${batchError.message}. Retrying individually...`);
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
    
            const priceMap = {};
            quotes.forEach(q => {
                if (q && q.symbol) {
                    priceMap[q.symbol] = q;
                }
            });
    
            const enrichedWatchlist = watchlist.map(w => {
                const quote = priceMap[w.symbol];
                return {
                    _id: w._id,
                    symbol: w.symbol,
                    price: quote ? quote.regularMarketPrice : null,
                    change: quote ? quote.regularMarketChangePercent : null,
                    name: quote ? quote.shortName : null
                };
            });
            res.json(enrichedWatchlist);
        } catch (e) {
            console.error("Error fetching quotes for watchlist:", e.message);
            // Return basic list if quote fetch fails
            res.json(watchlist);
        }
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
