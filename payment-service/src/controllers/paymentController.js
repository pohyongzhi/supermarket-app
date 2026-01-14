const paymentService = require('../services/paymentService');
const { createPaymentSchema, refundPaymentSchema, queryPaymentsSchema } = require('../validators/paymentValidators');
const { stripeClient, createCheckoutSession } = require('../config/stripe');
const logger = require('../utils/logger');
const axios = require('axios');

class PaymentController {
  async createPayment(req, res) {
    try {
      const { error, value } = createPaymentSchema.validate(req.body);
      if (error) {
        return res.status(400).json({
          success: false,
          message: 'Validation error',
          errors: error.details.map(detail => detail.message)
        });
      }

      const payment = await paymentService.createPayment(value);
      
      res.status(201).json({
        success: true,
        message: 'Payment created successfully',
        data: {
          paymentId: payment._id,
          orderId: payment.orderId,
          customerId: payment.customerId,
          amount: payment.amount,
          currency: payment.currency,
          status: payment.status,
          createdAt: payment.createdAt
        }
      });
    } catch (error) {
      logger.error('Error in createPayment controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to create payment',
        error: error.message
      });
    }
  }

  async processPayment(req, res) {
    try {
      const { paymentId } = req.params;
      const { paymentMethodId } = req.body;

      if (!paymentId) {
        return res.status(400).json({
          success: false,
          message: 'Payment ID is required'
        });
      }

      const payment = await paymentService.processPayment(paymentId, paymentMethodId);
      
      res.json({
        success: true,
        message: 'Payment processed successfully',
        data: {
          paymentId: payment._id,
          orderId: payment.orderId,
          status: payment.status,
          stripePaymentIntentId: payment.stripePaymentIntentId,
          processedAt: payment.processedAt
        }
      });
    } catch (error) {
      logger.error('Error in processPayment controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to process payment',
        error: error.message
      });
    }
  }

  async refundPayment(req, res) {
    try {
      const { error, value } = refundPaymentSchema.validate(req.body);
      if (error) {
        return res.status(400).json({
          success: false,
          message: 'Validation error',
          errors: error.details.map(detail => detail.message)
        });
      }

      const payment = await paymentService.refundPayment(
        value.paymentId,
        value.amount,
        value.reason
      );
      
      res.json({
        success: true,
        message: 'Payment refunded successfully',
        data: {
          paymentId: payment._id,
          orderId: payment.orderId,
          refundAmount: payment.refundAmount,
          status: payment.status,
          refundedAt: payment.refundedAt
        }
      });
    } catch (error) {
      logger.error('Error in refundPayment controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to refund payment',
        error: error.message
      });
    }
  }

  async getPaymentById(req, res) {
    try {
      const { paymentId } = req.params;

      if (!paymentId) {
        return res.status(400).json({
          success: false,
          message: 'Payment ID is required'
        });
      }

      const payment = await paymentService.getPaymentById(paymentId);
      
      res.json({
        success: true,
        data: {
          paymentId: payment._id,
          orderId: payment.orderId,
          customerId: payment.customerId,
          amount: payment.amount,
          currency: payment.currency,
          status: payment.status,
          paymentMethod: payment.paymentMethod,
          stripePaymentIntentId: payment.stripePaymentIntentId,
          stripeChargeId: payment.stripeChargeId,
          stripeRefundId: payment.stripeRefundId,
          refundAmount: payment.refundAmount,
          refundReason: payment.refundReason,
          failureReason: payment.failureReason,
          metadata: payment.metadata,
          createdAt: payment.createdAt,
          updatedAt: payment.updatedAt,
          processedAt: payment.processedAt,
          refundedAt: payment.refundedAt
        }
      });
    } catch (error) {
      logger.error('Error in getPaymentById controller:', error);
      if (error.message === 'Payment not found') {
        return res.status(404).json({
          success: false,
          message: 'Payment not found'
        });
      }
      res.status(500).json({
        success: false,
        message: 'Failed to get payment',
        error: error.message
      });
    }
  }

  async getPaymentsByOrderId(req, res) {
    try {
      const { orderId } = req.params;

      if (!orderId) {
        return res.status(400).json({
          success: false,
          message: 'Order ID is required'
        });
      }

      const payments = await paymentService.getPaymentsByOrderId(orderId);
      
      res.json({
        success: true,
        data: payments.map(payment => ({
          paymentId: payment._id,
          orderId: payment.orderId,
          customerId: payment.customerId,
          amount: payment.amount,
          currency: payment.currency,
          status: payment.status,
          paymentMethod: payment.paymentMethod,
          createdAt: payment.createdAt,
          processedAt: payment.processedAt
        }))
      });
    } catch (error) {
      logger.error('Error in getPaymentsByOrderId controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get payments',
        error: error.message
      });
    }
  }

  async getPaymentsByCustomerId(req, res) {
    try {
      const { customerId } = req.params;
      const { page = 1, limit = 10 } = req.query;

      if (!customerId) {
        return res.status(400).json({
          success: false,
          message: 'Customer ID is required'
        });
      }

      const result = await paymentService.getPaymentsByCustomerId(
        customerId,
        parseInt(page),
        parseInt(limit)
      );
      
      res.json({
        success: true,
        data: {
          payments: result.payments.map(payment => ({
            paymentId: payment._id,
            orderId: payment.orderId,
            amount: payment.amount,
            currency: payment.currency,
            status: payment.status,
            paymentMethod: payment.paymentMethod,
            createdAt: payment.createdAt,
            processedAt: payment.processedAt
          })),
          pagination: result.pagination
        }
      });
    } catch (error) {
      logger.error('Error in getPaymentsByCustomerId controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get payments',
        error: error.message
      });
    }
  }

  async queryPayments(req, res) {
    try {
      const { error, value } = queryPaymentsSchema.validate(req.query);
      if (error) {
        return res.status(400).json({
          success: false,
          message: 'Validation error',
          errors: error.details.map(detail => detail.message)
        });
      }

      const result = await paymentService.queryPayments(value);
      
      res.json({
        success: true,
        data: {
          payments: result.payments.map(payment => ({
            paymentId: payment._id,
            orderId: payment.orderId,
            customerId: payment.customerId,
            amount: payment.amount,
            currency: payment.currency,
            status: payment.status,
            paymentMethod: payment.paymentMethod,
            createdAt: payment.createdAt,
            processedAt: payment.processedAt
          })),
          pagination: result.pagination
        }
      });
    } catch (error) {
      logger.error('Error in queryPayments controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to query payments',
        error: error.message
      });
    }
  }

  async createCheckoutSession(req, res) {
    try {
      const { 
        orderId, 
        userId, 
        amount, 
        currency = 'sgd',
        successUrl,
        cancelUrl
      } = req.body;

      if (!orderId || !userId || !amount) {
        return res.status(400).json({
          success: false,
          message: 'Missing required fields: orderId, userId, amount'
        });
      }

      // Create payment record
      const payment = await paymentService.createPayment({
        orderId,
        customerId: userId,
        amount: parseFloat(amount),
        currency,
        paymentMethod: 'card'
      });

      // Create Stripe Checkout Session
      const session = await createCheckoutSession({
        payment_method_types: ['card'],
        line_items: [{
          price_data: {
            currency: currency,
            product_data: {
              name: `Order ${orderId}`,
              description: `Payment for order ${orderId}`
            },
            unit_amount: Math.round(amount * 100) // Convert to cents
          },
          quantity: 1
        }],
        mode: 'payment',
        success_url: successUrl,
        cancel_url: cancelUrl,
        metadata: {
          orderId,
          userId,
          paymentId: payment._id.toString()
        }
      });

      logger.info('Stripe Checkout Session created:', { 
        sessionId: session.id, 
        orderId 
      });

      res.json({
        success: true,
        message: 'Checkout session created',
        data: {
          paymentId: payment._id,
          sessionId: session.id,
          checkoutUrl: session.url
        }
      });

    } catch (error) {
      logger.error('Error creating checkout session:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to create checkout session',
        error: error.message
      });
    }
  }

  // Handle Stripe webhook
  async handleStripeWebhook(req, res) {
    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    let event;

    try {
      event = stripeClient.webhooks.constructEvent(
        req.body,
        sig,
        webhookSecret
      );
    } catch (err) {
      logger.error('Webhook signature verification failed:', err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    // Handle the event
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        const { orderId, userId, paymentId } = session.metadata;

        logger.info('Payment succeeded:', { orderId, paymentId });

        // Update payment status
        await paymentService.updatePaymentStatus(paymentId, 'succeeded');

        // Notify orchestrator
        try {
          await axios.post('http://orchestrator-service:8003/webhook/payment-success', {
            orderId,
            paymentId,
            userId,
            totalAmount: session.amount_total / 100, // Convert from cents
            status: 'succeeded'
          });
        } catch (error) {
          logger.error('Failed to notify orchestrator:', error);
        }
        break;
      }

      case 'checkout.session.expired':
      case 'payment_intent.payment_failed': {
        const failedSession = event.data.object;
        const failedMetadata = failedSession.metadata;

        logger.info('Payment failed/expired:', { orderId: failedMetadata.orderId });

        // Update payment status
        if (failedMetadata.paymentId) {
          await paymentService.updatePaymentStatus(failedMetadata.paymentId, 'failed');
        }

        // Notify orchestrator
        try {
          await axios.post('http://orchestrator-service:8003/webhook/payment-failed', {
            orderId: failedMetadata.orderId,
            userId: failedMetadata.userId,
            paymentId: failedMetadata.paymentId,
            status: 'failed'
          });
        } catch (error) {
          logger.error('Failed to notify orchestrator:', error);
        }
        break;
      }

      default:
        logger.info(`Unhandled event type ${event.type}`);
    }

    res.json({ received: true });
  }

  // Clear all payments (development only)
  async clearAllPayments(req, res) {
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({
        success: false,
        message: 'This endpoint is only available in development'
      });
    }

    try {
      const Payment = require('../models/Payment');
      const result = await Payment.deleteMany({});
      
      res.json({
        success: true,
        message: 'All payments cleared',
        deletedCount: result.deletedCount
      });
    } catch (error) {
      logger.error('Error clearing payments:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to clear payments',
        error: error.message
      });
    }
  }
}

module.exports = new PaymentController();