const mongoose = require('mongoose');
const User = require('./models/User');
const Portfolio = require('./models/Portfolio');
const Transaction = require('./models/Transaction');
const YahooFinance = require('yahoo-finance2').default;
const yahooFinance = new YahooFinance();
const path = require('path');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB Connected...');
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
};

const seed = async () => {
    await connectDB();

    const email = 'investor@demo.com';
    const dateStr = '2025-12-05';

    // 1. Cleanup
    console.log('Cleaning up old data...');
    const existingUser = await User.findOne({ email });
    if (existingUser) {
        await Portfolio.deleteMany({ user: existingUser._id });
        await Transaction.deleteMany({ user: existingUser._id });
        await User.deleteOne({ _id: existingUser._id });
    }

    // 2. Create User
    console.log('Creating Investor Demo user...');
    const user = new User({
        name: 'Investor Demo',
        email: email,
        balance: 100000, // Start with 100k to ensure funds for buys
        isAdmin: false,
        date: new Date('2025-12-05T09:00:00Z') // Created before transactions
    });
    
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash('password123', salt);
    await user.save();

    console.log(`User created: ${user._id}`);

    // Helper to get price
    const getPrice = async (symbol, hour, minute) => {
        // Convert EST hour to UTC (EST is UTC-5)
        const utcHour = hour + 5;
        const d = new Date(Date.UTC(2025, 11, 5, utcHour, minute, 0)); // Month is 0-indexed (11 = Dec)
        
        console.log(`Fetching ${symbol} for ${d.toISOString()}...`);

        const start = new Date(d.getTime() - 30 * 60 * 1000);
        const end = new Date(d.getTime() + 30 * 60 * 1000);

        try {
            const result = await yahooFinance.chart(symbol, {
                period1: start,
                period2: end,
                interval: '5m'
            });
            
            if (!result || !result.quotes || result.quotes.length === 0) {
                console.log(`No quotes found for ${symbol} around ${d.toISOString()}`);
                return null;
            }

            // Find closest
            let closest = result.quotes[0];
            let minDiff = Math.abs(new Date(closest.date).getTime() - d.getTime());

            for (const q of result.quotes) {
                const diff = Math.abs(new Date(q.date).getTime() - d.getTime());
                if (diff < minDiff) {
                    minDiff = diff;
                    closest = q;
                }
            }
            console.log(`Found price for ${symbol}: ${closest.open} at ${closest.date}`);
            return closest.open;
        } catch (e) {
            console.error(e);
            return null;
        }
    };

    // 3. Execute Transactions
    const transactions = [];
    
    // 10:00 AM Deposit $10
    const t1Time = new Date(Date.UTC(2025, 11, 5, 15, 0, 0)); // 10+5 = 15
    transactions.push({
        type: 'DEPOSIT', symbol: 'USD', quantity: 1, price: 10, date: t1Time
    });
    user.balance += 10;

    // 10:30 AM Withdraw $5
    const t2Time = new Date(Date.UTC(2025, 11, 5, 15, 30, 0));
    transactions.push({
        type: 'WITHDRAW', symbol: 'USD', quantity: 1, price: 5, date: t2Time
    });
    user.balance -= 5;

    // 12:00 PM Buy 1 NVDA
    const nvdaPrice1 = await getPrice('NVDA', 12, 0);
    if (nvdaPrice1) {
        const t3Time = new Date(Date.UTC(2025, 11, 5, 17, 0, 0)); // 12+5 = 17
        transactions.push({
            type: 'BUY', symbol: 'NVDA', quantity: 1, price: nvdaPrice1, date: t3Time
        });
        user.balance -= nvdaPrice1;
        await Portfolio.create({ user: user._id, symbol: 'NVDA', quantity: 1, averagePrice: nvdaPrice1 });
    }

    // 1:00 PM Buy 1 IBM
    const ibmPrice1 = await getPrice('IBM', 13, 0);
    if (ibmPrice1) {
        const t4Time = new Date(Date.UTC(2025, 11, 5, 18, 0, 0)); // 13+5 = 18
        transactions.push({
            type: 'BUY', symbol: 'IBM', quantity: 1, price: ibmPrice1, date: t4Time
        });
        user.balance -= ibmPrice1;
        await Portfolio.create({ user: user._id, symbol: 'IBM', quantity: 1, averagePrice: ibmPrice1 });
    }

    // 2:00 PM Buy $50 TSLA
    const tslaPrice = await getPrice('TSLA', 14, 0);
    if (tslaPrice) {
        const t5Time = new Date(Date.UTC(2025, 11, 5, 19, 0, 0)); // 14+5 = 19
        const qty = 50 / tslaPrice;
        transactions.push({
            type: 'BUY', symbol: 'TSLA', quantity: qty, price: tslaPrice, date: t5Time
        });
        user.balance -= 50;
        await Portfolio.create({ user: user._id, symbol: 'TSLA', quantity: qty, averagePrice: tslaPrice });
    }

    // 2:30 PM Sell $20 NVDA
    const nvdaPrice2 = await getPrice('NVDA', 14, 30);
    if (nvdaPrice2) {
        const t6Time = new Date(Date.UTC(2025, 11, 5, 19, 30, 0)); // 14+5 = 19
        const qty = 20 / nvdaPrice2;
        transactions.push({
            type: 'SELL', symbol: 'NVDA', quantity: qty, price: nvdaPrice2, date: t6Time
        });
        user.balance += 20;
        // Update Portfolio
        const p = await Portfolio.findOne({ user: user._id, symbol: 'NVDA' });
        if (p) {
            p.quantity -= qty;
            await p.save();
        }
    }

    // 3:00 PM Sell 0.5 IBM
    const ibmPrice2 = await getPrice('IBM', 15, 0);
    if (ibmPrice2) {
        const t7Time = new Date(Date.UTC(2025, 11, 5, 20, 0, 0)); // 15+5 = 20
        transactions.push({
            type: 'SELL', symbol: 'IBM', quantity: 0.5, price: ibmPrice2, date: t7Time
        });
        user.balance += (0.5 * ibmPrice2);
        // Update Portfolio
        const p = await Portfolio.findOne({ user: user._id, symbol: 'IBM' });
        if (p) {
            p.quantity -= 0.5;
            await p.save();
        }
    }

    // Save Transactions
    for (const t of transactions) {
        await Transaction.create({
            user: user._id,
            symbol: t.symbol,
            type: t.type,
            quantity: t.quantity,
            price: t.price,
            date: t.date,
            status: 'EXECUTED'
        });
    }

    // Save User
    await user.save();
    console.log('Seed complete!');
    process.exit(0);
};

seed();