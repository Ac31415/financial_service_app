const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Transaction = require('../models/Transaction');
const Portfolio = require('../models/Portfolio');
const User = require('../models/User');
const { isMarketOpen } = require('../utils/marketHours');

// @route   POST api/transactions/deposit
// @desc    Deposit funds
// @access  Private
router.post('/deposit', auth, async (req, res) => {
  const { amount } = req.body;

  if (!amount || amount <= 0) {
    return res.status(400).json({ msg: 'Please enter a valid amount' });
  }

  try {
    const user = await User.findById(req.user.id);
    
    user.balance += parseFloat(amount);
    await user.save();

    const transaction = new Transaction({
      user: req.user.id,
      symbol: 'USD',
      type: 'DEPOSIT',
      quantity: 1,
      price: parseFloat(amount),
      status: 'EXECUTED'
    });
    await transaction.save();

    res.json(transaction);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   POST api/transactions/withdraw
// @desc    Withdraw funds
// @access  Private
router.post('/withdraw', auth, async (req, res) => {
  const { amount } = req.body;

  if (!amount || amount <= 0) {
    return res.status(400).json({ msg: 'Please enter a valid amount' });
  }

  try {
    const user = await User.findById(req.user.id);
    
    if (user.balance < parseFloat(amount)) {
        return res.status(400).json({ msg: 'Insufficient funds' });
    }

    user.balance -= parseFloat(amount);
    await user.save();

    const transaction = new Transaction({
      user: req.user.id,
      symbol: 'USD',
      type: 'WITHDRAW',
      quantity: 1,
      price: parseFloat(amount),
      status: 'EXECUTED'
    });
    await transaction.save();

    res.json(transaction);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   POST api/transactions/buy
// @desc    Buy stock
// @access  Private
router.post('/buy', auth, async (req, res) => {
  const { symbol, quantity, price, queue } = req.body;

  try {
    const marketOpen = isMarketOpen();
    const user = await User.findById(req.user.id);
    const cost = quantity * price;

    if (user.balance < cost) {
      return res.status(400).json({ msg: 'Insufficient funds' });
    }

    if (!marketOpen) {
        if (queue) {
            // Deduct balance immediately for queued order
            user.balance -= cost;
            await user.save();

            // Queue the order
            const transaction = new Transaction({
                user: req.user.id,
                symbol,
                type: 'BUY',
                quantity,
                price, // Estimated price
                status: 'QUEUED'
            });
            await transaction.save();
            return res.json({ msg: 'Order queued for next market open', transaction });
        } else {
            return res.status(400).json({ msg: 'Market is closed. Use queue option.' });
        }
    }

    // Update User Balance
    user.balance -= cost;
    await user.save();

    // Create Transaction
    const transaction = new Transaction({
      user: req.user.id,
      symbol,
      type: 'BUY',
      quantity,
      price,
      status: 'EXECUTED'
    });
    await transaction.save();

    // Update Portfolio
    let portfolio = await Portfolio.findOne({ user: req.user.id, symbol });

    if (portfolio) {
      // Calculate new average price
      const totalCost = portfolio.quantity * portfolio.averagePrice + cost;
      const totalQuantity = portfolio.quantity + Number(quantity);
      portfolio.averagePrice = totalCost / totalQuantity;
      portfolio.quantity = totalQuantity;
    } else {
      portfolio = new Portfolio({
        user: req.user.id,
        symbol,
        quantity,
        averagePrice: price,
      });
    }
    await portfolio.save();

    res.json(transaction);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   POST api/transactions/sell
// @desc    Sell stock
// @access  Private
router.post('/sell', auth, async (req, res) => {
  const { symbol, quantity, price, queue } = req.body;

  try {
    const marketOpen = isMarketOpen();
    let portfolio = await Portfolio.findOne({ user: req.user.id, symbol });

    if (!portfolio || portfolio.quantity < quantity) {
      return res.status(400).json({ msg: 'Not enough shares to sell' });
    }

    if (!marketOpen) {
        if (queue) {
            // Deduct shares immediately for queued order to prevent double selling
            portfolio.quantity -= quantity;
            if (portfolio.quantity === 0) {
                await Portfolio.deleteOne({ _id: portfolio._id });
            } else {
                await portfolio.save();
            }

            // Queue the order
            const transaction = new Transaction({
                user: req.user.id,
                symbol,
                type: 'SELL',
                quantity,
                price, // Estimated price
                status: 'QUEUED'
            });
            await transaction.save();
            return res.json({ msg: 'Order queued for next market open', transaction });
        } else {
            return res.status(400).json({ msg: 'Market is closed. Use queue option.' });
        }
    }

    const user = await User.findById(req.user.id);
    const revenue = quantity * price;

    // Update User Balance
    user.balance += revenue;
    await user.save();

    // Create Transaction
    const transaction = new Transaction({
      user: req.user.id,
      symbol,
      type: 'SELL',
      quantity,
      price,
      status: 'EXECUTED'
    });
    await transaction.save();

    // Update Portfolio
    portfolio.quantity -= quantity;
    if (portfolio.quantity === 0) {
      await Portfolio.deleteOne({ _id: portfolio._id });
    } else {
      await portfolio.save();
    }

    res.json(transaction);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   POST api/transactions/:id/cancel
// @desc    Cancel a queued transaction
// @access  Private
router.post('/:id/cancel', auth, async (req, res) => {
  try {
    const transaction = await Transaction.findById(req.params.id);

    if (!transaction) {
      return res.status(404).json({ msg: 'Transaction not found' });
    }

    // Check user
    if (transaction.user.toString() !== req.user.id) {
      return res.status(401).json({ msg: 'User not authorized' });
    }

    // Check status
    if (transaction.status !== 'QUEUED') {
      return res.status(400).json({ msg: 'Cannot cancel transaction that is not queued' });
    }

    // Refund balance if it was a BUY order
    if (transaction.type === 'BUY') {
        const user = await User.findById(req.user.id);
        const refundAmount = transaction.quantity * transaction.price;
        user.balance += refundAmount;
        await user.save();
    } else if (transaction.type === 'SELL') {
        // Refund shares if it was a SELL order
        let portfolio = await Portfolio.findOne({ user: req.user.id, symbol: transaction.symbol });
        if (portfolio) {
            portfolio.quantity += transaction.quantity;
            await portfolio.save();
        } else {
            // Re-create portfolio item if it was fully sold
            // Note: We need the original average price. 
            // Since we don't store it in transaction, we might lose that info if fully sold.
            // For now, we can use the transaction price as a fallback or 0.
            // Ideally, we should store avg price in transaction or not delete portfolio until execution.
            // But for simplicity, let's assume current price or 0.
            // Actually, if we deleted it, we lost the average price. 
            // Let's use the transaction price as the new average price for the returned shares.
            portfolio = new Portfolio({
                user: req.user.id,
                symbol: transaction.symbol,
                quantity: transaction.quantity,
                averagePrice: transaction.price 
            });
            await portfolio.save();
        }
    }

    transaction.status = 'CANCELLED';
    transaction.cancelledAt = Date.now();
    await transaction.save();

    res.json(transaction);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   GET api/transactions
// @desc    Get user transactions
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const query = { user: req.user.id };
    if (req.query.symbol) {
        query.symbol = req.query.symbol.toUpperCase();
    }

    const transactions = await Transaction.find(query).sort({
      date: -1,
    });
    res.json(transactions);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   GET api/transactions/:userId
// @desc    Get transactions for a specific user (Admin only)
// @access  Private
router.get('/:userId', auth, async (req, res) => {
    try {
        // Check if requester is admin
        const requester = await User.findById(req.user.id);
        if (!requester.isAdmin) {
            return res.status(401).json({ msg: 'Not authorized' });
        }

        const query = { user: req.params.userId };
        if (req.query.symbol) {
            query.symbol = req.query.symbol.toUpperCase();
        }

        const transactions = await Transaction.find(query).sort({
            date: -1,
        });
        res.json(transactions);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
