const express = require('express');
const router = express.Router();
const Message = require('../models/Message');

// CREATE - Add new message
router.post('/', async (req, res) => {
  try {
    const message = new Message(req.body);
    await message.save();
    res.status(201).json(message);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// READ - Get all messages (optionally filter by customerId)
router.get('/', async (req, res) => {
  try {
    const filter = req.query.customerId ? { customerId: req.query.customerId } : {};
    const messages = await Message.find(filter).populate('customerId').sort({ createdAt: -1 });
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// READ - Get single message by ID
router.get('/:id', async (req, res) => {
  try {
    const message = await Message.findById(req.params.id).populate('customerId');
    if (!message) return res.status(404).json({ error: 'Message not found' });
    res.json(message);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// UPDATE - Edit message by ID
router.put('/:id', async (req, res) => {
  try {
    const message = await Message.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!message) return res.status(404).json({ error: 'Message not found' });
    res.json(message);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE - Remove message by ID
router.delete('/:id', async (req, res) => {
  try {
    const message = await Message.findByIdAndDelete(req.params.id);
    if (!message) return res.status(404).json({ error: 'Message not found' });
    res.json({ message: 'Message deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
