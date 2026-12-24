# Test payments and local deployment

## Default payment flow
No payment credentials are needed. Visa and Mastercard are simulated card options; Alipay and WeChat Pay present demonstration QR codes whose payload is a local order reference. The UI never requests or stores card numbers or wallet credentials. No funds transfer. Collection is simulated. The order ledger tracks the chosen method and status independently of browser text.

## Optional Stripe test adapter
Only enable if an authorized business has confirmed its approved use case with Stripe and has the relevant payment methods enabled in test mode. This adapter explicitly rejects live secret keys and live webhook events; it is restricted to non-medicine care orders. The training medicine example can never be passed to the provider. Set environment variables (do not commit them), e.g. source a private copy of .env.example where values are populated. Set STRIPE_TEST_APPROVED=true, STRIPE_SECRET_KEY=sk_test_..., STRIPE_WEBHOOK_SECRET=whsec_..., APP_URL=http://localhost:4000. Register the endpoint /api/v4/payments/webhook in the Stripe test environment or use an authenticated test webhook forwarder. Subscribe to checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, checkout.session.expired. Exact availability depends on account approval, eligibility, currency and payment method. The code uses a hosted payment page and signed webhook, not fake wallet URLs. No live gateway has been connected or tested here.

Provider documentation:
- https://docs.stripe.com/payments/alipay
- https://docs.stripe.com/payments/wechat-pay
- https://docs.stripe.com/webhooks
- https://stripe.com/legal/restricted-businesses

## Deployment blueprint
Node 22 + Express static frontend and API + SQLite on a persistent writable volume. For local container demonstration run docker compose up --build. Docker files are supplied but Docker execution is not verified in the current environment. Default binding is loopback. Before production: licensed UK pharmacy operator and GPhC registration, actual data partner agreements, clinical safety review, payment-provider approval, current UK privacy assessment, data retention policy, HTTPS, secure cookies, secret manager, MFA with recovery, rotation of demo credentials, disable classroom data, persistent DB backup/restore and disaster recovery, appropriate observability, load and penetration tests. Move to PostgreSQL + PostGIS when scale and concurrency demand it; migrate with explicit data mapping and integrity checks. This is not a production pharmacy certification or live deployment.

- https://www.pharmacyregulation.org/ — regulator and distance pharmacy guidance
- https://www.gov.uk/government/organisations/medicines-and-healthcare-products-regulatory-agency — medicine licensing/advertising
- https://www.nhsbsa.nhs.uk/dictionary-medicines-and-devices-dmd — medicines and devices catalogue
