const axios = require('axios');
const Cart = require('../models/Cart');

const INVENTORY_SERVICE_URL = process.env.INVENTORY_SERVICE_URL || 'http://inventory-service:8000';

// Get User's cart
async function getCart(userId) {
    const cart = await Cart.findOne({ userId });
    
    if (!cart || !cart.items || cart.items.length === 0) {
        return { items: [], total: 0 };
    }
    
    const cartItems = [];
    for (const cartItem of cart.items) {
        try {
            const invResponse = await axios.get(
                `${INVENTORY_SERVICE_URL}/items/${cartItem.itemId}`,
                { timeout: 5000 }
            );
            const item = invResponse.data;
            cartItems.push({
                itemId: cartItem.itemId,
                itemName: item.itemName,
                quantity: cartItem.quantity,
                unitPrice: item.price,
                lineTotal: item.price * cartItem.quantity
            });
        } catch (error) {
            console.error(`Failed to fetch item ${cartItem.itemId} from inventory:`, error.message);
            cartItems.push({
                itemId: cartItem.itemId,
                quantity: cartItem.quantity,
                unitPrice: 0,
                lineTotal: 0
            });
        }
    }
    
    const total = cartItems.reduce((sum, item) => sum + item.lineTotal, 0);
    return { items: cartItems, total };
}

// Add item to cart
async function addItemToCart(userId, itemId, quantity) {
    // Validate item exists in inventory and has sufficient stock
    try {
        const inventoryResponse = await axios.get(
            `${INVENTORY_SERVICE_URL}/items/${itemId}`,
            { timeout: 5000 }
        );
        
        const item = inventoryResponse.data;
        const available = item.quantity - (item.reserve || 0);
        
        if (quantity > available) {
            return {
                success: false,
                message: 'Insufficient inventory',
                error: {
                    itemId,
                    itemName: item.itemName,
                    requested: quantity,
                    available: available
                }
            };
        }
        
        // Find or create cart
        let cart = await Cart.findOne({ userId });
        
        if (!cart) {
            cart = new Cart({ userId, items: [] });
        }
        
        // Check if item already exists in cart
        const existingItemIndex = cart.items.findIndex(i => i.itemId === itemId);
        
        if (existingItemIndex >= 0) {
            // Update quantity
            cart.items[existingItemIndex].quantity += quantity;
        } else {
            // Add new item
            cart.items.push({ itemId, quantity });
        }
        
        cart.updatedAt = new Date();
        await cart.save();
        
        return { 
            success: true, 
            message: 'Item added to cart.',
            item: {
                itemId,
                itemName: item.itemName,
                quantity: cart.items.find(i => i.itemId === itemId).quantity,
                unitPrice: item.price,
                available: available
            }
        };
    } catch (error) {
        if (error.response && error.response.status === 404) {
            return {
                success: false,
                message: 'Item not found in inventory',
                error: { itemId }
            };
        }
        if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT' || error.code === 'ENOTFOUND') {
            return {
                success: false,
                message: 'Unable to validate item with inventory service',
                error: { itemId, reason: 'Service unavailable' }
            };
        }
        throw error;
    }
}

// Remove specific item from cart
async function removeItemFromCart(userId, itemId) {
    const cart = await Cart.findOne({ userId });
    
    if (!cart) {
        return { success: true, message: 'Cart not found or already empty.' };
    }
    
    cart.items = cart.items.filter(item => item.itemId !== itemId);
    cart.updatedAt = new Date();
    await cart.save();
    
    return { success: true, message: 'Item removed from cart.' };
}

// Clear entire cart
async function clearCart(userId) {
    const result = await Cart.deleteOne({ userId });
    return { success: true, message: 'Cart cleared.' };
}

module.exports = {
    getCart,
    addItemToCart,
    removeItemFromCart,
    clearCart
};