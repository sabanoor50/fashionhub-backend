# FashionHub Backend API Documentation

Base URL (local dev): `http://localhost:5000`

All routes below (except the webhook) are mounted under `/api`. All responses are JSON. Errors are returned as `{ "error": "<message>" }` with a `500` status (or `404` for a missing resource).

---

## Database Design

MongoDB, four collections. Relationships are Mongoose `ObjectId` refs, resolved via `.populate()` where noted in the route docs below.

```
Customer                    Product
─────────────────           ─────────────────
_id                          _id
name                         name (required)
phoneNumber                  category (required)
instagramId                  price (required)
address                      description
orderHistory: [Order]───┐    sizes: [String]
preferences: Object      │    colors: [String]
createdAt / updatedAt    │    stock (default 0)
                         │    images: [String]
                         │    discount (default 0)
                         │    rating (default 0)
                         │    createdAt / updatedAt
                         │           ▲
                         ▼           │
                    Order            │
                    ─────────────────┘
                    _id
                    customerId ──────▶ Customer
                    products: [{ productId ──▶ Product, quantity }]
                    status (default "Pending")
                    paymentStatus (default "Unpaid")
                    trackingNumber
                    createdAt / updatedAt

Message
─────────────────
_id
customerId ──────▶ Customer
from
text
direction (default "inbound")
waMessageId
createdAt / updatedAt
```

**Relationships:**
- `Order.customerId` → `Customer._id` (one customer has many orders). Creating an order also pushes its `_id` onto `Customer.orderHistory`.
- `Order.products[].productId` → `Product._id` (many-to-many via the embedded array; `quantity` lives on the join).
- `Message.customerId` → `Customer._id` (one customer has many messages, both `inbound` and `outbound`, distinguished by `direction`).
- `Product` and `Message` have no direct relationship; products are looked up by name/category from the live catalog when the AI grounds a reply, not by a stored reference.

Model source: `backend/models/Product.js`, `Customer.js`, `Order.js`, `Message.js`.

---

## Products — `/api/products`

Backed by `backend/models/Product.js`. Fields: `name` (required), `category` (required), `price` (required), `description`, `sizes: [String]`, `colors: [String]`, `stock` (default 0), `images: [String]`, `discount` (default 0), `rating` (default 0).

### Create a product
`POST /api/products`

Request body:
```json
{
  "name": "Black Embroidered Maxi",
  "category": "Dresses",
  "price": 4999,
  "description": "Elegant black maxi dress for Eid",
  "sizes": ["S", "M", "L", "XL"],
  "colors": ["Black"],
  "stock": 10
}
```

Response `201`:
```json
{
  "_id": "6a40ff7cc4495f86bf5992e8",
  "name": "Black Embroidered Maxi",
  "category": "Dresses",
  "price": 4999,
  "sizes": ["S", "M", "L", "XL"],
  "colors": ["Black"],
  "stock": 10,
  "discount": 0,
  "rating": 0,
  "createdAt": "2026-06-28T11:03:24.094Z",
  "updatedAt": "2026-06-28T11:03:24.094Z"
}
```

### List all products
`GET /api/products` → `200`, array of product objects.

### Get one product
`GET /api/products/:id` → `200` product object, or `404 { "error": "Product not found" }`.

### Update a product
`PUT /api/products/:id`

Request body: any subset of product fields, e.g. `{ "stock": 5, "discount": 10 }`.

Response `200`: the updated product object.

### Delete a product
`DELETE /api/products/:id` → `200 { "message": "Product deleted successfully" }`.

---

## Customers — `/api/customers`

Backed by `backend/models/Customer.js`. Fields: `name`, `phoneNumber`, `instagramId`, `address`, `orderHistory: [ObjectId]` (ref `Order`), `preferences: Object`.

### Create a customer
`POST /api/customers`

Request body:
```json
{ "name": "Sara Ahmed", "phoneNumber": "03009876543" }
```

Response `201`:
```json
{
  "_id": "6a44da231daef6528f3aa7e5",
  "name": "Sara Ahmed",
  "phoneNumber": "03009876543",
  "orderHistory": [],
  "createdAt": "2026-07-01T09:13:07.019Z",
  "updatedAt": "2026-07-01T09:13:07.019Z"
}
```

### List customers (optionally filter by phone)
`GET /api/customers`
`GET /api/customers?phoneNumber=03009876543` — used internally by the AI module to resolve a WhatsApp sender to a customer record when no `customerId` is known yet.

→ `200`, array of matching customer objects.

### Get one customer
`GET /api/customers/:id` → `200` customer object, or `404 { "error": "Customer not found" }`.

### Update a customer
`PUT /api/customers/:id`

Request body: any subset, e.g. `{ "address": "House 12, Street 5, Lahore" }`.

Response `200`: the updated customer object.

### Delete a customer
`DELETE /api/customers/:id` → `200 { "message": "Customer deleted successfully" }`.

---

## Orders — `/api/orders`

Backed by `backend/models/Order.js`. Fields: `customerId` (ref `Customer`), `products: [{ productId: ref Product, quantity }]`, `status` (default `"Pending"`), `paymentStatus` (default `"Unpaid"`), `trackingNumber`.

Creating an order also pushes the new order's `_id` onto the customer's `orderHistory` array.

### Create an order
`POST /api/orders`

Request body:
```json
{
  "customerId": "6a44da231daef6528f3aa7e5",
  "products": [{ "productId": "6a40ff7cc4495f86bf5992e8", "quantity": 1 }],
  "status": "Pending",
  "paymentStatus": "Unpaid"
}
```

Response `201`:
```json
{
  "_id": "6a4a9bfe25f0e791c04eb313",
  "customerId": "6a44da231daef6528f3aa7e5",
  "products": [{ "productId": "6a40ff7cc4495f86bf5992e8", "quantity": 1 }],
  "status": "Pending",
  "paymentStatus": "Unpaid",
  "createdAt": "2026-07-05T18:01:34.481Z",
  "updatedAt": "2026-07-05T18:01:34.481Z"
}
```

### List orders (optionally filter by customer, newest first)
`GET /api/orders`
`GET /api/orders?customerId=6a44da231daef6528f3aa7e5` — used by the AI module's order-tracking feature to find a customer's most recent order.

Response is populated (`customerId` and `products.productId` expanded) and sorted by `createdAt` descending.

### Get one order
`GET /api/orders/:id` → `200` populated order object, or `404 { "error": "Order not found" }`.

### Update an order (e.g. change status)
`PUT /api/orders/:id`

Request body: any subset, e.g. `{ "status": "Shipped", "trackingNumber": "TCS123456" }`.

Response `200`: the updated order object.

### Delete an order
`DELETE /api/orders/:id` → `200 { "message": "Order deleted successfully" }`.

---

## Messages — `/api/messages`

Backed by `backend/models/Message.js`. Fields: `customerId` (ref `Customer`), `from`, `text`, `direction` (default `"inbound"`), `platform` (`"whatsapp"` | `"instagram"`, default `"whatsapp"`), `externalMessageId` (the WhatsApp `wamid` or Instagram `mid`). Used to log every inbound/outbound message across both channels.

### Create a message
`POST /api/messages`

Request body:
```json
{ "customerId": "6a44da231daef6528f3aa7e5", "from": "03009876543", "text": "Hi, is this in stock?", "direction": "inbound" }
```

Response `201`: the created message object.

### List messages (optionally filter by customer)
`GET /api/messages`
`GET /api/messages?customerId=6a44da231daef6528f3aa7e5`

Response `200`: array of messages, populated with `customerId`, sorted newest first.

### Get one message
`GET /api/messages/:id` → `200` populated message object, or `404 { "error": "Message not found" }`.

### Update a message
`PUT /api/messages/:id` → `200`, updated message object.

### Delete a message
`DELETE /api/messages/:id` → `200 { "message": "Message deleted successfully" }`.

---

## WhatsApp Webhook — `/webhook`

Mounted at the **root** of the server (not under `/api`). Implements the Meta WhatsApp Cloud API webhook contract. See `backend/routes/webhookRoutes.js`.

### Verification handshake
`GET /webhook?hub.mode=subscribe&hub.verify_token=<token>&hub.challenge=<challenge>`

Meta calls this once when you save the webhook config. If `hub.verify_token` matches `WEBHOOK_VERIFY_TOKEN` in `.env`, responds `200` with the raw `hub.challenge` value as the body. Otherwise responds `403`.

### Incoming message
`POST /webhook`

Meta posts the standard WhatsApp Cloud API payload here whenever a customer messages the connected number, e.g.:
```json
{
  "entry": [{
    "changes": [{
      "value": {
        "contacts": [{ "profile": { "name": "Sara Ahmed" } }],
        "messages": [{ "from": "923009876543", "id": "wamid.XXX", "text": { "body": "Hi!" } }]
      }
    }]
  }]
}
```

The route always responds `200` immediately (required by Meta), then asynchronously:
1. Saves/creates the `Customer` by phone number and logs the inbound `Message` (`platform: "whatsapp"`).
2. Calls the AI module (`AI_SERVER_URL/api/process-message`) to get a reply.
3. Sends the reply back to the customer via the Meta Graph API.
4. Logs the outbound `Message`.

No response body is meaningful to the caller beyond the `200` acknowledgment.

---

## Instagram Webhook — `/instagram/webhook`

Mounted at the **root** of the server. Implements the Meta Messenger Platform webhook contract used for Instagram DMs (a different payload shape than WhatsApp's). See `backend/routes/instagramRoutes.js`.

### Verification handshake
`GET /instagram/webhook?hub.mode=subscribe&hub.verify_token=<token>&hub.challenge=<challenge>`

Same handshake pattern as the WhatsApp webhook, but checked against `INSTAGRAM_VERIFY_TOKEN` in `.env` instead of `WEBHOOK_VERIFY_TOKEN`.

### Incoming message
`POST /instagram/webhook`

Meta posts the Messenger Platform `messaging` event shape here, e.g.:
```json
{
  "object": "instagram",
  "entry": [{
    "id": "<IG business account id>",
    "messaging": [{
      "sender": { "id": "<IGSID of the customer>" },
      "recipient": { "id": "<IG business account id>" },
      "message": { "mid": "<message id>", "text": "Hi!" }
    }]
  }]
}
```

The route always responds `200` immediately, then asynchronously:
1. Skips the event entirely if `message.is_echo` is `true` — Meta also delivers a webhook event for messages the business account itself just sent via the Send API, and processing that would make the bot reply to itself.
2. Saves/creates the `Customer` by `instagramId` (the sender's IGSID — Instagram customers have no phone number) and logs the inbound `Message` (`platform: "instagram"`).
3. Calls the **same** AI module endpoint used by WhatsApp (`AI_SERVER_URL/api/process-message`) — the AI's session/order state is keyed by `customerId`, so a customer's order flow works identically regardless of which channel they message from.
4. Sends the reply via `POST https://graph.facebook.com/v19.0/me/messages?access_token=<INSTAGRAM_ACCESS_TOKEN>`.
5. Logs the outbound `Message`.

No response body is meaningful to the caller beyond the `200` acknowledgment.
