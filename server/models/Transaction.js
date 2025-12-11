const mongoose = require('mongoose');

const TransactionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  symbol: {
    type: String,
    required: true,
    uppercase: true,
  },
  type: {
    type: String,
    enum: ['BUY', 'SELL', 'DEPOSIT', 'WITHDRAW'],
    required: true,
  },
  status: {
    type: String,
    enum: ['EXECUTED', 'QUEUED', 'FAILED', 'CANCELLED'],
    default: 'EXECUTED'
  },
  quantity: {
    type: Number,
    required: true,
  },
  price: {
    type: Number,
    required: true,
  },
  date: {
    type: Date,
    default: Date.now,
  },
  cancelledAt: {
    type: Date
  }
});

module.exports = mongoose.model('Transaction', TransactionSchema);
