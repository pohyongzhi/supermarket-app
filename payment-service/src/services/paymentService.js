const Payment = require('../models/Payment');
const { createPaymentIntent, confirmPaymentIntent, createRefund } = require('../config/stripe');
const { publishMessage } = require('../config/rabbitmq');
const logger = require('../utils/logger');

class PaymentService {
  // Create a new payment
  async createPayment(paymentData) {
    try {
      const payment = new Payment({
        orderId: paymentData.orderId,
        customerId: paymentData.customerId,
        amount: paymentData.amount,
        currency: paymentData.currency || 'SGD',
        paymentMethod: paymentData.paymentMethod,
        metadata: paymentData.metadata || {},
        status: 'pending'
      });

      await payment.save();
      logger.info('Payment created:', { paymentId: payment._id, orderId: payment.orderId });

      return payment;
    } catch (error) {
      logger.error('Error creating payment:', error);
      throw error;
    }
  }

  // Process payment with Stripe
  async processPayment(paymentId, paymentMethodId = null) {
    try {
      const payment = await Payment.findById(paymentId);
      if (!payment) {
        throw new Error('Payment not found');
      }

      if (payment.status !== 'pending') {
        throw new Error(`Payment is already ${payment.status}`);
      }

      // Update status to processing
      payment.status = 'processing';
      await payment.save();

      try {
        // Create Stripe payment intent
        const stripePaymentIntent = await createPaymentIntent(
          payment.amount,
          payment.currency,
          {
            orderId: payment.orderId,
            customerId: payment.customerId,
            paymentId: payment._id.toString()
          }
        );

        // Update payment with Stripe payment intent ID
        payment.stripePaymentIntentId = stripePaymentIntent.id;
        await payment.save();

        // If payment method is provided, confirm the payment
        if (paymentMethodId) {
          const confirmedIntent = await confirmPaymentIntent(
            stripePaymentIntent.id,
            paymentMethodId
          );

          if (confirmedIntent.status === 'succeeded') {
            payment.status = 'succeeded';
            payment.stripeChargeId = confirmedIntent.latest_charge;
            await payment.save();

            // Publish success message
            await publishMessage('payment.processed', {
              paymentId: payment._id,
              orderId: payment.orderId,
              customerId: payment.customerId,
              amount: payment.amount,
              status: 'succeeded',
              timestamp: new Date()
            });
          } else {
            payment.status = 'failed';
            payment.failureReason = 'Payment confirmation failed';
            await payment.save();

            // Publish failure message
            await publishMessage('payment.failed', {
              paymentId: payment._id,
              orderId: payment.orderId,
              customerId: payment.customerId,
              amount: payment.amount,
              status: 'failed',
              reason: 'Payment confirmation failed',
              timestamp: new Date()
            });
          }
        }

        logger.info('Payment processed:', { paymentId: payment._id, status: payment.status });
        return payment;
      } catch (stripeError) {
        payment.status = 'failed';
        payment.failureReason = stripeError.message;
        await payment.save();

        // Publish failure message
        await publishMessage('payment.failed', {
          paymentId: payment._id,
          orderId: payment.orderId,
          customerId: payment.customerId,
          amount: payment.amount,
          status: 'failed',
          reason: stripeError.message,
          timestamp: new Date()
        });

        throw stripeError;
      }
    } catch (error) {
      logger.error('Error processing payment:', error);
      throw error;
    }
  }

  // Refund a payment
  async refundPayment(paymentId, refundAmount = null, reason = 'requested_by_customer') {
    try {
      const payment = await Payment.findById(paymentId);
      if (!payment) {
        throw new Error('Payment not found');
      }

      if (payment.status !== 'succeeded') {
        throw new Error('Only succeeded payments can be refunded');
      }

      if (payment.stripeChargeId) {
        const amountToRefund = refundAmount || payment.amount;
        
        if (amountToRefund > payment.amount) {
          throw new Error('Refund amount cannot exceed payment amount');
        }

        const stripeRefund = await createRefund(
          payment.stripeChargeId,
          amountToRefund,
          reason
        );

        payment.stripeRefundId = stripeRefund.id;
        payment.refundAmount = amountToRefund;
        payment.refundReason = reason;
        payment.status = 'refunded';
        await payment.save();

        // Publish refund message
        await publishMessage('payment.refunded', {
          paymentId: payment._id,
          orderId: payment.orderId,
          customerId: payment.customerId,
          refundAmount: amountToRefund,
          status: 'refunded',
          timestamp: new Date()
        });

        logger.info('Payment refunded:', { paymentId: payment._id, refundAmount: amountToRefund });
        return payment;
      } else {
        throw new Error('No Stripe charge ID found for this payment');
      }
    } catch (error) {
      logger.error('Error refunding payment:', error);
      throw error;
    }
  }

  // Get payment by ID
  async getPaymentById(paymentId) {
    try {
      const payment = await Payment.findById(paymentId);
      if (!payment) {
        throw new Error('Payment not found');
      }
      return payment;
    } catch (error) {
      logger.error('Error getting payment by ID:', error);
      throw error;
    }
  }

  // Get payments by order ID
  async getPaymentsByOrderId(orderId) {
    try {
      const payments = await Payment.find({ orderId }).sort({ createdAt: -1 });
      return payments;
    } catch (error) {
      logger.error('Error getting payments by order ID:', error);
      throw error;
    }
  }

  // Get payments by customer ID
  async getPaymentsByCustomerId(customerId, page = 1, limit = 10) {
    try {
      const skip = (page - 1) * limit;
      const payments = await Payment.find({ customerId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);
      
      const total = await Payment.countDocuments({ customerId });
      
      return {
        payments,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      logger.error('Error getting payments by customer ID:', error);
      throw error;
    }
  }

  // Query payments with filters
  async queryPayments(filters = {}) {
    try {
      const {
        orderId,
        customerId,
        status,
        page = 1,
        limit = 10,
        sortBy = 'createdAt',
        sortOrder = 'desc'
      } = filters;

      const query = {};
      if (orderId) query.orderId = orderId;
      if (customerId) query.customerId = customerId;
      if (status) query.status = status;

      const skip = (page - 1) * limit;
      const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

      const payments = await Payment.find(query)
        .sort(sort)
        .skip(skip)
        .limit(limit);

      const total = await Payment.countDocuments(query);

      return {
        payments,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      logger.error('Error querying payments:', error);
      throw error;
    }
  }

  // Update payment status
  async updatePaymentStatus(paymentId, status, failureReason = null) {
    try {
      const payment = await Payment.findById(paymentId);
      if (!payment) {
        throw new Error('Payment not found');
      }

      payment.status = status;
      if (failureReason) {
        payment.failureReason = failureReason;
      }

      await payment.save();
      logger.info('Payment status updated:', { paymentId: payment._id, status });
      return payment;
    } catch (error) {
      logger.error('Error updating payment status:', error);
      throw error;
    }
  }

  // Get payment by Stripe payment intent ID
  async getPaymentByStripeIntentId(stripePaymentIntentId) {
    try {
      const payment = await Payment.findOne({ stripePaymentIntentId });
      return payment;
    } catch (error) {
      logger.error('Error getting payment by Stripe intent ID:', error);
      throw error;
    }
  }

  // Get payment by Stripe charge ID
  async getPaymentByStripeChargeId(stripeChargeId) {
    try {
      const payment = await Payment.findOne({ stripeChargeId });
      return payment;
    } catch (error) {
      logger.error('Error getting payment by Stripe charge ID:', error);
      throw error;
    }
  }
}

module.exports = new PaymentService();
