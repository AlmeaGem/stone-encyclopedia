import { readProductionConfig } from './production-config.mjs';
import { createAdapters } from './adapters.mjs';
import { createHandler } from './handler.mjs';
import { productionHtml, productionScript } from './production-screen.mjs';
import { specialChapters } from './catalog.mjs';

// Report only fixed diagnostic codes; never log credential values or requests.
const billingConfigErrors = new Map([
  ['Tax configuration approval required', 'TAX_APPROVAL_REQUIRED'],
  ['Missing STRIPE_LIVE_SECRET_KEY', 'STRIPE_KEY_MISSING'],
  ['Live Stripe key required', 'STRIPE_KEY_FORMAT'],
  ['Missing STRIPE_LIVE_WEBHOOK_SECRET', 'WEBHOOK_SECRET_MISSING'],
  ['Webhook secret required', 'WEBHOOK_SECRET_FORMAT'],
  ['Missing STRIPE_LIVE_SINGLE_PRICE_ID', 'SINGLE_PRICE_MISSING'],
  ['Missing STRIPE_LIVE_MONTHLY_PRICE_ID', 'MONTHLY_PRICE_MISSING'],
  ['Independent live prices required', 'PRICE_CONFIGURATION_INVALID'],
]);

function readRequestConfig(env) {
  try {
    return readProductionConfig(env);
  } catch (error) {
    const code = billingConfigErrors.get(error?.message);
    if (!code || env.SPECIAL_STONES_LIVE_MEMBERS_ENABLED !== 'true')
      throw error;
    // Keep existing member access independent of a rejected billing setup.
    // Revalidate every non-billing setting; do not weaken authorization.
    const config = readProductionConfig({
      ...env,
      SPECIAL_STONES_LIVE_SALES_ENABLED: 'false',
      SPECIAL_STONES_LIVE_BILLING_ENABLED: 'false',
    });
    console.error('ALMEA_BILLING_CONFIG_REJECTED', code);
    return config;
  }
}

// A deliberately requested local configuration check, with no Stripe calls.
function logBillingPreflight(env) {
  try {
    readProductionConfig({
      ...env,
      SPECIAL_STONES_LIVE_SALES_ENABLED: 'false',
      SPECIAL_STONES_LIVE_BILLING_ENABLED: 'true',
    });
    console.info('ALMEA_BILLING_PREFLIGHT', 'CONFIG_VALID');
  } catch (error) {
    console.error(
      'ALMEA_BILLING_PREFLIGHT',
      billingConfigErrors.get(error?.message) || 'CORE_CONFIG_INVALID',
    );
  }
}

// Production member interface. Private content is never embedded in the HTML.
export default {
  async fetch(request, env) {
    try {
      const config = readRequestConfig(env);
      if (new URL(request.url).origin !== config.publicOrigin)
        return new Response('Not found', {
          status: 404,
          headers: { 'Cache-Control': 'no-store' },
        });
      const path = new URL(request.url).pathname;
      // Only log a fixed code for the explicit unsigned diagnostic probe.
      // The existing disabled-billing response is unchanged.
      if (
        !config.billingEnabled &&
        env.SPECIAL_STONES_LIVE_BILLING_ENABLED !== 'true' &&
        path === '/api/stripe/webhook' &&
        request.method === 'POST' &&
        !request.headers.has('stripe-signature') &&
        request.headers.get('x-almea-billing-preflight') === '1'
      )
        logBillingPreflight(env);
      if (
        request.method === 'GET' &&
        (path === new URL(config.testReturnUrl).pathname ||
          path === '/__special-members__/app.js')
      ) {
        const js = path === '/__special-members__/app.js';
        return new Response(
          js
            ? 'const ALMEA_SALES_ENABLED = ' +
                JSON.stringify(config.salesEnabled) +
                ';\nconst ALMEA_CHAPTERS = ' +
                JSON.stringify(
                  specialChapters.map(
                    ({
                      id,
                      title,
                      description,
                      illustrations,
                      cover,
                      width,
                      height,
                      number,
                    }) => ({
                      id,
                      title,
                      description,
                      illustrations,
                      cover,
                      width,
                      height,
                      number,
                    }),
                  ),
                ) +
                ';\n' +
                productionScript
            : productionHtml,
          {
            headers: {
              'Content-Type': js
                ? 'text/javascript; charset=utf-8'
                : 'text/html; charset=utf-8',
              'Cache-Control': 'private, no-store',
              'X-Content-Type-Options': 'nosniff',
              'Referrer-Policy': 'no-referrer',
              'X-Frame-Options': 'DENY',
              'Content-Security-Policy':
                "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
            },
          },
        );
      }
      if (!path.startsWith('/api/'))
        return new Response('Not found', {
          status: 404,
          headers: { 'Cache-Control': 'no-store' },
        });
      return await createHandler(createAdapters(config), config)(request);
    } catch {
      console.error('ALMEA_WORKER_REQUEST_FAILED');
      return new Response('Service unavailable', {
        status: 503,
        headers: {
          'Cache-Control': 'no-store',
          'Content-Type': 'text/plain; charset=utf-8',
        },
      });
    }
  },
};
