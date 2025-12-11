const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Portfolio = require('../models/Portfolio');
const Transaction = require('../models/Transaction');
const User = require('../models/User');
const YahooFinance = require('yahoo-finance2').default;
const yahooFinance = new YahooFinance({ suppressNotices: ['yahooSurvey', 'ripHistorical'] });
const cache = require('../utils/cache');
const marketHours = require('../utils/marketHours');

// @route   GET api/portfolio
// @desc    Get user portfolio
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const portfolio = await Portfolio.find({ user: req.user.id });
    
    // Fetch current prices
    const symbols = portfolio.map(p => p.symbol).filter(s => s && typeof s === 'string' && s.trim().length > 0);
    
    if (symbols.length > 0) {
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
                    console.warn(`Batch fetch failed for portfolio symbols: ${symbolsToFetch.join(', ')}. Error: ${batchError.message}. Retrying individually...`);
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

            // Map quotes to a dictionary for easy lookup
            const quoteMap = {};
            quotes.forEach(q => {
                if (q && q.symbol) {
                    quoteMap[q.symbol] = q;
                }
            });

            // Add current price and value to portfolio items
            const enrichedPortfolio = portfolio.map(p => {
                const quote = quoteMap[p.symbol] || {};
                
                // Use postMarketPrice if available and market is closed/after hours
                // Or if we just want the latest available price including extended hours
                let currentPrice = quote.regularMarketPrice || 0;
                
                // Check if postMarketPrice exists and is valid
                if (quote.postMarketPrice && quote.postMarketTime) {
                    // If postMarketTime is later than regularMarketTime, use it
                    // Or if we are simply in the extended hours window
                    // For simplicity, if postMarketPrice is available, it's usually the latest
                    // But we should be careful not to use it if it's old?
                    // Yahoo Finance usually provides the latest relevant price.
                    // If market is closed, postMarketPrice is the last after-hours trade.
                    currentPrice = quote.postMarketPrice;
                }

                return {
                    ...p.toObject(),
                    currentPrice: currentPrice,
                    currentValue: currentPrice * p.quantity,
                    dayChangePercent: quote.regularMarketChangePercent || 0,
                    dayChange: quote.regularMarketChange || 0
                };
            });
            return res.json(enrichedPortfolio);

        } catch (e) {
            console.error("Error fetching quotes:", e.message);
            // Fallback to returning portfolio without current prices
        }
    }

    res.json(portfolio);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   GET api/portfolio/history
// @desc    Get portfolio history based on actual transactions
// @access  Private
router.get('/history', auth, async (req, res) => {
  try {
    const { range } = req.query; // 1D, 1W, 1M, 3M, 1Y, ALL
    const transactions = await Transaction.find({ user: req.user.id }).sort({ date: 1 });

    const now = new Date();
    let startTime;
    let interval;

    // Define time windows
    switch (range) {
        case '1D': 
            // Use the last trading day
            const lastTradingDay = marketHours.getLastTradingDay(now);
            startTime = new Date(lastTradingDay);
            startTime.setHours(4, 0, 0, 0);
            interval = 5*60*1000; // 5 mins
            break;
        case '1W': 
            // Start from 9:30 AM of the Monday of the current week
            // If today is weekend, we still want to show the week leading up to it?
            // Usually 1W view is "last 5 trading days" or "current week".
            // Let's stick to "current week" logic but ensure we don't plot weekends.
            startTime = new Date(now);
            const day = startTime.getDay(); // 0 (Sun) - 6 (Sat)
            const diff = startTime.getDate() - day + (day === 0 ? -6 : 1); // Adjust when day is Sunday
            startTime.setDate(diff);
            startTime.setHours(9, 30, 0, 0);
            interval = 30*60*1000; // 30 mins
            break;
        case '1M': 
            startTime = new Date(now.getTime() - 30*24*60*60*1000); 
            interval = 24*60*60*1000; // 1 day
            break;
        case '3M': 
            startTime = new Date(now.getTime() - 90*24*60*60*1000); 
            interval = 24*60*60*1000; 
            break;
        case 'YTD':
            startTime = new Date(now.getFullYear(), 0, 1); // Jan 1st of current year
            interval = 24*60*60*1000;
            break;
        case '1Y': 
            startTime = new Date(now.getTime() - 365*24*60*60*1000); 
            interval = 24*60*60*1000; 
            break;
        case 'ALL':
        default:
            if (transactions.length > 0) {
                startTime = new Date(transactions[0].date);
                // Adjust start time slightly back to show initial state before first buy
                startTime = new Date(startTime.getTime() - 24*60*60*1000);
            } else {
                startTime = new Date(now.getTime() - 24*60*60*1000);
            }
            interval = 24*60*60*1000; // Default daily for ALL
            
            // If range is ALL but time is short (e.g. started today), adjust interval
            if (now.getTime() - startTime.getTime() < 24*60*60*1000) {
                interval = 5*60*1000; // 5 mins if very short history
            }
            break;
    }

    // Fetch price history for all symbols if range is 1D or 1W to show fluctuation
    const priceHistory = {};
    if (range === '1D' || range === '1W') {
        const uniqueSymbols = [...new Set(transactions.map(t => t.symbol))];
        await Promise.all(uniqueSymbols.map(async (sym) => {
            try {
                // Use the same start time as the chart
                const queryOptions = { period1: startTime, interval: range === '1D' ? '5m' : '30m', includePrePost: true };
                const result = await yahooFinance.chart(sym, queryOptions);
                if (result && result.quotes) {
                    priceHistory[sym] = result.quotes;
                }
            } catch (e) { 
                console.error(`Failed to fetch history for ${sym}:`, e.message); 
            }
        }));
    }

    const data = [];
    let currentTime = startTime.getTime();
    let endTime = now.getTime();

    // Cap 1D view at 8 PM
    if (range === '1D') {
        const closeTime = new Date(startTime);
        closeTime.setHours(20, 0, 0, 0);
        if (endTime > closeTime.getTime()) {
            endTime = closeTime.getTime();
        }
    }

    let txIndex = 0;
    let currentHoldings = {}; // { SYMBOL: { quantity: 0, lastPrice: 0 } }
    
    // Calculate initial cash based on current balance and transaction history
    // This handles cases where balance was modified outside of transactions (e.g. seed scripts)
    const user = await User.findById(req.user.id);
    
    // Calculate net cash flow from executed transactions
    let netCashFlow = 0;
    transactions.forEach(tx => {
        if (tx.status && tx.status !== 'EXECUTED') return;
        
        if (tx.type === 'DEPOSIT') {
            netCashFlow += tx.price;
        } else if (tx.type === 'WITHDRAW') {
            netCashFlow -= tx.price;
        } else if (tx.type === 'BUY') {
            netCashFlow -= (tx.price * tx.quantity);
        } else if (tx.type === 'SELL') {
            netCashFlow += (tx.price * tx.quantity);
        }
    });

    // Add back queued buy costs to get "True Cash" (since balance has them deducted)
    const queuedBuyCost = await Transaction.aggregate([
        { $match: { user: user._id, status: 'QUEUED', type: 'BUY' } },
        { $group: { _id: null, total: { $sum: { $multiply: ["$price", "$quantity"] } } } }
    ]);
    const queuedBuyTotal = queuedBuyCost.length > 0 ? queuedBuyCost[0].total : 0;

    // Initial Cash = (Current Balance + Queued Buy Costs) - Net Cash Flow
    // This represents what the cash was before any transactions occurred
    let currentCash = (user.balance + queuedBuyTotal) - netCashFlow;

    // Helper to process a transaction
    const processTransaction = (tx) => {
        // Ignore queued, failed, or cancelled transactions for chart history
        if (tx.status && tx.status !== 'EXECUTED') return;

        if (tx.type === 'DEPOSIT') {
            currentCash += tx.price;
            return;
        }
        if (tx.type === 'WITHDRAW') {
            currentCash -= tx.price;
            return;
        }

        if (!currentHoldings[tx.symbol]) currentHoldings[tx.symbol] = { quantity: 0, lastPrice: 0 };
        
        const cost = tx.price * tx.quantity;

        if (tx.type === 'BUY') {
            currentHoldings[tx.symbol].quantity += tx.quantity;
            currentCash -= cost;
        } else if (tx.type === 'SELL') {
            currentHoldings[tx.symbol].quantity -= tx.quantity;
            currentCash += cost;
        }
        currentHoldings[tx.symbol].lastPrice = tx.price;
    }

    // 1. Process transactions BEFORE the start of the chart window
    while(txIndex < transactions.length && new Date(transactions[txIndex].date).getTime() < currentTime) {
        processTransaction(transactions[txIndex]);
        txIndex++;
    }

    // 2. Generate chart points
    while (currentTime <= endTime) {
        // Process transactions that happened in this interval
        while(txIndex < transactions.length && new Date(transactions[txIndex].date).getTime() <= currentTime) {
            processTransaction(transactions[txIndex]);
            txIndex++;
        }

        // Check if we should plot this point (Trading hours only for 1W)
        let shouldPlot = true;
        const dateObj = new Date(currentTime);

        // Exclude weekends and holidays for all ranges except maybe 1D (which is already handled by start time)
        if (!marketHours.isTradingDay(dateObj)) {
            shouldPlot = false;
        }

        if (shouldPlot && range === '1W') {
            const hours = dateObj.getHours();
            const minutes = dateObj.getMinutes();
            const timeInMinutes = hours * 60 + minutes;
            // 9:30 AM = 570, 4:00 PM = 960
            if (timeInMinutes < 570 || timeInMinutes > 960) {
                shouldPlot = false;
            }
        }

        if (shouldPlot) {
            // Calculate total portfolio value at this point in time
            let stockValue = 0;
            for (const symbol in currentHoldings) {
                let price = currentHoldings[symbol].lastPrice;

                // If we have history (1D view), try to find the price at this time
                if (priceHistory[symbol]) {
                    // Find the last quote before or at currentTime
                    const relevantQuotes = priceHistory[symbol];
                    // Simple search - can be optimized but array is small (~100 items)
                    const quote = relevantQuotes.filter(q => q.date.getTime() <= currentTime).pop();
                    
                    if (quote && quote.close) {
                        price = quote.close;
                    }
                }

                // Value = Quantity * Price
                stockValue += currentHoldings[symbol].quantity * price;
            }

            data.push({
                time: new Date(currentTime).toISOString(),
                value: stockValue + currentCash // Total Value = Stock Value + Cash
            });
        }

        currentTime += interval;
    }

    res.json(data);

  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   GET api/portfolio/:userId
// @desc    Get portfolio for a specific user (Admin only)
// @access  Private
router.get('/:userId', auth, async (req, res) => {
    try {
        // Check if requester is admin
        const requester = await User.findById(req.user.id);
        if (!requester.isAdmin) {
            return res.status(401).json({ msg: 'Not authorized' });
        }

        const portfolio = await Portfolio.find({ user: req.params.userId });
        
        // Fetch current prices (reusing logic from main portfolio route)
        const symbols = portfolio.map(p => p.symbol).filter(s => s && typeof s === 'string' && s.trim().length > 0);
        
        if (symbols.length > 0) {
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
                        console.warn(`Batch fetch failed for portfolio symbols: ${symbolsToFetch.join(', ')}. Error: ${batchError.message}. Retrying individually...`);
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
    
                // Map quotes to a dictionary for easy lookup
                const quoteMap = {};
                quotes.forEach(q => {
                    if (q && q.symbol) {
                        quoteMap[q.symbol] = q;
                    }
                });
    
                // Add current price and value to portfolio items
                const enrichedPortfolio = portfolio.map(p => {
                    const quote = quoteMap[p.symbol] || {};
                    // Use postMarketPrice if available, otherwise regularMarketPrice
                    const currentPrice = (quote && (quote.postMarketPrice || quote.regularMarketPrice)) || 0;
                    return {
                        ...p.toObject(),
                        currentPrice: currentPrice,
                        currentValue: currentPrice * p.quantity,
                        dayChangePercent: quote.regularMarketChangePercent || 0,
                        dayChange: quote.regularMarketChange || 0
                    };
                });
                return res.json(enrichedPortfolio);
    
            } catch (e) {
                console.error("Error fetching quotes:", e.message);
                // Fallback to returning portfolio without current prices
            }
        }
    
        res.json(portfolio);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
