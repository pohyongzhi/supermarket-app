const logger = require('../utils/logger');

const isMockMode = process.env.NODE_ENV === 'development' || process.env.MOCK_STRIPE === 'true';

let stripeClient = null;

if (!isMockMode) {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error('STRIPE_SECRET_KEY is required');
  }
  stripeClient = require('stripe')(process.env.STRIPE_SECRET_KEY);
} else {
  logger.info('Mock mode: Using mock Stripe client');
}

const createPaymentIntent = async (amount, currency, metadata = {}) => {
  try {
    if (isMockMode) {
      const mockPaymentIntent = {
        id: `pi_mock_${Date.now()}`,
        amount: Math.round(amount * 100),
        currency: currency.toLowerCase(),
        status: 'requires_payment_method',
        metadata,
        client_secret: `pi_mock_${Date.now()}_secret_mock`
      };
      logger.info('Mock payment intent created:', { id: mockPaymentIntent.id, amount });
      return mockPaymentIntent;
    }

    const paymentIntent = await stripeClient.paymentIntents.create({
      amount: Math.round(amount * 100),
      currency: currency.toLowerCase(),
      metadata,
      automatic_payment_methods: {
        enabled: true,
      },
    });

    logger.info('Payment intent created:', { id: paymentIntent.id, amount });
    return paymentIntent;
  } catch (error) {
    logger.error('Error creating payment intent:', error);
    throw error;
  }
};

const confirmPaymentIntent = async (paymentIntentId, paymentMethodId) => {
  try {
    if (isMockMode) {
      const mockPaymentIntent = {
        id: paymentIntentId,
        status: 'succeeded',
        latest_charge: `ch_mock_${Date.now()}`
      };
      logger.info('Mock payment intent confirmed:', { id: mockPaymentIntent.id, status: mockPaymentIntent.status });
      return mockPaymentIntent;
    }

    const paymentIntent = await stripeClient.paymentIntents.confirm(paymentIntentId, {
      payment_method: paymentMethodId,
    });

    logger.info('Payment intent confirmed:', { id: paymentIntent.id, status: paymentIntent.status });
    return paymentIntent;
  } catch (error) {
    logger.error('Error confirming payment intent:', error);
    throw error;
  }
};

const createRefund = async (chargeId, amount, reason = 'requested_by_customer') => {
  try {
    if (isMockMode) {
      const mockRefund = {
        id: `re_mock_${Date.now()}`,
        amount: Math.round(amount * 100),
        status: 'succeeded',
        reason: reason
      };
      logger.info('Mock refund created:', { id: mockRefund.id, amount });
      return mockRefund;
    }

    const refund = await stripeClient.refunds.create({
      charge: chargeId,
      amount: Math.round(amount * 100),
      reason,
    });

    logger.info('Refund created:', { id: refund.id, amount });
    return refund;
  } catch (error) {
    logger.error('Error creating refund:', error);
    throw error;
  }
};

const retrievePaymentIntent = async (paymentIntentId) => {
  try {
    if (isMockMode) {
      const mockPaymentIntent = {
        id: paymentIntentId,
        status: 'succeeded',
        amount: 2999,
        currency: 'usd'
      };
      logger.info('Mock payment intent retrieved:', { id: mockPaymentIntent.id });
      return mockPaymentIntent;
    }

    const paymentIntent = await stripeClient.paymentIntents.retrieve(paymentIntentId);
    return paymentIntent;
  } catch (error) {
    logger.error('Error retrieving payment intent:', error);
    throw error;
  }
};

const listPaymentMethods = async (customerId) => {
  try {
    if (isMockMode) {
      const mockPaymentMethods = {
        data: [
          {
            id: `pm_mock_${Date.now()}`,
            type: 'card',
            card: {
              brand: 'visa',
              last4: '4242',
              exp_month: 12,
              exp_year: 2025
            }
          }
        ]
      };
      logger.info('Mock payment methods listed:', { customerId });
      return mockPaymentMethods;
    }

    const paymentMethods = await stripeClient.paymentMethods.list({
      customer: customerId,
      type: 'card',
    });
    return paymentMethods;
  } catch (error) {
    logger.error('Error listing payment methods:', error);
    throw error;
  }
};

const createCheckoutSession = async (sessionData) => {
  try {
    if (isMockMode) {
      const mockSession = {
        id: `cs_mock_${Date.now()}`,
        url: `https://checkout.stripe.com/c/pay/cs_test_mock_${Date.now()}`,
        payment_status: 'unpaid',
        metadata: sessionData.metadata || {}
      };
      logger.info('Mock checkout session created:', { id: mockSession.id });
      return mockSession;
    }

    const session = await stripeClient.checkout.sessions.create(sessionData);
    logger.info('Checkout session created:', { id: session.id });
    return session;
  } catch (error) {
    logger.error('Error creating checkout session:', error);
    throw error;
  }
};

module.exports = {
  stripeClient,
  createPaymentIntent,
  confirmPaymentIntent,
  createRefund,
  retrievePaymentIntent,
  listPaymentMethods,
  createCheckoutSession,
};
