const cron = require('node-cron');
const Transaction = require('../models/Transaction');
const User = require('../models/User');
const Portfolio = require('../models/Portfolio');
const YahooFinance = require('yahoo-finance2').default;
const yahooFinance = new YahooFinance({ suppressNotices: ['yahooSurvey', 'ripHistorical'] });

const processQueuedOrders = async () => {
    console.log('Processing queued orders...');
    try {
        const queuedTransactions = await Transaction.find({ status: 'QUEUED' });
        
        if (queuedTransactions.length === 0) {
            console.log('No queued orders found.');
            return;
        }

        // Group by symbol to fetch prices efficiently
        const symbols = [...new Set(queuedTransactions.map(t => t.symbol))];
        const quotes = await Promise.all(symbols.map(sym => yahooFinance.quote(sym).catch(e => null)));
        const priceMap = {};
        quotes.forEach(q => {
            if (q) priceMap[q.symbol] = q.regularMarketPrice;
        });

        for (const tx of queuedTransactions) {
            const currentPrice = priceMap[tx.symbol];
            
            if (!currentPrice) {
                console.log(`Could not fetch price for ${tx.symbol}, skipping...`);
                continue;
            }

            const user = await User.findById(tx.user);
            if (!user) continue;

            if (tx.type === 'BUY') {
                // Recalculate cost based on OPEN price
                const estimatedCost = tx.quantity * tx.price;
                const actualCost = tx.quantity * currentPrice;
                const difference = estimatedCost - actualCost; // Positive = Refund, Negative = Charge more

                // Check if user can afford the difference if price went up
                if (difference < 0 && user.balance < Math.abs(difference)) {
                    // Insufficient funds to cover price increase
                    tx.status = 'FAILED';
                    await tx.save();
                    
                    // Refund the held amount
                    user.balance += estimatedCost;
                    await user.save();
                    
                    console.log(`Failed queued BUY order for ${tx.symbol}: Price increased and insufficient funds`);
                    continue;
                }

                // Execute BUY
                user.balance += difference;
                await user.save();

                // Update Portfolio
                let portfolio = await Portfolio.findOne({ user: user.id, symbol: tx.symbol });
                if (portfolio) {
                    const totalCost = portfolio.quantity * portfolio.averagePrice + actualCost;
                    const totalQuantity = portfolio.quantity + tx.quantity;
                    portfolio.averagePrice = totalCost / totalQuantity;
                    portfolio.quantity = totalQuantity;
                } else {
                    portfolio = new Portfolio({
                        user: user.id,
                        symbol: tx.symbol,
                        quantity: tx.quantity,
                        averagePrice: currentPrice,
                    });
                }
                await portfolio.save();

            } else if (tx.type === 'SELL') {
                // Execute SELL
                const revenue = tx.quantity * currentPrice;
                user.balance += revenue;
                await user.save();
                
                // Portfolio was already updated (shares removed) when queued.
                // We don't need to do anything to portfolio here.
            }

            tx.price = currentPrice; // Update to actual execution price
            tx.status = 'EXECUTED';
            tx.date = Date.now(); // Update execution time
            await tx.save();

            console.log(`Executed queued ${tx.type} order for ${tx.symbol}`);
        }

    } catch (err) {
        console.error('Error processing queued orders:', err);
    }
};

// Schedule task to run at 9:30 AM ET, Monday through Friday
// Cron pattern: Minute Hour DayOfMonth Month DayOfWeek
// Note: node-cron uses server time. If server is not ET, this needs adjustment.
// Assuming server is UTC or we handle timezone. node-cron supports timezone.

const startOrderProcessor = () => {
    cron.schedule('30 9 * * 1-5', processQueuedOrders, {
        scheduled: true,
        timezone: "America/New_York"
    });
    console.log('Order processor scheduled for 9:30 AM ET Mon-Fri');
};

module.exports = startOrderProcessor;
