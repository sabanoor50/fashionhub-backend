const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const { toCSV } = require('../utils/csv');

// CREATE - Add new product
router.post('/', async (req, res) => {
  try {
    const product = new Product(req.body);
    await product.save();
    res.status(201).json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// READ - Get all products
router.get('/', async (req, res) => {
  try {
    const products = await Product.find();
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// EXPORT - Download all products as CSV. Must come before '/:id' so Express
// doesn't treat "export" as an id param.
router.get('/export', async (req, res) => {
  try {
    const products = await Product.find();
    const csv = toCSV(products, [
      { label: 'Name', value: (p) => p.name },
      { label: 'Category', value: (p) => p.category },
      { label: 'Price', value: (p) => p.price },
      { label: 'Discount', value: (p) => p.discount },
      { label: 'Stock', value: (p) => p.stock },
      { label: 'Sizes', value: (p) => (p.sizes || []).join('; ') },
      { label: 'Colors', value: (p) => (p.colors || []).join('; ') },
      { label: 'Rating', value: (p) => p.rating },
      { label: 'Created At', value: (p) => p.createdAt?.toISOString() },
    ]);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="products.csv"');
    res.send(csv);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// READ - Get single product by ID
router.get('/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// UPDATE - Edit product by ID
router.put('/:id', async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE - Remove product by ID
router.delete('/:id', async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json({ message: 'Product deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;