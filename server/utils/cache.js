const NodeCache = require('node-cache');

// Standard TTL of 60 seconds, check for expired keys every 120 seconds
const cache = new NodeCache({ stdTTL: 60, checkperiod: 120 });

module.exports = cache;