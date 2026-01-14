const express = require('express');
const logger = require('../utils/logger');

const router = express.Router();

// Health check endpoint
router.get('/', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'payment-service',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// Detailed health check
router.get('/detailed', async (req, res) => {
  const healthCheck = {
    status: 'healthy',
    service: 'payment-service',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    checks: {
      database: 'unknown',
      rabbitmq: 'unknown'
    }
  };

  try {
    // Check in-memory database (always healthy for mock service)
    healthCheck.checks.database = 'healthy';

    // Check RabbitMQ connection (optional for mock service)
    healthCheck.checks.rabbitmq = 'healthy'; // Mock service doesn't require RabbitMQ

    const overallStatus = Object.values(healthCheck.checks).every(status => status === 'healthy') ? 'healthy' : 'unhealthy';
    healthCheck.status = overallStatus;

    const statusCode = overallStatus === 'healthy' ? 200 : 503;
    res.status(statusCode).json(healthCheck);
  } catch (error) {
    logger.error('Health check failed:', error);
    healthCheck.status = 'unhealthy';
    healthCheck.error = error.message;
    res.status(503).json(healthCheck);
  }
});

// Readiness probe
router.get('/ready', (req, res) => {
  const isReady = true; // In-memory database is always ready
  const statusCode = 200;
  
  res.status(statusCode).json({
    ready: isReady,
    database: 'in-memory'
  });
});

// Liveness probe
router.get('/live', (req, res) => {
  res.json({
    alive: true,
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
