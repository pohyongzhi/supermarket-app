const mongoose = require('mongoose');
const logger = require('../utils/logger');

const MONGO_URL = process.env.MONGO_URL || 'mongodb://mongodb-payment-service:27017/payment';

const connectDatabase = async () => {
  try {
    await mongoose.connect(MONGO_URL);
    logger.info('Connected to MongoDB for payment service');
  } catch (error) {
    logger.error('MongoDB connection error:', error);
    throw error;
  }
};

module.exports = { connectDatabase };
