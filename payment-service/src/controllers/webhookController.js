const paymentService = require('../services/paymentService');
const logger = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');

const isMockMode = process.env.NODE_ENV === 'development' || process.env.MOCK_STRIPE === 'true';

class WebhookController {
  async handleStripeWebhook(req, res) {
    let event;

    if (isMockMode) {
      logger.info('Mock: Processing webhook event');
      event = {
        id: `evt_mock_${uuidv4().replace(/-/g, '')}`,
        type: req.body.type || 'payment_intent.succeeded',
        data: {
          object: req.body.object || {
            id: `pi_mock_${uuidv4().replace(/-/g, '')}`,
            amount: 2999,
            currency: 'usd',
            status: 'succeeded',
            latest_charge: `ch_mock_${uuidv4().replace(/-/g, '')}`
          }
        }
      };
    } else {
      const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
      const sig = req.headers['stripe-signature'];
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

      if (!webhookSecret) {
        logger.error('Stripe webhook secret not configured');
        return res.status(500).json({ error: 'Webhook secret not configured' });
      }

      try {
        event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
      } catch (err) {
        logger.error('Webhook signature verification failed:', err.message);
        return res.status(400).json({ error: 'Invalid signature' });
      }
    }

    try {
      switch (event.type) {
        case 'payment_intent.succeeded':
          await this.handlePaymentIntentSucceeded(event.data.object);
          break;
        case 'payment_intent.payment_failed':
          await this.handlePaymentIntentFailed(event.data.object);
          break;
        case 'charge.dispute.created':
          await this.handleChargeDisputeCreated(event.data.object);
          break;
        case 'invoice.payment_succeeded':
          await this.handleInvoicePaymentSucceeded(event.data.object);
          break;
        case 'invoice.payment_failed':
          await this.handleInvoicePaymentFailed(event.data.object);
          break;
        default:
          logger.info(`Unhandled event type: ${event.type}`);
      }

      res.json({ received: true });
    } catch (error) {
      logger.error('Error handling webhook:', error);
      res.status(500).json({ error: 'Webhook handler failed' });
    }
  }

  // Handle successful payment intent
  async handlePaymentIntentSucceeded(paymentIntent) {
    try {
      logger.info('Payment intent succeeded:', paymentIntent.id);

      const payment = await paymentService.getPaymentByStripeIntentId(paymentIntent.id);
      if (!payment) {
        logger.warn('Payment not found for successful payment intent:', paymentIntent.id);
        return;
      }

      // Update payment status
      await paymentService.updatePaymentStatus(
        payment._id,
        'succeeded',
        null
      );

      // Update with charge ID if available
      if (paymentIntent.latest_charge) {
        payment.stripeChargeId = paymentIntent.latest_charge;
        await payment.save();
      }

      logger.info('Payment status updated to succeeded:', payment._id);
    } catch (error) {
      logger.error('Error handling payment intent succeeded:', error);
    }
  }

  // Handle failed payment intent
  async handlePaymentIntentFailed(paymentIntent) {
    try {
      logger.info('Payment intent failed:', paymentIntent.id);

      // Find payment by Stripe payment intent ID
      const payment = await paymentService.getPaymentByStripeIntentId(paymentIntent.id);
      if (!payment) {
        logger.warn('Payment not found for failed payment intent:', paymentIntent.id);
        return;
      }

      // Update payment status
      await paymentService.updatePaymentStatus(
        payment._id,
        'failed',
        paymentIntent.last_payment_error?.message || 'Payment failed'
      );

      logger.info('Payment status updated to failed:', payment._id);
    } catch (error) {
      logger.error('Error handling payment intent failed:', error);
    }
  }

  // Handle charge dispute
  async handleChargeDisputeCreated(dispute) {
    try {
      logger.info('Charge dispute created:', dispute.id);

      const payment = await paymentService.getPaymentByStripeChargeId(dispute.charge);
      if (!payment) {
        logger.warn('Payment not found for dispute:', dispute.charge);
        return;
      }

      // Update payment metadata with dispute information
      payment.metadata.set('dispute_id', dispute.id);
      payment.metadata.set('dispute_reason', dispute.reason);
      payment.metadata.set('dispute_status', dispute.status);
      await payment.save();

      logger.info('Payment updated with dispute information:', payment._id);
    } catch (error) {
      logger.error('Error handling charge dispute:', error);
    }
  }

  // Handle successful invoice payment
  async handleInvoicePaymentSucceeded(invoice) {
    try {
      logger.info('Invoice payment succeeded:', invoice.id);
    } catch (error) {
      logger.error('Error handling invoice payment succeeded:', error);
    }
  }

  // Handle failed invoice payment
  async handleInvoicePaymentFailed(invoice) {
    try {
      logger.info('Invoice payment failed:', invoice.id);
    } catch (error) {
      logger.error('Error handling invoice payment failed:', error);
    }
  }
}

module.exports = new WebhookController();
