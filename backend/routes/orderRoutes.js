const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const { toCSV } = require('../utils/csv');

// CREATE - Add new order
router.post('/', async (req, res) => {
  try {
    const order = new Order(req.body);
    await order.save();
    if (order.customerId) {
      await Customer.findByIdAndUpdate(order.customerId, { $push: { orderHistory: order._id } });
    }
    res.status(201).json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// READ - Get all orders (optionally filter by customerId, most recent first)
router.get('/', async (req, res) => {
  try {
    const filter = req.query.customerId ? { customerId: req.query.customerId } : {};
    const orders = await Order.find(filter)
      .populate('customerId')
      .populate('products.productId')
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// EXPORT - Download all orders as CSV. Must come before '/:id' so Express
// doesn't treat "export" as an id param.
router.get('/export', async (req, res) => {
  try {
    const orders = await Order.find().populate('customerId').populate('products.productId').sort({ createdAt: -1 });
    const csv = toCSV(orders, [
      { label: 'Order ID', value: (o) => o._id.toString() },
      { label: 'Customer Name', value: (o) => o.customerId?.name || '' },
      { label: 'Customer Phone', value: (o) => o.customerId?.phoneNumber || '' },
      {
        label: 'Products',
        value: (o) => o.products.map((p) => `${p.productId?.name || 'Unknown'} x${p.quantity}`).join('; '),
      },
      {
        label: 'Total (Rs)',
        value: (o) => o.products.reduce((sum, p) => sum + (p.productId?.price || 0) * p.quantity, 0),
      },
      { label: 'Status', value: (o) => o.status },
      { label: 'Payment Status', value: (o) => o.paymentStatus },
      { label: 'Tracking Number', value: (o) => o.trackingNumber || '' },
      { label: 'Created At', value: (o) => o.createdAt?.toISOString() },
    ]);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="orders.csv"');
    res.send(csv);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// READ - Get single order by ID
router.get('/:id', async (req, res) => {
  try {
    const order = await Order.findById(req.params.id).populate('customerId').populate('products.productId');
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// UPDATE - Edit order (e.g. update status)
router.put('/:id', async (req, res) => {
  try {
    const order = await Order.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE - Remove order
router.delete('/:id', async (req, res) => {
  try {
    const order = await Order.findByIdAndDelete(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json({ message: 'Order deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;