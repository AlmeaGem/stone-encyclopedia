import test from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import { readProductionConfig } from '../src/production-config.mjs';
import { createHandler } from '../src/handler.mjs';
import { processStripeEvent } from '../src/stripe-events.mjs';
import worker from '../src/production-worker.mjs';
import { specialChapters } from '../src/catalog.mjs';

const env = {
  SPECIAL_STONES_LIVE_SALES_ENABLED: 'true',
  SPECIAL_STONES_FIXED_PRICE_TAX_APPROVED: 'true',
  STRIPE_LIVE_SECRET_KEY: 'sk_live_fixture',
  STRIPE_LIVE_WEBHOOK_SECRET: 'whsec_fixture',
  SUPABASE_LIVE_PROJECT_REF: 'livefixture',
  SUPABASE_APPROVED_LIVE_PROJECT_REF: 'livefixture',
  SUPABASE_LIVE_URL: 'https://livefixture.supabase.co',
  SUPABASE_LIVE_ANON_KEY: 'fixture',
  SUPABASE_LIVE_SERVICE_ROLE_KEY: 'fixture',
  SPECIAL_STONES_LIVE_ORIGIN: 'https://members.example.com',
  SPECIAL_STONES_APPROVED_LIVE_HOST: 'members.example.com',
  SPECIAL_STONES_LIVE_RETURN_URL: 'https://members.example.com/members/',
  STRIPE_LIVE_SINGLE_PRICE_ID: 'price_LiveSingle',
  STRIPE_LIVE_MONTHLY_PRICE_ID: 'price_LiveMonthly',
  SUPABASE_LIVE_PRIVATE_BUCKET: 'special-stones-live-private',
};
test('production is closed by default and refuses sandbox values', async () => {
  assert.equal(
    (await worker.fetch(new Request('https://members.example.com/'), {}))
      .status,
    503,
  );
  for (const bad of [
    { SPECIAL_STONES_LIVE_SALES_ENABLED: 'false' },
    { SPECIAL_STONES_FIXED_PRICE_TAX_APPROVED: 'false' },
    { STRIPE_LIVE_SECRET_KEY: 'sk_test_fixture' },
    {
      SUPABASE_LIVE_PROJECT_REF: 'rsjxnobjrrcxlmxxfqlq',
      SUPABASE_APPROVED_LIVE_PROJECT_REF: 'rsjxnobjrrcxlmxxfqlq',
      SUPABASE_LIVE_URL: 'https://rsjxnobjrrcxlmxxfqlq.supabase.co',
    },
    { STRIPE_LIVE_SINGLE_PRICE_ID: 'price_1UdfnmD1dZuoT6Ah5Q9XqBwO' },
    { SUPABASE_LIVE_PRIVATE_BUCKET: 'special-stones-test-private' },
    {
      SPECIAL_STONES_LIVE_ORIGIN: 'https://test.workers.dev',
      SPECIAL_STONES_APPROVED_LIVE_HOST: 'test.workers.dev',
    },
  ])
    assert.throws(() => readProductionConfig({ ...env, ...bad }));
  const config = readProductionConfig(env);
  assert.equal(config.livemode, true);
  assert.equal(config.bucket, 'special-stones-live-private');
});
test('production accepts restricted live Stripe keys but rejects other key types', () => {
  const restricted = 'rk_live_fixture';
  const config = readProductionConfig({
    ...env,
    STRIPE_LIVE_SECRET_KEY: restricted,
  });
  assert.equal(config.stripeSecret, restricted);
  for (const invalid of [
    'rk_test_fixture',
    'sk_test_fixture',
    'pk_live_fixture',
    'whsec_fixture',
    'sk_org_fixture',
  ]) {
    assert.throws(() =>
      readProductionConfig({ ...env, STRIPE_LIVE_SECRET_KEY: invalid }),
    );
  }
});

test('live event processing rejects test events and test handler rejects live events', async () => {
  const live = readProductionConfig(env);
  const event = {
    id: 'evt_Fixture',
    livemode: false,
    type: 'customer.subscription.updated',
  };
  await assert.rejects(processStripeEvent(event, {}, live));
  await assert.rejects(
    processStripeEvent({ ...event, livemode: true }, {}, {}),
  );
  assert.equal(
    await processStripeEvent({ ...event, livemode: true }, {}, live),
    'ignored',
  );
});
test('live checkout checks live price and session, never accepts sandbox objects', async () => {
  const config = readProductionConfig(env);
  let priceLive = true,
    sessionId = 'cs_live_Fixture';
  const auth = { getUser: async () => ({ id: 'fixture' }) };
  const db = {
    createOrder: async () => {},
    bindSession: async () => {},
    accountSummary: async () => ({
      purchased_articles: [],
      membership_until: null,
      available_articles: ['chapter-one'],
    }),
  };
  const stripe = {
    prices: {
      retrieve: async () => ({
        livemode: priceLive,
        active: true,
        currency: 'jpy',
        unit_amount: 180,
        tax_behavior: 'inclusive',
        recurring: null,
      }),
    },
    checkout: {
      sessions: {
        create: async () => ({
          livemode: true,
          id: sessionId,
          url: 'https://checkout.stripe.com/fixture',
        }),
      },
    },
  };
  const handle = createHandler({ auth, db, stripe }, config);
  const request = () =>
    handle(
      new Request('https://members.example.com/api/checkout', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer fixture',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ kind: 'single', article_id: 'chapter-one' }),
      }),
    );
  assert.equal((await request()).status, 200);
  priceLive = false;
  assert.equal((await request()).status, 503);
  priceLive = true;
  sessionId = 'cs_test_Fixture';
  assert.equal((await request()).status, 503);
});

test('production member shell is separate from dummy and diagnostic UI', async () => {
  const r = await worker.fetch(
    new Request('https://members.example.com/members/'),
    env,
  );
  assert.equal(r.status, 200);
  assert.match(r.headers.get('cache-control'), /no-store/);
  const html = await r.text();
  assert.match(html, /購入記事一覧/);
  assert.doesNotMatch(html, /ダミー素材|テスト決済|未ログインで拒否/);
  const js = await worker.fetch(
    new Request('https://members.example.com/__special-members__/app.js'),
    env,
  );
  assert.equal(js.status, 200);
  const source = await js.text();
  assert.doesNotMatch(source, /innerHTML|localStorage|sessionStorage/);
  assert.doesNotThrow(() => new Function(source));
});

test('live duplicate checks preserve independent single purchases and monthly rights', async () => {
  const config = readProductionConfig(env);
  let summary = {
    purchased_articles: [],
    membership_until: new Date(Date.now() + 3600000).toISOString(),
    available_articles: ['chapter-one'],
  };
  const auth = { getUser: async () => ({ id: 'fixture' }) };
  const db = {
    accountSummary: async () => summary,
    createOrder: async () => {},
    bindSession: async () => {},
  };
  const stripe = {
    prices: {
      retrieve: async () => ({
        livemode: true,
        active: true,
        currency: 'jpy',
        unit_amount: 180,
        tax_behavior: 'inclusive',
        recurring: null,
      }),
    },
    checkout: {
      sessions: {
        create: async () => ({
          livemode: true,
          id: 'cs_live_Fixture',
          url: 'https://checkout.stripe.com/fixture',
        }),
      },
    },
  };
  const handle = createHandler({ auth, db, stripe }, config);
  const call = (body) =>
    handle(
      new Request('https://members.example.com/api/checkout', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer fixture',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      }),
    );
  assert.equal((await call({ kind: 'subscription' })).status, 409);
  assert.equal(
    (await call({ kind: 'single', article_id: 'chapter-one' })).status,
    200,
  );
  summary = { ...summary, purchased_articles: ['chapter-one'] };
  assert.equal(
    (await call({ kind: 'single', article_id: 'chapter-one' })).status,
    409,
  );
});

test('members-only mode requires no Stripe credentials and rejects billing', async () => {
  const e = {
    ...env,
    SPECIAL_STONES_LIVE_MEMBERS_ENABLED: 'true',
    SPECIAL_STONES_LIVE_SALES_ENABLED: 'false',
    SPECIAL_STONES_FIXED_PRICE_TAX_APPROVED: 'false',
  };
  for (const key of [
    'STRIPE_LIVE_SECRET_KEY',
    'STRIPE_LIVE_WEBHOOK_SECRET',
    'STRIPE_LIVE_SINGLE_PRICE_ID',
    'STRIPE_LIVE_MONTHLY_PRICE_ID',
  ])
    delete e[key];
  const c = readProductionConfig(e);
  assert.equal(c.salesEnabled, false);
  assert.equal(c.billingEnabled, false);
  assert.equal(c.stripeSecret, null);
  const html = await worker.fetch(new Request(c.testReturnUrl), e);
  assert.equal(html.status, 200);
  const js = await worker.fetch(
    new Request(c.publicOrigin + '/__special-members__/app.js'),
    e,
  );
  assert.equal(js.status, 200);
  assert.match(await js.text(), /^const ALMEA_SALES_ENABLED = false;/);
  const handle = createHandler({}, c);
  for (const path of [
    '/api/checkout',
    '/api/stripe/webhook',
    '/api/subscription/cancel',
  ])
    assert.equal(
      (await handle(new Request(c.publicOrigin + path, { method: 'POST' })))
        .status,
      503,
    );
  assert.throws(() =>
    readProductionConfig({ ...e, SPECIAL_STONES_LIVE_SALES_ENABLED: 'true' }),
  );
  assert.throws(() =>
    readProductionConfig({
      ...e,
      SUPABASE_LIVE_PROJECT_REF: 'rsjxnobjrrcxlmxxfqlq',
    }),
  );
});
test('existing billing can remain enabled while new checkout is closed', async () => {
  const c = readProductionConfig({
    ...env,
    SPECIAL_STONES_LIVE_MEMBERS_ENABLED: 'true',
    SPECIAL_STONES_LIVE_SALES_ENABLED: 'false',
    SPECIAL_STONES_LIVE_BILLING_ENABLED: 'true',
  });
  assert.equal(c.billingEnabled, true);
  assert.equal(c.salesEnabled, false);
  const h = createHandler({}, c);
  assert.equal(
    (await h(new Request(c.publicOrigin + '/api/checkout', { method: 'POST' })))
      .status,
    503,
  );
  assert.equal(
    (
      await h(
        new Request(c.publicOrigin + '/api/subscription/cancel', {
          method: 'POST',
        }),
      )
    ).status,
    401,
  );
});

test('live catalog permits no undeclared article purchase or private illustration path', async () => {
  const config = readProductionConfig(env);
  let downloads = 0;
  const auth = { getUser: async () => ({ id: 'fixture' }) };
  const db = {
    canView: async () => true,
    accountSummary: async () => ({
      purchased_articles: [],
      membership_until: null,
      available_articles: ['chapter-one'],
    }),
  };
  const h = createHandler(
    {
      auth,
      db,
      storage: {
        download: async () => {
          downloads++;
          return new Blob(['fixture']);
        },
      },
    },
    config,
  );
  const headers = {
    Authorization: 'Bearer fixture',
    'Content-Type': 'application/json',
  };
  const checkout = await h(
    new Request(config.publicOrigin + '/api/checkout', {
      method: 'POST',
      headers,
      body: JSON.stringify({ kind: 'single', article_id: 'not-in-catalog' }),
    }),
  );
  assert.equal(checkout.status, 404);
  assert.equal(
    (
      await h(
        new Request(
          config.publicOrigin + '/api/articles/chapter-one/assets/unknown',
          { headers },
        ),
      )
    ).status,
    404,
  );
  assert.equal(downloads, 0);
  assert.equal(
    (
      await h(
        new Request(
          config.publicOrigin + '/api/articles/chapter-one/assets/sapphire',
          { headers },
        ),
      )
    ).status,
    200,
  );
  assert.equal(downloads, 1);
});

test('production signup requires terms acceptance before calling auth', async () => {
  const config = readProductionConfig({
    ...env,
    SPECIAL_STONES_LIVE_SALES_ENABLED: 'false',
    SPECIAL_STONES_LIVE_MEMBERS_ENABLED: 'true',
  });
  let calls = 0;
  const handle = createHandler(
    {
      auth: {
        signUp: async () => {
          calls++;
          return { session: null };
        },
      },
    },
    config,
  );
  const request = (body) =>
    handle(
      new Request(config.publicOrigin + '/api/auth/signup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: config.publicOrigin,
        },
        body: JSON.stringify({
          email: 'member@example.com',
          password: 'fixture-password',
          browser_session: true,
          ...body,
        }),
      }),
    );
  assert.equal((await request({})).status, 400);
  assert.equal((await request({ terms_accepted: false })).status, 400);
  assert.equal(calls, 0);
  const accepted = await request({ terms_accepted: true });
  assert.equal(accepted.status, 200);
  assert.equal((await accepted.json()).confirmation_required, true);
  assert.equal(calls, 1);
});

test('password recovery requires same origin and valid code; never exposes session', async () => {
  const config = readProductionConfig({
    ...env,
    SPECIAL_STONES_LIVE_SALES_ENABLED: 'false',
    SPECIAL_STONES_LIVE_MEMBERS_ENABLED: 'true',
  });
  let requests = 0,
    completions = 0;
  const handle = createHandler(
    {
      auth: {
        requestPasswordReset: async () => {
          requests++;
          throw Error('unknown email');
        },
        completePasswordReset: async (email, code, password) => {
          completions++;
          assert.equal(code, '12345678');
          assert.equal(password, 'new-fixture-password');
        },
      },
    },
    config,
  );
  const call = (route, body, origin = config.publicOrigin) =>
    handle(
      new Request(config.publicOrigin + '/api/auth/' + route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin },
        body: JSON.stringify(body),
      }),
    );
  const email = 'member@example.com';
  assert.equal(
    (await call('recovery-request', { email }, 'https://other.example')).status,
    403,
  );
  const result = await call('recovery-request', { email });
  assert.deepEqual(await result.json(), { accepted: true });
  assert.equal(requests, 1);
  assert.equal(
    (
      await call('recovery-complete', {
        email,
        code: '123',
        password: 'new-fixture-password',
      })
    ).status,
    400,
  );
  assert.equal(completions, 0);
  const done = await call('recovery-complete', {
    email,
    code: '12345678',
    password: 'new-fixture-password',
  });
  assert.equal(done.status, 200);
  assert.deepEqual(await done.json(), { password_reset: true });
  assert.match(done.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal(completions, 1);
});

test('private supplement follows the same article permission; images remain unchanged', async () => {
  const config = readProductionConfig(env);
  let allowed = false,
    reads = 0,
    downloads = 0;
  const auth = { getUser: async () => ({ id: 'fixture' }) };
  const db = {
    canView: async () => allowed,
    readSupplement: async (uid, id) => {
      assert.equal(uid, 'fixture');
      assert.equal(id, 'chapter-one');
      reads++;
      return 'private supplement';
    },
  };
  const h = createHandler(
    {
      auth,
      db,
      storage: {
        download: async () => {
          downloads++;
          return new Blob(['base article']);
        },
      },
    },
    config,
  );
  const url = config.publicOrigin + '/api/articles/chapter-one',
    headers = { Authorization: 'Bearer fixture' };
  assert.equal((await h(new Request(url))).status, 401);
  assert.equal((await h(new Request(url, { headers }))).status, 403);
  assert.equal(reads, 0);
  assert.equal(downloads, 0);
  allowed = true;
  const full = await h(new Request(url, { headers }));
  assert.equal(full.status, 200);
  assert.equal(await full.text(), 'base article\n\nprivate supplement');
  assert.match(full.headers.get('cache-control'), /no-store/);
  assert.equal(reads, 1);
  const asset = await h(new Request(url + '/assets/sapphire', { headers }));
  assert.equal(await asset.text(), 'base article');
  assert.equal(reads, 1);
});

test('unpublished catalog cannot create live checkout or subscription', async () => {
  const config = readProductionConfig(env);
  let orders = 0,
    priceReads = 0,
    available = [];
  const auth = { getUser: async () => ({ id: 'fixture' }) };
  const db = {
    accountSummary: async () => ({
      purchased_articles: [],
      membership_until: null,
      available_articles: available,
    }),
    createOrder: async () => {
      orders++;
    },
  };
  const stripe = {
    prices: {
      retrieve: async () => {
        priceReads++;
        return {
          livemode: true,
          active: true,
          currency: 'jpy',
          unit_amount: 180,
          tax_behavior: 'unspecified',
          recurring: null,
        };
      },
    },
  };
  const handle = createHandler({ auth, db, stripe }, config);
  const call = (body) =>
    handle(
      new Request(config.publicOrigin + '/api/checkout', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer fixture',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      }),
    );
  assert.equal(
    (await call({ kind: 'single', article_id: 'chapter-one' })).status,
    404,
  );
  assert.equal((await call({ kind: 'subscription' })).status, 404);
  assert.equal(orders, 0);
  assert.equal(priceReads, 0);
  available = ['chapter-one'];
  assert.equal(
    (await call({ kind: 'single', article_id: 'chapter-one' })).status,
    503,
  );
  assert.equal(orders, 0);
  assert.equal(priceReads, 1);
});

test('chapter two database article is readable only after authorization and never downloads storage', async () => {
  const config = readProductionConfig(env);
  let allowed = false,
    reads = 0,
    downloads = 0;
  const auth = { getUser: async () => ({ id: 'fixture' }) };
  const db = {
    canView: async () => allowed,
    readSupplement: async (uid, id) => {
      assert.equal(uid, 'fixture');
      assert.equal(id, 'chapter-two');
      reads++;
      return 'private chapter fixture';
    },
  };
  const h = createHandler(
    {
      auth,
      db,
      storage: {
        download: async () => {
          downloads++;
          throw Error('unexpected storage');
        },
      },
    },
    config,
  );
  const url = config.publicOrigin + '/api/articles/chapter-two',
    headers = { Authorization: 'Bearer fixture' };
  assert.equal((await h(new Request(url))).status, 401);
  assert.equal((await h(new Request(url, { headers }))).status, 403);
  assert.equal(reads, 0);
  allowed = true;
  const result = await h(new Request(url, { headers }));
  assert.equal(result.status, 200);
  assert.equal(await result.text(), 'private chapter fixture');
  assert.match(result.headers.get('cache-control'), /no-store/);
  assert.equal(reads, 1);
  assert.equal(downloads, 0);
  assert.equal(
    (await h(new Request(url + '/assets/unknown', { headers }))).status,
    404,
  );
  assert.equal(downloads, 0);
});

test('all eleven standard chapters require published availability and preserve article identity', async () => {
  const config = readProductionConfig(env);
  const ids = specialChapters.map((c) => c.id);
  assert.equal(ids.length, 11);
  let available = ids;
  let order;
  let checkout;
  const auth = { getUser: async () => ({ id: 'fixture' }) };
  const db = {
    accountSummary: async () => ({
      purchased_articles: [],
      membership_until: null,
      available_articles: available,
    }),
    createOrder: async (value) => {
      order = value;
    },
    bindSession: async () => {},
  };
  const stripe = {
    prices: {
      retrieve: async (id) => ({
        livemode: true,
        active: true,
        currency: 'jpy',
        unit_amount: id === config.singlePrice ? 180 : 620,
        tax_behavior: 'inclusive',
        recurring:
          id === config.singlePrice
            ? null
            : { interval: 'month', interval_count: 1 },
      }),
    },
    checkout: {
      sessions: {
        create: async (value) => {
          checkout = value;
          return {
            livemode: true,
            id: 'cs_live_Fixture',
            url: 'https://checkout.stripe.com/fixture',
          };
        },
      },
    },
  };
  const handle = createHandler({ auth, db, stripe }, config);
  const call = (body) =>
    handle(
      new Request(config.publicOrigin + '/api/checkout', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer fixture',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      }),
    );
  for (const chapter of specialChapters) {
    assert.equal(
      (await call({ kind: 'single', article_id: chapter.id })).status,
      200,
    );
    assert.equal(order.articleId, chapter.id);
    assert.equal(order.amount, 180);
    assert.ok(checkout.custom_text.submit.message.includes(chapter.title));
    assert.ok(checkout.success_url.endsWith('article=' + chapter.id));
  }
  assert.equal((await call({ kind: 'subscription' })).status, 200);
  assert.equal(order.amount, 620);
  assert.match(checkout.custom_text.submit.message, /7,440円/);
  available = [];
  assert.equal(
    (await call({ kind: 'single', article_id: 'chapter-eleven' })).status,
    404,
  );
  assert.equal((await call({ kind: 'subscription' })).status, 404);
  available = [...ids, 'chapter-twelve'];
  assert.equal(
    (await call({ kind: 'single', article_id: 'chapter-twelve' })).status,
    404,
  );
});

test('rejected billing configuration preserves members and closes every billing endpoint', async () => {
  const base = {
    ...env,
    SPECIAL_STONES_LIVE_MEMBERS_ENABLED: 'true',
    SPECIAL_STONES_LIVE_SALES_ENABLED: 'true',
    SPECIAL_STONES_LIVE_BILLING_ENABLED: 'true',
  };
  for (const invalid of [
    { STRIPE_LIVE_SECRET_KEY: '' },
    { STRIPE_LIVE_SECRET_KEY: 'sk_test_fixture' },
    { STRIPE_LIVE_WEBHOOK_SECRET: '' },
    { STRIPE_LIVE_WEBHOOK_SECRET: 'wrong_fixture' },
    { SPECIAL_STONES_FIXED_PRICE_TAX_APPROVED: 'false' },
    { STRIPE_LIVE_SINGLE_PRICE_ID: '' },
  ]) {
    const e = { ...base, ...invalid };
    assert.throws(() => readProductionConfig(e));
    const html = await worker.fetch(
      new Request(e.SPECIAL_STONES_LIVE_RETURN_URL),
      e,
    );
    assert.equal(html.status, 200);
    const js = await worker.fetch(
      new Request(e.SPECIAL_STONES_LIVE_ORIGIN + '/__special-members__/app.js'),
      e,
    );
    assert.match(await js.text(), /^const ALMEA_SALES_ENABLED = false;/);
    for (const path of [
      '/api/checkout',
      '/api/stripe/webhook',
      '/api/subscription/cancel',
    ]) {
      const response = await worker.fetch(
        new Request(e.SPECIAL_STONES_LIVE_ORIGIN + path, { method: 'POST' }),
        e,
      );
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), { error: 'Billing unavailable' });
    }
    for (const path of ['/api/account', '/api/articles/chapter-one']) {
      const response = await worker.fetch(
        new Request(e.SPECIAL_STONES_LIVE_ORIGIN + path),
        e,
      );
      assert.equal(response.status, 401);
    }
  }
  const invalidCore = {
    ...base,
    STRIPE_LIVE_SECRET_KEY: '',
    SUPABASE_LIVE_PROJECT_REF: 'rsjxnobjrrcxlmxxfqlq',
  };
  assert.equal(
    (
      await worker.fetch(
        new Request(invalidCore.SPECIAL_STONES_LIVE_RETURN_URL),
        invalidCore,
      )
    ).status,
    503,
  );
});

test('disabled-billing diagnostic checks configuration without opening checkout or exposing secrets', async () => {
  const e = {
    ...env,
    SPECIAL_STONES_LIVE_MEMBERS_ENABLED: 'true',
    SPECIAL_STONES_LIVE_SALES_ENABLED: 'false',
    SPECIAL_STONES_LIVE_BILLING_ENABLED: 'false',
  };
  const logs = [];
  const info = console.info;
  const error = console.error;
  console.info = (...args) => logs.push(args);
  console.error = (...args) => logs.push(args);
  try {
    const request = (headers = {}) =>
      new Request(e.SPECIAL_STONES_LIVE_ORIGIN + '/api/stripe/webhook', {
        method: 'POST',
        headers,
      });
    const normal = await worker.fetch(request(), e);
    assert.equal(normal.status, 503);
    assert.equal(logs.length, 0);
    const headers = { 'x-almea-billing-preflight': '1' };
    for (const [overrides, code] of [
      [{}, 'CONFIG_VALID'],
      [{ STRIPE_LIVE_SECRET_KEY: '' }, 'STRIPE_KEY_MISSING'],
      [{ STRIPE_LIVE_SECRET_KEY: 'sk_test_not_for_live' }, 'STRIPE_KEY_FORMAT'],
      [{ STRIPE_LIVE_WEBHOOK_SECRET: '' }, 'WEBHOOK_SECRET_MISSING'],
      [{ STRIPE_LIVE_WEBHOOK_SECRET: 'wrong' }, 'WEBHOOK_SECRET_FORMAT'],
    ]) {
      const response = await worker.fetch(request(headers), {
        ...e,
        ...overrides,
      });
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), { error: 'Billing unavailable' });
      assert.deepEqual(logs.pop(), ['ALMEA_BILLING_PREFLIGHT', code]);
    }
    assert.equal(logs.length, 0);
    const signed = await worker.fetch(
      request({ ...headers, 'stripe-signature': 'fixture' }),
      e,
    );
    assert.equal(signed.status, 503);
    assert.equal(logs.length, 0);
  } finally {
    console.info = info;
    console.error = error;
  }
});

test('signed non-payment preflight verifies live prices only while sales are closed', async () => {
  const c = readProductionConfig({
    ...env,
    SPECIAL_STONES_LIVE_MEMBERS_ENABLED: 'true',
    SPECIAL_STONES_LIVE_SALES_ENABLED: 'false',
    SPECIAL_STONES_LIVE_BILLING_ENABLED: 'true',
  });
  const sdk = new Stripe('sk_test_fixture');
  let reads = 0,
    monthlyAmount = 620;
  const stripe = {
    webhooks: sdk.webhooks,
    prices: {
      retrieve: async (id) => {
        reads++;
        const monthly = id === c.monthlyPrice;
        return {
          id,
          livemode: true,
          active: true,
          currency: 'jpy',
          tax_behavior: 'inclusive',
          unit_amount: monthly ? monthlyAmount : 180,
          recurring: monthly ? { interval: 'month', interval_count: 1 } : null,
        };
      },
    },
  };
  const db = new Proxy(
    {},
    {
      get() {
        throw Error('diagnostic must not touch database');
      },
    },
  );
  const handle = createHandler(
    { stripe, db, cryptoProvider: Stripe.createSubtleCryptoProvider() },
    c,
  );
  const event = {
    id: 'evt_ReleaseProbe',
    livemode: true,
    type: 'price.updated',
    data: {
      object: {
        id: c.singlePrice,
        metadata: { almea_release_probe: 'verify-v1' },
      },
    },
  };
  const call = (payload, signed = true, h = handle) => {
    const body = JSON.stringify(payload);
    const headers = { 'Content-Type': 'application/json' };
    if (signed)
      headers['stripe-signature'] = sdk.webhooks.generateTestHeaderString({
        payload: body,
        secret: c.stripeWebhook,
      });
    return h(
      new Request(c.publicOrigin + '/api/stripe/webhook', {
        method: 'POST',
        headers,
        body,
      }),
    );
  };
  assert.equal((await call(event, false)).status, 400);
  assert.equal((await call({ ...event, livemode: false })).status, 400);
  assert.equal(reads, 0);
  const unrelated = {
    ...event,
    data: { object: { id: 'price_Other', metadata: {} } },
  };
  assert.deepEqual(await (await call(unrelated)).json(), { received: true });
  assert.equal(reads, 0);
  const liveSales = createHandler(
    { stripe, db, cryptoProvider: Stripe.createSubtleCryptoProvider() },
    { ...c, salesEnabled: true },
  );
  assert.deepEqual(await (await call(event, true, liveSales)).json(), {
    received: true,
  });
  assert.equal(reads, 0);
  const ok = await call(event);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), {
    received: true,
    billing_preflight: 'verified',
  });
  assert.equal(reads, 2);
  monthlyAmount = 621;
  assert.equal((await call(event)).status, 503);
  assert.equal(reads, 4);
});
