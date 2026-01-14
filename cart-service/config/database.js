//Database connection
const mongoose = require('mongoose');

const MONGO_URL = process.env.MONGO_URL || 'mongodb://mongo-cart-service:27017/cart';

const connectDatabase = async () => {
  try {
    await mongoose.connect(MONGO_URL);
    console.log('Connected to MongoDB for cart service');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    throw error;
  }
};

module.exports = { connectDatabase };