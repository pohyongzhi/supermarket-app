const amqp = require('amqplib');
const logger = require('../utils/logger');

let connection = null;
let channel = null;

const connectRabbitMQ = async () => {
  try {
    const rabbitmqUrl = process.env.RABBITMQ_URL || 'amqp://admin:password@localhost:5672';
    
    if (process.env.MOCK_STRIPE === 'true' || process.env.NODE_ENV === 'development') {
      logger.info('Mock service: Skipping RabbitMQ connection');
      return;
    }
    
    connection = await amqp.connect(rabbitmqUrl);
    channel = await connection.createChannel();

    // Declare exchanges and queues
    await channel.assertExchange('payments', 'topic', { durable: true });
    await channel.assertQueue('payment.processed', { durable: true });
    await channel.assertQueue('payment.failed', { durable: true });
    await channel.assertQueue('payment.refunded', { durable: true });

    await channel.bindQueue('payment.processed', 'payments', 'payment.processed');
    await channel.bindQueue('payment.failed', 'payments', 'payment.failed');
    await channel.bindQueue('payment.refunded', 'payments', 'payment.refunded');

    logger.info('RabbitMQ connected successfully');
  } catch (error) {
    logger.warn('RabbitMQ connection failed (optional for mock service):', error.message);
    if (process.env.MOCK_STRIPE !== 'true' && process.env.NODE_ENV === 'production') {
      throw error;
    }
  }
};

const publishMessage = async (routingKey, message) => {
  try {
    if (!channel) {
      logger.info(`Mock service: Simulating message publish to ${routingKey}:`, message);
      return;
    }

    await channel.publish('payments', routingKey, Buffer.from(JSON.stringify(message)), {
      persistent: true,
      timestamp: Date.now()
    });

    logger.info(`Message published to ${routingKey}:`, message);
  } catch (error) {
    logger.warn('Failed to publish message (simulating for mock service):', error.message);
  }
};

const closeConnection = async () => {
  try {
    if (channel) await channel.close();
    if (connection) await connection.close();
    logger.info('RabbitMQ connection closed');
  } catch (error) {
    logger.error('Error closing RabbitMQ connection:', error);
  }
};

module.exports = { connectRabbitMQ, publishMessage, closeConnection };
