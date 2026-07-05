const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer'
  },
  from: {
    type: String
  },
  text: {
    type: String
  },
  direction: {
    type: String,
    default: 'inbound'
  },
  waMessageId: {
    type: String
  }
}, { timestamps: true });

module.exports = mongoose.model('Message', messageSchema);
