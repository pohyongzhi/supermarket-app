const express = require('express');
const paymentController = require('../controllers/paymentController');

const router = express.Router();

// Payment routes
router.post('/', paymentController.createPayment);
router.post('/:paymentId/process', paymentController.processPayment);
router.post('/refund', paymentController.refundPayment);
router.get('/:paymentId', paymentController.getPaymentById);
router.get('/order/:orderId', paymentController.getPaymentsByOrderId);
router.get('/customer/:customerId', paymentController.getPaymentsByCustomerId);
router.get('/', paymentController.queryPayments);

// Stripe Checkout Session routes
router.post('/checkout-session', paymentController.createCheckoutSession);
router.post('/webhook/stripe', express.raw({ type: 'application/json' }), paymentController.handleStripeWebhook);

// Development only - clear all payments
router.delete('/dev/clear', paymentController.clearAllPayments);

module.exports = router;
