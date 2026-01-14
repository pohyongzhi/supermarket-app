#!/usr/bin/env node

/**
 * Test script for Stripe integration
 * This script tests the real Stripe API integration
 */

require('dotenv').config();
const { createPaymentIntent, confirmPaymentIntent } = require('../src/config/stripe');

async function testStripeIntegration() {
  console.log('🧪 Testing Stripe Integration...\n');

  try {
    // Test 1: Create Payment Intent
    console.log('1️⃣ Creating payment intent...');
    const paymentIntent = await createPaymentIntent(29.99, 'SGD', {
      test: true,
      orderId: 'test-order-123'
    });
    
    console.log('✅ Payment Intent created:');
    console.log(`   ID: ${paymentIntent.id}`);
    console.log(`   Amount: $${paymentIntent.amount / 100}`);
    console.log(`   Currency: ${paymentIntent.currency}`);
    console.log(`   Status: ${paymentIntent.status}`);
    console.log(`   Client Secret: ${paymentIntent.client_secret.substring(0, 20)}...`);
    console.log('');

    // Test 2: Retrieve Payment Intent
    console.log('2️⃣ Retrieving payment intent...');
    const { retrievePaymentIntent } = require('../src/config/stripe');
    const retrievedIntent = await retrievePaymentIntent(paymentIntent.id);
    
    console.log('✅ Payment Intent retrieved:');
    console.log(`   ID: ${retrievedIntent.id}`);
    console.log(`   Status: ${retrievedIntent.status}`);
    console.log('');

    console.log('🎉 All tests passed! Stripe integration is working correctly.');
    console.log('');
    console.log('📋 Next steps:');
    console.log('1. Start the payment service: docker-compose up --build');
    console.log('2. Test with real API calls using the test card numbers');
    console.log('3. Use 4242424242424242 for successful payments');

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.log('');
    console.log('🔧 Troubleshooting:');
    console.log('1. Make sure you have set up your Stripe API keys:');
    console.log('   ./setup-stripe-keys.sh');
    console.log('2. Check that your .env file contains valid Stripe keys');
    console.log('3. Ensure you have an internet connection');
    process.exit(1);
  }
}

// Run the test
testStripeIntegration();
