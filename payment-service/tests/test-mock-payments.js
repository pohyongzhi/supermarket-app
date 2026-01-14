#!/usr/bin/env node

/**
 * Test script for mock payment service
 * This script demonstrates how to use the mock payment service
 */

const axios = require('axios');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3003';

// Helper function to make API calls
async function apiCall(method, endpoint, data = null) {
  try {
    const config = {
      method,
      url: `${BASE_URL}${endpoint}`,
      headers: { 'Content-Type': 'application/json' }
    };
    
    if (data) {
      config.data = data;
    }
    
    const response = await axios(config);
    return response.data;
  } catch (error) {
    console.error(`❌ Error calling ${method} ${endpoint}:`, error.response?.data || error.message);
    throw error;
  }
}

// Test functions
async function testCreatePayment() {
  console.log('\n🧪 Testing: Create Payment');
  const paymentData = {
    orderId: `order_${Date.now()}`,
    customerId: `customer_${Date.now()}`,
    amount: 29.99,
    currency: 'SGD',
    paymentMethod: 'card',
    metadata: {
      test: 'true',
      description: 'Test payment for demo'
    }
  };
  
  const result = await apiCall('POST', '/api/payments', paymentData);
  console.log('✅ Payment created:', result.data);
  return result.data.paymentId;
}

async function testProcessPayment(paymentId) {
  console.log('\n🧪 Testing: Process Payment');
  const result = await apiCall('POST', `/api/payments/${paymentId}/process`, {
    paymentMethodId: 'pm_mock_card_visa'
  });
  console.log('✅ Payment processed:', result.data);
  return result.data;
}

async function testGetPayment(paymentId) {
  console.log('\n🧪 Testing: Get Payment');
  const result = await apiCall('GET', `/api/payments/${paymentId}`);
  console.log('✅ Payment retrieved:', result.data);
  return result.data;
}

async function testRefundPayment(paymentId) {
  console.log('\n🧪 Testing: Refund Payment');
  const result = await apiCall('POST', '/api/payments/refund', {
    paymentId: paymentId.toString(),
    amount: 15.00,
    reason: 'requested_by_customer'
  });
  console.log('✅ Payment refunded:', result.data);
  return result.data;
}

async function testWebhookEvents() {
  console.log('\n🧪 Testing: Mock Webhook Events');
  
  // Test successful payment webhook
  await apiCall('POST', '/api/webhooks/test/payment_intent.succeeded');
  console.log('✅ Simulated successful payment webhook');
  
  // Test failed payment webhook
  await apiCall('POST', '/api/webhooks/test/payment_intent.payment_failed');
  console.log('✅ Simulated failed payment webhook');
  
  // Test dispute webhook
  await apiCall('POST', '/api/webhooks/test/charge.dispute.created');
  console.log('✅ Simulated dispute webhook');
}

async function testHealthCheck() {
  console.log('\n🧪 Testing: Health Check');
  const result = await apiCall('GET', '/health');
  console.log('✅ Health check:', result);
}

async function runTests() {
  console.log('🚀 Starting Mock Payment Service Tests\n');
  
  try {
    // Test health check first
    await testHealthCheck();
    
    // Test payment creation (doesn't require Stripe API)
    const paymentId = await testCreatePayment();
    
    // Test getting payment (doesn't require Stripe API)
    await testGetPayment(paymentId);
    
    // Skip processing and refund in CI environment
    if (process.env.NODE_ENV !== 'test') {
      await testProcessPayment(paymentId);
      await testRefundPayment(paymentId);
      await testWebhookEvents();
    } else {
      console.log('\n⚠️  Skipping Stripe API tests in test environment');
    }
    
    console.log('\n🎉 All tests completed successfully!');
    
  } catch (error) {
    console.error('\n❌ Test failed:', error.message);
    process.exit(1);
  }
}

// Run tests if this script is executed directly
if (require.main === module) {
  runTests();
}

module.exports = {
  testCreatePayment,
  testProcessPayment,
  testGetPayment,
  testRefundPayment,
  testWebhookEvents,
  testHealthCheck
};
