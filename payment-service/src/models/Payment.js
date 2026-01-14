const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  orderId: { type: String, required: true, index: true },
  customerId: { type: String, required: true, index: true },
  amount: { type: Number, required: true },
  currency: { type: String, default: 'SGD' },
  status: { 
    type: String, 
    enum: ['pending', 'processing', 'succeeded', 'failed', 'refunded'],
    default: 'pending',
    index: true
  },
  paymentMethod: { type: String, required: true },
  stripePaymentIntentId: { type: String },
  stripeChargeId: { type: String },
  stripeRefundId: { type: String },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  failureReason: { type: String },
  refundAmount: { type: Number, default: 0 },
  refundReason: { type: String },
  processedAt: { type: Date },
  refundedAt: { type: Date }
}, { 
  timestamps: true 
});

paymentSchema.index({ createdAt: -1 });
paymentSchema.index({ orderId: 1, createdAt: -1 });
paymentSchema.index({ customerId: 1, createdAt: -1 });

paymentSchema.virtual('formattedAmount').get(function() {
  return (this.amount / 100).toFixed(2);
});

paymentSchema.pre('save', function(next) {
  if (this.status === 'succeeded' && !this.processedAt) {
    this.processedAt = new Date();
  }
  if (this.status === 'refunded' && !this.refundedAt) {
    this.refundedAt = new Date();
  }
  next();
});

module.exports = mongoose.model('Payment', paymentSchema);
