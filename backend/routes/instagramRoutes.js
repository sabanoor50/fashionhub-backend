const express = require('express');
const router = express.Router();
const Customer = require('../models/Customer');
const Message = require('../models/Message');

const VERIFY_TOKEN = process.env.INSTAGRAM_VERIFY_TOKEN;
const AI_SERVER_URL = process.env.AI_SERVER_URL || 'http://localhost:5001';
const INSTAGRAM_ACCESS_TOKEN = process.env.INSTAGRAM_ACCESS_TOKEN;

// Meta calls this GET request once, to verify your Instagram webhook endpoint
router.get('/instagram/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('✅ Instagram webhook verified successfully');
    res.status(200).send(challenge);
  } else {
    console.log('❌ Instagram webhook verification failed');
    res.sendStatus(403);
  }
});

// Meta sends incoming Instagram DMs here via POST. Uses the Messenger Platform
// "messaging" event shape (entry[].messaging[]), not WhatsApp's "changes" shape.
router.post('/instagram/webhook', (req, res) => {
  res.sendStatus(200); // always acknowledge immediately

  const entry = req.body?.entry?.[0];
  const messagingEvent = entry?.messaging?.[0];
  const message = messagingEvent?.message;

  // Meta also delivers an "echo" webhook event for messages the business account
  // itself just sent via the Send API — skip those or the bot would reply to itself.
  if (!message || message.is_echo) return;

  const senderId = messagingEvent.sender?.id;
  const text = message.text;

  if (!senderId || !text) return;

  console.log('📩 New Instagram DM from', senderId, ':', text);

  handleIncomingMessage({ senderId, text, externalMessageId: message.mid })
    .catch((err) => console.error('❌ Failed to handle incoming Instagram message:', err));
});

async function handleIncomingMessage({ senderId, text, externalMessageId }) {
  const customer = await saveIncomingMessage({ senderId, text, externalMessageId });
  console.log('💾 Instagram message saved to database');

  const aiReply = await getAiReply(text, customer);
  if (!aiReply) return;

  await sendInstagramMessage(senderId, aiReply);

  await Message.create({
    customerId: customer._id,
    from: senderId,
    text: aiReply,
    direction: 'outbound',
    platform: 'instagram'
  });
  console.log('🤖 AI reply sent and saved (Instagram)');
}

async function saveIncomingMessage({ senderId, text, externalMessageId }) {
  let customer = await Customer.findOne({ instagramId: senderId });
  if (!customer) {
    customer = await Customer.create({ instagramId: senderId });
  }

  await Message.create({
    customerId: customer._id,
    from: senderId,
    text,
    direction: 'inbound',
    platform: 'instagram',
    externalMessageId
  });

  return customer;
}

// Shared with webhookRoutes.js's WhatsApp flow: same AI module, same contract
// ({ message, customerId, phone }) — the AI's session/order state is keyed by
// customerId, so it doesn't matter which channel the customer is messaging from.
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

async function sendInstagramMessage(recipientId, text) {
  if (!INSTAGRAM_ACCESS_TOKEN) {
    console.error('❌ Missing INSTAGRAM_ACCESS_TOKEN, cannot send reply');
    return;
  }

  const response = await fetch(`https://graph.facebook.com/v19.0/me/messages?access_token=${INSTAGRAM_ACCESS_TOKEN}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      recipient: { id: recipientId },
      message: { text }
    })
  });

  if (!response.ok) {
    const errBody = await response.text();
    console.error('❌ Instagram send failed:', response.status, errBody);
  }
}

module.exports = router;
