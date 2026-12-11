const id = (value) => (typeof value === 'string' ? value : value?.id);
const uuid = (value) =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
const check = (condition) => {
  if (!condition) throw new Error('Provider verification failed');
};
// All amounts and ownership are checked from Stripe's API and the server-created order.
export async function processStripeEvent(event, { stripe, db }, config) {
  check(
    event &&
      event.livemode === (config.livemode === true) &&
      /^evt_[A-Za-z0-9]+$/.test(event.id),
  );
  const currentPrices =
    config.livemode === true || config.testPriceSet === 'current';
  const singleAmount = currentPrices ? 180 : 150;
  const monthlyAmount = currentPrices ? 620 : 580;
  // A narrowly scoped, Stripe-signed, non-payment release probe. It runs only
  // while new sales are closed and cannot create orders or grant access.
  if (
    config.livemode === true &&
    config.billingEnabled === true &&
    config.salesEnabled === false &&
    event.type === 'price.updated' &&
    event.data?.object?.metadata?.almea_release_probe === 'verify-v1' &&
    [config.singlePrice, config.monthlyPrice].includes(event.data.object.id)
  ) {
    const [single, monthly] = await Promise.all([
      stripe.prices.retrieve(config.singlePrice),
      stripe.prices.retrieve(config.monthlyPrice),
    ]);
    for (const [price, priceId, amount] of [
      [single, config.singlePrice, singleAmount],
      [monthly, config.monthlyPrice, monthlyAmount],
    ]) {
      check(
        price.id === priceId &&
          price.livemode === true &&
          price.active === true &&
          price.currency === 'jpy' &&
          price.unit_amount === amount &&
          price.tax_behavior === 'inclusive',
      );
    }
    check(
      !single.recurring &&
        monthly.recurring?.interval === 'month' &&
        monthly.recurring?.interval_count === 1,
    );
    return 'billing_preflight_verified';
  }
  if (
    event.type === 'checkout.session.completed' ||
    event.type === 'checkout.session.async_payment_succeeded'
  ) {
    const session = await stripe.checkout.sessions.retrieve(
      event.data.object.id,
      { expand: ['line_items'] },
    );
    check(session.livemode === (config.livemode === true));
    if (session.mode === 'subscription') return 'ignored';
    check(
      session.mode === 'payment' &&
        session.status === 'complete' &&
        session.payment_status === 'paid',
    );
    const orderId = session.client_reference_id;
    check(uuid(orderId));
    const order = await db.getOrder(orderId);
    check(
      order &&
        order.kind === 'single' &&
        order.stripe_session_id === session.id &&
        order.expected_price_id === config.singlePrice &&
        order.expected_amount === singleAmount &&
        order.currency === 'jpy',
    );
    check(
      session.currency === 'jpy' &&
        session.amount_total === singleAmount &&
        session.line_items?.data?.length === 1 &&
        session.line_items.data[0].quantity === 1 &&
        id(session.line_items.data[0].price) === config.singlePrice,
    );
    const pi = id(session.payment_intent);
    check(/^pi_[A-Za-z0-9]+$/.test(pi || ''));
    return db.applyEvent(event.id, 'single_paid', {
      order_id: orderId,
      payment_intent_id: pi,
    });
  }
  if (event.type === 'invoice.paid') {
    const invoice = await stripe.invoices.retrieve(event.data.object.id);
    const subId = id(
      invoice.parent?.subscription_details?.subscription ||
        invoice.subscription,
    );
    check(
      invoice.livemode === (config.livemode === true) &&
        invoice.status === 'paid' &&
        invoice.currency === 'jpy' &&
        invoice.amount_paid === monthlyAmount &&
        /^sub_[A-Za-z0-9]+$/.test(subId || ''),
    );
    const subscription = await stripe.subscriptions.retrieve(subId);
    const orderId = subscription.metadata?.order_id;
    check(
      subscription.livemode === (config.livemode === true) && uuid(orderId),
    );
    const order = await db.getOrder(orderId);
    check(
      order &&
        order.kind === 'subscription' &&
        order.stripe_session_id &&
        order.expected_price_id === config.monthlyPrice &&
        order.expected_amount === monthlyAmount &&
        order.currency === 'jpy',
    );
    const session = await stripe.checkout.sessions.retrieve(
      order.stripe_session_id,
      { expand: ['line_items'] },
    );
    check(
      session.livemode === (config.livemode === true) &&
        session.mode === 'subscription' &&
        session.status === 'complete' &&
        session.client_reference_id === orderId &&
        id(session.subscription) === subId &&
        session.line_items?.data?.length === 1 &&
        id(session.line_items.data[0].price) === config.monthlyPrice &&
        session.line_items.data[0].quantity === 1,
    );
    // The current Stripe API exposes invoice payments separately; ambiguous or
    // unsupported payment shapes fail closed until reconciled.
    const payments = await stripe.invoicePayments.list({
      invoice: invoice.id,
      status: 'paid',
      limit: 10,
    });
    check(
      !payments.has_more &&
        payments.data?.length === 1 &&
        payments.data[0].livemode === (config.livemode === true) &&
        payments.data[0].status === 'paid' &&
        payments.data[0].amount_paid === monthlyAmount &&
        payments.data[0].currency === 'jpy' &&
        payments.data[0].payment?.type === 'payment_intent',
    );
    const pi = id(payments.data[0].payment.payment_intent);
    const line = invoice.lines?.data?.find(
      (x) =>
        id(x.price || x.pricing?.price_details?.price) === config.monthlyPrice,
    );
    const start = line?.period?.start,
      end = line?.period?.end;
    check(
      /^pi_[A-Za-z0-9]+$/.test(pi || '') &&
        Number.isInteger(start) &&
        Number.isInteger(end) &&
        end > start &&
        /^in_[A-Za-z0-9]+$/.test(invoice.id),
    );
    return db.applyEvent(event.id, 'invoice_paid', {
      order_id: orderId,
      invoice_id: invoice.id,
      subscription_id: subId,
      payment_intent_id: pi,
      starts_at: start,
      ends_at: end,
    });
  }
  if (event.type === 'charge.refunded') {
    const charge = await stripe.charges.retrieve(event.data.object.id);
    const pi = id(charge.payment_intent);
    check(
      charge.livemode === (config.livemode === true) &&
        charge.amount_refunded > 0 &&
        /^pi_[A-Za-z0-9]+$/.test(pi || ''),
    );
    return db.applyEvent(event.id, 'refund', { payment_intent_id: pi });
  }
  // Cancellation and payment failure must not extend paid access. Existing verified
  // periods expire at their recorded end; retries do not create grants.
  return 'ignored';
}
