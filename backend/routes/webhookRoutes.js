const express = require('express');
const router = express.Router();
const Customer = require('../models/Customer');
const Message = require('../models/Message');

const VERIFY_TOKEN = process.env.WEBHOOK_VERIFY_TOKEN;
const AI_SERVER_URL = process.env.AI_SERVER_URL || 'http://localhost:5001';
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN;
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

// Meta calls this GET request once, to verify your webhook endpoint
router.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('✅ Webhook verified successfully');
    res.status(200).send(challenge);
  } else {
    console.log('❌ Webhook verification failed');
    res.sendStatus(403);
  }
});

// Meta sends incoming WhatsApp messages here via POST
router.post('/webhook', (req, res) => {
  res.sendStatus(200); // always acknowledge immediately

  const entry = req.body?.entry?.[0];
  const changes = entry?.changes?.[0];
  const value = changes?.value;
  const message = value?.messages?.[0];

  if (!message) return;

  const from = message.from;
  const text = message.text?.body;
  const contactName = value?.contacts?.[0]?.profile?.name;

  console.log('📩 New message from', from, ':', text);

  handleIncomingMessage({ from, text, contactName, externalMessageId: message.id })
    .catch((err) => console.error('❌ Failed to handle incoming WhatsApp message:', err));
});

async function handleIncomingMessage({ from, text, contactName, externalMessageId }) {
  const customer = await saveIncomingMessage({ from, text, contactName, externalMessageId });
  console.log('💾 Message saved to database');

  const aiReply = await getAiReply(text, customer);
  if (!aiReply) return;

  await sendWhatsAppMessage(from, aiReply);

  await Message.create({
    customerId: customer._id,
    from: WHATSAPP_PHONE_NUMBER_ID,
    text: aiReply,
    direction: 'outbound',
    platform: 'whatsapp'
  });
  console.log('🤖 AI reply sent and saved');
}

async function saveIncomingMessage({ from, text, contactName, externalMessageId }) {
  let customer = await Customer.findOne({ phoneNumber: from });
  if (!customer) {
    customer = await Customer.create({ name: contactName, phoneNumber: from });
  }

  await Message.create({
    customerId: customer._id,
    from,
    text,
    direction: 'inbound',
    platform: 'whatsapp',
    externalMessageId
  });

  return customer;
}

async function getAiReply(text, customer) {
  try {
    const response = await fetch(`${AI_SERVER_URL}/api/process-message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, customerId: customer._id, phone: customer.phoneNumber })
    });
    if (!response.ok) throw new Error(`AI server responded with ${response.status}`);
    const data = await response.json();
    return data.reply;
  } catch (err) {
    console.error('❌ AI server request failed:', err.message);
    return null;
  }
}

async function sendWhatsAppMessage(to, text) {
  if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
    console.error('❌ Missing WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID, cannot send reply');
    return;
  }

  const response = await fetch(`https://graph.facebook.com/v19.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${WHATSAPP_TOKEN}`
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      text: { body: text }
    })
  });

  if (!response.ok) {
    const errBody = await response.text();
    console.error('❌ WhatsApp send failed:', response.status, errBody);
  }
}

module.exports = router;
