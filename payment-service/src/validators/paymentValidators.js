const Joi = require('joi');

// Validation schema for creating a payment
const createPaymentSchema = Joi.object({
  orderId: Joi.string().required().messages({
    'string.empty': 'Order ID is required',
    'any.required': 'Order ID is required'
  }),
  customerId: Joi.string().required().messages({
    'string.empty': 'Customer ID is required',
    'any.required': 'Customer ID is required'
  }),
  amount: Joi.number().positive().required().messages({
    'number.positive': 'Amount must be positive',
    'any.required': 'Amount is required'
  }),
  currency: Joi.string().length(3).uppercase().default('SGD').messages({
    'string.length': 'Currency must be 3 characters',
    'string.uppercase': 'Currency must be uppercase'
  }),
  paymentMethod: Joi.string().valid('card', 'bank_transfer', 'digital_wallet', 'cash').required().messages({
    'any.only': 'Payment method must be one of: card, bank_transfer, digital_wallet, cash',
    'any.required': 'Payment method is required'
  }),
  metadata: Joi.object().pattern(Joi.string(), Joi.string()).optional()
});

// Validation schema for confirming a payment
const confirmPaymentSchema = Joi.object({
  paymentIntentId: Joi.string().required().messages({
    'string.empty': 'Payment intent ID is required',
    'any.required': 'Payment intent ID is required'
  }),
  paymentMethodId: Joi.string().optional()
});

// Validation schema for refunding a payment
const refundPaymentSchema = Joi.object({
  paymentId: Joi.string().required().messages({
    'string.empty': 'Payment ID is required',
    'any.required': 'Payment ID is required'
  }),
  amount: Joi.number().positive().optional().messages({
    'number.positive': 'Refund amount must be positive'
  }),
  reason: Joi.string().valid(
    'duplicate',
    'fraudulent',
    'requested_by_customer'
  ).default('requested_by_customer').messages({
    'any.only': 'Refund reason must be one of: duplicate, fraudulent, requested_by_customer'
  })
});

// Validation schema for payment status update
const updatePaymentStatusSchema = Joi.object({
  status: Joi.string().valid(
    'pending',
    'processing',
    'succeeded',
    'failed',
    'cancelled',
    'refunded'
  ).required().messages({
    'any.only': 'Status must be one of: pending, processing, succeeded, failed, cancelled, refunded',
    'any.required': 'Status is required'
  }),
  failureReason: Joi.string().optional()
});

// Validation schema for querying payments
const queryPaymentsSchema = Joi.object({
  orderId: Joi.string().optional(),
  customerId: Joi.string().optional(),
  status: Joi.string().valid(
    'pending',
    'processing',
    'succeeded',
    'failed',
    'cancelled',
    'refunded'
  ).optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  sortBy: Joi.string().valid('createdAt', 'amount', 'status').default('createdAt'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc')
});

module.exports = {
  createPaymentSchema,
  confirmPaymentSchema,
  refundPaymentSchema,
  updatePaymentStatusSchema,
  queryPaymentsSchema
};
