const express = require('express');
const router = express.Router();
const Customer = require('../models/Customer');
const { toCSV } = require('../utils/csv');

// CREATE - Add new customer
router.post('/', async (req, res) => {
  try {
    const customer = new Customer(req.body);
    await customer.save();
    res.status(201).json(customer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// READ - Get all customers (optionally filter by phoneNumber)
router.get('/', async (req, res) => {
  try {
    const filter = req.query.phoneNumber ? { phoneNumber: req.query.phoneNumber } : {};
    const customers = await Customer.find(filter);
    res.json(customers);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// EXPORT - Download all customers as CSV. Must come before '/:id' so Express
// doesn't treat "export" as an id param.
router.get('/export', async (req, res) => {
  try {
    const customers = await Customer.find();
    const csv = toCSV(customers, [
      { label: 'Name', value: (c) => c.name },
      { label: 'Phone Number', value: (c) => c.phoneNumber },
      { label: 'Instagram ID', value: (c) => c.instagramId },
      { label: 'Address', value: (c) => c.address },
      { label: 'Orders Count', value: (c) => (c.orderHistory || []).length },
      { label: 'Created At', value: (c) => c.createdAt?.toISOString() },
    ]);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="customers.csv"');
    res.send(csv);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// READ - Get single customer by ID
router.get('/:id', async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    res.json(customer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// UPDATE - Edit customer by ID
router.put('/:id', async (req, res) => {
  try {
    const customer = await Customer.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    res.json(customer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE - Remove customer by ID
router.delete('/:id', async (req, res) => {
  try {
    const customer = await Customer.findByIdAndDelete(req.params.id);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    res.json({ message: 'Customer deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;