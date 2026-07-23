require('dotenv').config();
const express = require('express');
const cors = require('cors');
const Stripe = require('stripe');
const db = require('./db');

const stripe = Stripe(process.env.STRIPE_SECRET_KEY);
const app = express();

app.use(cors());

// --- 1. Create a Checkout session ---
// The frontend calls this when the user clicks "Upgrade to Premium".
// It returns a URL; the frontend should redirect the browser there.
app.post('/create-checkout-session', express.json(), async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: process.env.STRIPE_PRICE_ID, quantity: 1 }],
      success_url: process.env.CLIENT_SUCCESS_URL,
      cancel_url: process.env.CLIENT_CANCEL_URL,
      client_reference_id: userId, // ties this checkout back to your app's user
      metadata: { userId }
    });

    res.json({ url: session.url });
  } catch (err) {
    console.error('Checkout session error:', err);
    res.status(500).json({ error: 'Could not create checkout session' });
  }
});

// --- 2. Webhook: Stripe calls this when payment events happen ---
// IMPORTANT: this route needs the RAW request body to verify Stripe's
// signature, so it uses express.raw() instead of express.json(). Keep this
// route defined with raw parsing — don't apply a global JSON body parser
// before this line, or signature verification will fail.
app.post(
  '/webhook',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    const sig = req.headers['stripe-signature'];
    let event;

    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        sig,
        process.env.STRIPE_WEBHOOK_SECRET
      );
    } catch (err) {
      console.error('Webhook signature verification failed:', err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        const userId = session.client_reference_id || session.metadata?.userId;
        if (userId) {
          await db.setPremium(userId, true, session.customer);
          console.log(`User ${userId} upgraded to premium.`);
        }
        break;
      }
      case 'customer.subscription.deleted':
      case 'customer.subscription.updated': {
        // Handles cancellations and downgrades (e.g. payment failed and
        // Stripe cancelled the subscription after retries).
        const subscription = event.data.object;
        const isActive = subscription.status === 'active' || subscription.status === 'trialing';
        const user = await db.findByStripeCustomer(subscription.customer);
        if (user) {
          await db.setPremium(user.userId, isActive, subscription.customer);
          console.log(`User ${user.userId} premium status set to ${isActive}.`);
        }
        break;
      }
      default:
        // Other event types are ignored, but logging helps during setup.
        console.log(`Unhandled event type: ${event.type}`);
    }

    res.json({ received: true });
  }
);

// --- 3. Check a user's premium status ---
// The frontend calls this on load (and after returning from Checkout) to
// know whether to unlock premium features.
app.get('/premium-status', express.json(), async (req, res) => {
  const { userId } = req.query;
  if (!userId) {
    return res.status(400).json({ error: 'userId query param is required' });
  }
  const user = await db.getUser(userId);
  res.json({ userId: user.userId, isPremium: !!user.isPremium });
});

app.get('/', (req, res) => {
  res.send('FinanceCoach backend is running.');
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`FinanceCoach backend listening on port ${PORT}`));
