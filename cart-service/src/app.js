require('dotenv').config();
const express = require('express');
const cart = require('./cart');
const { connectDatabase } = require('../config/database');

const app = express();
const PORT = process.env.PORT || 8000;

app.use(express.json());

// Initialize MongoDB connection
connectDatabase().catch(err => {
    console.error('Failed to connect to MongoDB:', err);
    process.exit(1);
});

// --- API Endpoints ---

app.get('/', (req, res) => {
    res.status(200).json({
        service: 'cart-service',
        status: 'running',
        version: '1.0.0'
    });
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'ok',
        service: 'cart-service',
        timestamp: new Date().toISOString()
    });
});

// View a user's cart
app.get('/cart/:userId', async (req, res) => {
    try {
        const { userId } = req.params;
        const cartData = await cart.getCart(userId);
        res.status(200).json(cartData);
    } catch (error) { 
        console.error(`Error getting cart for user ${req.params.userId}:`, error);
        res.status(500).json({ error: 'Failed to retrieve cart.' });
    }
});

// Add an item to the cart
app.post('/cart/:userId/items', async (req, res) => {
    try {
        const { userId } = req.params;
        const { itemId, quantity } = req.body;
        if (!itemId || !quantity) {
            return res.status(400).json({ error: 'itemId and quantity are required.' });
        }
        const result = await cart.addItemToCart(userId, itemId, parseInt(quantity, 10));
        
        // Handle validation failures
        if (!result.success) {
            return res.status(400).json(result);
        }
        
        res.status(200).json(result);
    } catch (error) { 
        console.error(`Error adding item to cart for user ${req.params.userId}:`, error);
        res.status(500).json({ error: 'Failed to add item to cart.' });
    }
});

//  Remove a single item
app.delete('/cart/:userId/items/:itemId', async (req, res) => {
    try {
        const { userId, itemId } = req.params;
        const result = await cart.removeItemFromCart(userId, itemId);
        res.status(200).json(result);
    } catch (error) { 
        console.error(`Error removing item from cart for user ${req.params.userId}:`, error);
        res.status(500).json({ error: 'Failed to remove item from cart.' });
    }
});

// Clear the entire cart
app.delete('/cart/:userId', async (req, res) => {
    try {
        const { userId } = req.params;
        const result = await cart.clearCart(userId);
        res.status(200).json(result);
    } catch (error) { 
        console.error(`Error clearing cart for user ${req.params.userId}:`, error);
        res.status(500).json({ error: 'Failed to clear cart.' });
    }
});

// Start the server
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Cart Service listening on port ${PORT}`);
    });
}

module.exports = app;