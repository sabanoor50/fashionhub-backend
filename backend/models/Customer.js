const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema({
  name: {
    type: String
  },
  phoneNumber: {
    type: String
  },
  instagramId: {
    type: String
  },
  address: {
    type: String
  },
  orderHistory: {
    type: [mongoose.Schema.Types.ObjectId],
    ref: 'Order'
  },
  preferences: {
    type: Object
  }
}, { timestamps: true });

module.exports = mongoose.model('Customer', customerSchema);