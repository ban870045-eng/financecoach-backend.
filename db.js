// db.js
//
// Talks to the `user_billing` table in Supabase using the service_role key,
// which bypasses Row Level Security — that's intentional and safe here
// because this code only ever runs on your server, never in the browser.
// Never ship the service_role key to the frontend; only the anon key
// belongs in client-side code.

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function getUser(userId) {
  const { data, error } = await supabase
    .from('user_billing')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    console.error('getUser error:', error.message);
    return { userId, isPremium: false, stripeCustomerId: null };
  }
  if (!data) {
    return { userId, isPremium: false, stripeCustomerId: null };
  }
  return { userId: data.user_id, isPremium: data.is_premium, stripeCustomerId: data.stripe_customer_id };
}

async function setPremium(userId, isPremium, stripeCustomerId) {
  const { data, error } = await supabase
    .from('user_billing')
    .upsert({
      user_id: userId,
      is_premium: isPremium,
      stripe_customer_id: stripeCustomerId || null,
      updated_at: new Date().toISOString()
    })
    .select()
    .single();

  if (error) {
    console.error('setPremium error:', error.message);
    return null;
  }
  return { userId: data.user_id, isPremium: data.is_premium, stripeCustomerId: data.stripe_customer_id };
}

async function findByStripeCustomer(stripeCustomerId) {
  const { data, error } = await supabase
    .from('user_billing')
    .select('*')
    .eq('stripe_customer_id', stripeCustomerId)
    .maybeSingle();

  if (error || !data) return null;
  return { userId: data.user_id, isPremium: data.is_premium, stripeCustomerId: data.stripe_customer_id };
}

module.exports = { getUser, setPremium, findByStripeCustomer };
