const express = require('express');
const webhookController = require('../controllers/webhookController');

const router = express.Router();

// Stripe webhook endpoint (raw body required for real Stripe)
router.post('/stripe', express.raw({ type: 'application/json' }), webhookController.handleStripeWebhook);

// Mock webhook endpoint for testing (JSON body)
router.post('/mock', express.json(), webhookController.handleStripeWebhook);

// Test webhook endpoint to simulate different events
router.post('/test/:eventType', express.json(), (req, res) => {
  const { eventType } = req.params;
  const { paymentIntentId, chargeId } = req.body;
  
  const mockEvent = {
    type: eventType,
    data: {
      object: {
        id: paymentIntentId || `pi_mock_${Date.now()}`,
        amount: 2999,
        currency: 'usd',
        status: eventType.includes('succeeded') ? 'succeeded' : 'failed',
        latest_charge: chargeId || `ch_mock_${Date.now()}`,
        last_payment_error: eventType.includes('failed') ? {
          message: 'Your card was declined.',
          type: 'card_error',
          code: 'card_declined'
        } : null
      }
    }
  };

  // Process the mock event
  webhookController.handleStripeWebhook({ body: mockEvent }, res);
});

module.exports = router;
