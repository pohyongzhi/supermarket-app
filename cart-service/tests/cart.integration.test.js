const request = require('supertest');
const mongoose = require('mongoose');
const Cart = require('../models/Cart');
const app = require('../src/app');

const MONGO_URL = process.env.MONGO_URL || 'mongodb://mongo:27017/cart_test';

// Connect to MongoDB before all tests
beforeAll(async () => {
  await mongoose.connect(MONGO_URL);
});

// Clear the Cart collection before each test for isolation
beforeEach(async () => {
  await Cart.deleteMany({});
});

// Close MongoDB connection after all tests
afterAll(async () => {
  await mongoose.connection.close();
});

describe('Cart Service API', () => {

  // Test 1: Health Check
  it('should return 200 for the health check', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toEqual(200);
    expect(res.body.status).toEqual('ok');
  });

  // Test 2: Add an item and then view the cart
  it('should add an item to the cart and allow viewing it', async () => {
    const userId = 'user123';
    const item = { itemId: 'apple-1', quantity: 2 };

    // Add the item
    const postRes = await request(app)
      .post(`/cart/${userId}/items`)
      .send(item);
    
    expect(postRes.statusCode).toEqual(200);
    expect(postRes.body.success).toBe(true);

    // View the cart to verify
    const getRes = await request(app).get(`/cart/${userId}`);
    
    expect(getRes.statusCode).toEqual(200);
    // Cart returns an object with 'items' array and 'total'
    expect(getRes.body).toHaveProperty('items');
    expect(getRes.body).toHaveProperty('total');
    expect(getRes.body.items).toBeInstanceOf(Array);
    expect(getRes.body.items).toHaveLength(1);
    expect(getRes.body.items[0]).toMatchObject({
      itemId: 'apple-1',
      quantity: 2,
      itemName: 'Test Item',
      unitPrice: 10.99
    });
    expect(getRes.body.total).toEqual(21.98); // 2 * 10.99
  });
});