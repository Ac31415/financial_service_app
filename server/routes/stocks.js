const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const YahooFinance = require('yahoo-finance2').default;
const yahooFinance = new YahooFinance({ suppressNotices: ['yahooSurvey', 'ripHistorical'] });
const cache = require('../utils/cache');
const marketHours = require('../utils/marketHours');

// @route   GET api/stocks/search/:query
// @desc    Search for stocks
// @access  Private
router.get('/search/:query', auth, async (req, res) => {
    try {
        const query = req.params.query;
        const cacheKey = `search_${query}`;
        const cachedResults = cache.get(cacheKey);

        if (cachedResults) {
            return res.json(cachedResults);
        }

        const results = await yahooFinance.search(query);
        
        // Filter for equity/stocks and map to simple format
        const quotes = results.quotes
            .filter(q => q.isYahooFinance && (q.quoteType === 'EQUITY' || q.quoteType === 'ETF'))
            .map(q => ({
                symbol: q.symbol,
                name: q.shortname || q.longname,
                exchange: q.exchange,
                type: q.quoteType
            }));

        cache.set(cacheKey, quotes, 300); // Cache search results for 5 minutes
        res.json(quotes);
    } catch (err) {
        console.error("Search error:", err.message);
        res.status(500).send('Server Error');
    }
});

// @route   GET api/stocks/:symbol
// @desc    Get stock price
// @access  Private
router.get('/:symbol', auth, async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase();
    
    try {
        let quote = cache.get(`quote_${symbol}`);
        if (!quote) {
            quote = await yahooFinance.quote(symbol);
            if (quote) {
                cache.set(`quote_${symbol}`, quote);
            }
        }
        
        // Fetch additional details
        let details = cache.get(`summary_${symbol}`);
        if (!details) {
            try {
                const results = await yahooFinance.quoteSummary(symbol, { 
                    modules: ['summaryProfile', 'summaryDetail', 'defaultKeyStatistics', 'financialData'] 
                });
                details = results;
                if (details) {
                    cache.set(`summary_${symbol}`, details, 300); // Cache summary for 5 minutes
                }
            } catch (e) {
                console.error("Error fetching quote summary:", e.message);
                details = {};
            }
        }

        if (!quote) {
            return res.status(404).json({ msg: 'Stock not found' });
        }

        const profile = details.summaryProfile || {};
        const summaryDetail = details.summaryDetail || {};
        const financialData = details.financialData || {};
        const keyStats = details.defaultKeyStatistics || {};

        // Map Yahoo data to Finnhub format for frontend compatibility
        // Use postMarketPrice if available for the current price 'c'
        let currentPrice = quote.regularMarketPrice;
        if (quote.postMarketPrice) {
            currentPrice = quote.postMarketPrice;
        }

        const data = {
            symbol: symbol,
            c: currentPrice,
            d: quote.regularMarketChange,
            dp: quote.regularMarketChangePercent,
            h: quote.regularMarketDayHigh,
            l: quote.regularMarketDayLow,
            o: quote.regularMarketOpen,
            pc: quote.regularMarketPreviousClose,
            // Extended details
            name: quote.shortName || quote.longName,
            description: profile.longBusinessSummary,
            sector: profile.sector,
            industry: profile.industry,
            employees: profile.fullTimeEmployees,
            marketCap: summaryDetail.marketCap,
            peRatio: summaryDetail.trailingPE,
            dividendYield: summaryDetail.dividendYield,
            dividendRate: summaryDetail.dividendRate,
            fiftyTwoWeekHigh: summaryDetail.fiftyTwoWeekHigh,
            fiftyTwoWeekLow: summaryDetail.fiftyTwoWeekLow,
            volume: summaryDetail.volume,
            averageVolume: summaryDetail.averageVolume,
            totalRevenue: financialData.totalRevenue,
            profitMargins: financialData.profitMargins,
            beta: summaryDetail.beta
        };

        res.json(data);

    } catch (apiErr) {
        console.error("Yahoo Finance Error:", apiErr.message);
        res.status(404).json({ msg: 'Stock not found or API error' });
    }

  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   GET api/stocks/:symbol/history
// @desc    Get stock history (candles)
// @access  Private
router.get('/:symbol/history', auth, async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase();
    const { range } = req.query; // 1D, 1W, 1M, 3M, 1Y, ALL

    let period1; // Start date
    let interval;

    const now = new Date();

    switch (range) {
        case '1D':
            // Use the last trading day
            const lastTradingDay = marketHours.getLastTradingDay(now);
            period1 = new Date(lastTradingDay);
            period1.setHours(4, 0, 0, 0);
            interval = '5m';
            break;
        case '1W':
            // Start from 9:30 AM of the Monday of the current week
            period1 = new Date(now);
            const day = period1.getDay(); // 0 (Sun) - 6 (Sat)
            const diff = period1.getDate() - day + (day === 0 ? -6 : 1); // Adjust when day is Sunday
            period1.setDate(diff);
            period1.setHours(9, 30, 0, 0);
            interval = '30m'; // 30 minutes
            break;
        case '1M':
            period1 = new Date(now.getTime() - (30 * 24 * 60 * 60 * 1000)); // 30 days ago
            interval = '1d';
            break;
        case '3M':
            period1 = new Date(now.getTime() - (90 * 24 * 60 * 60 * 1000)); // 90 days ago
            interval = '1d';
            break;
        case 'YTD':
            period1 = new Date(now.getFullYear(), 0, 1); // Jan 1st of current year
            interval = '1d';
            break;
        case '1Y':
            period1 = new Date(now.getTime() - (365 * 24 * 60 * 60 * 1000)); // 1 year ago
            interval = '1d';
            break;
        case 'ALL':
        default:
            period1 = '2000-01-01'; // Far back
            interval = '1wk'; // Weekly
            break;
    }

    try {
        const queryOptions = { 
            period1: period1, 
            interval: interval,
            includePrePost: range === '1D'
        };
        
        // Use chart for historical data
        const result = await yahooFinance.chart(symbol, queryOptions);
        
        if (!result || !result.quotes || result.quotes.length === 0) {
             return res.json([]);
        }

        // Transform Yahoo data to our format { time, value }
        const chartData = result.quotes
            .filter(q => q.close !== null && q.close !== undefined) // Filter out nulls
            .filter(q => {
                const date = new Date(q.date);
                
                // Exclude weekends and holidays for all ranges
                if (!marketHours.isTradingDay(date)) {
                    return false;
                }

                if (range === '1W') {
                    const hours = date.getHours();
                    const minutes = date.getMinutes();
                    const timeInMinutes = hours * 60 + minutes;
                    // 9:30 AM = 570, 4:00 PM = 960
                    return timeInMinutes >= 570 && timeInMinutes <= 960;
                }
                return true;
            })
            .map(q => ({
                time: q.date.toISOString(),
                value: q.close
            }));

        res.json(chartData);

    } catch (apiErr) {
        console.error("Yahoo Finance History Error:", apiErr.message);
        res.json([]); // Return empty array on error to prevent crash
    }

  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

module.exports = router;
