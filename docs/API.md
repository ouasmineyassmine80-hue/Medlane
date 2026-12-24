# MedLane REST API v7

Base URL: http://localhost:4000/api. JSON requests and responses. Protected endpoints accept a session cookie or Authorization: Bearer <token>. Customer or owner identity is determined from verified JWT plus DB. Errors: { "error": "message" }. Validation 400, authentication 401, permissions 403, missing 404, duplicate 409, login rate limit 429, unexpected errors 500.

| Method | Path | Request | Response |
|---|---|---|---|
| GET | /health | none | health/version |
| GET | /districts | none | London origins |
| GET | /catalog | none | catalog with joins |
| GET | /categories | none | category rows |
| GET | /pharmacies | lat,lng optional | pharmacy list with calculated hours/distance |
| GET | /pharmacies/:id | pharmacy ID | pharmacy, weekly schedule and inventory |
| GET | /search | q, id, lat,lng optional, catalogOnly=1 omits sample inventory | matching products, in-stock pharmacy rows, equivalent candidates |
| POST | /auth/register | email,password | token,user (201) |
| POST | /auth/login | email,password,optional staff and otp | token,user |
| GET | /auth/me | bearer | current user |
| POST | /auth/logout | bearer | ok; revoke current token |
| GET | /favorites | bearer | array of pharmacy IDs |
| PUT | /favorites/:id | bearer, pharmacy ID | ok |
| DELETE | /favorites/:id | bearer | ok |
| GET | /favorite-notes | bearer | pharmacy ID and note rows |
| PATCH | /favorites/:id | bearer; note (max 200 chars) | ok |
| GET | /watchlist | bearer | saved product targets and current minimum sample prices |
| PUT | /watchlist/:id | bearer; target_pence integer (pence) | ok (create/update) |
| DELETE | /watchlist/:id | bearer; medicine ID | ok |
| GET | /owner/inventory | owner bearer | branch listings |
| PUT | /owner/inventory/:id | owner bearer; price_pence (pence), quantity (integers) | ok (create/update) |
| DELETE | /owner/inventory/:id | owner bearer; medicine ID | ok |
| GET | /owner/profile | owner bearer | branch details and schedule |
| PUT | /owner/profile | owner bearer; name,address,description | ok |
| PUT | /owner/hours | owner bearer; hours:[{weekday,opens,closes}] | ok |
| GET | /owner/audit | owner bearer | newest 100 audit events |

Weekdays 0=Sunday, 6=Saturday. Schedule uses minutes after midnight London local time (Europe/London, GMT/BST); 1440 is end of day. Omitted weekdays in a successfully parsed schedule are closed; missing or complex schedules are unknown. Overnight shifts are not supported. Search defaults to Trafalgar Square; coordinates are never written to customer records. Inventory price is integer GBP pence per labeled pack, quantity is available packs, timestamp UTC ISO-8601.

## V4 routes
Public: GET /api/v4/stores, /api/v4/shop/:slug, /api/v4/checkout/config.
Customer authenticated: GET/POST /api/v4/orders, GET /api/v4/orders/:id, POST /api/v4/orders/:id/payment, /demo-confirm, /cancel. POST /api/v4/pharmacies/:id/claim stores a pending request only.
Order creation JSON: {"pharmacy_id":1,"method":"alipay","request_id":"unique-client-request","items":[{"medicine_id":43,"quantity":1}],"acknowledge":false}. Product IDs must exist and eligibility is server validated. Method: visa, mastercard, alipay, wechat, collect.
Owner: GET /api/v4/owner/summary, /orders, /batches, /exceptions, /branding, /sync, /team, /security. PATCH /api/v4/owner/orders/:id with action ready/collect/cancel; collect needs code. PUT /batches, /exceptions, /branding; delete /batches/:id. POST /import with rows; POST/DELETE /sync-key. Authenticator routes POST /security/setup, /enable, /disable. Integration POST /api/v4/inventory/sync with x-medlane-sync-key and {"rows":[{"medicine_id":1,"price_pence":299,"quantity":20}]}.
All order routes operate on training branches; all amounts integer GBP pence. Stripe test webhook /api/v4/payments/webhook requires raw request body and valid test signature. General authenticated requests accept HttpOnly same-origin cookie or bearer token. No real-money endpoints.
Owner team changes: POST /api/v4/owner/team with new email/password provisions a branch-scoped manager; DELETE /api/v4/owner/team/:id revokes that manager membership. Proprietor-only; no automatic promotion of existing users.

## V5 routes
All use the /api/v5 prefix; authenticated or staff routes enforce access roles.
- GET /products/search?q=... : ranked, paginated product matches; GET /locations?q=... : local location search.
- GET /product/:id/label : internal QR label.
- POST /planner : collection basket comparison (training branches).
- GET/POST/DELETE /alerts : customer alerts.
- GET/POST/PATCH /consultations : scoped request queue.
- GET /owner/analytics, GET /owner/movements, GET /owner/reconcile, GET/POST /owner/suppliers : operations.
- GET /orders/:id/receipt : scoped training receipt.
- Account recovery and password endpoints: see server/modules/v5.js for exact schema and authorization.

## V7 map and comparison

All paths below are public GET requests. Start with /api/search?q=ibuprofen&catalogOnly=1 to identify a product without loading availability.

| Path | Parameters | Response |
|---|---|---|
| /api/v7/places | lat and lng together, optional radius in km, greater than 0 up to 20000 | Distance-ordered place rows with phone, hours, special hours, coordinates and source. No inventory. |
| /api/v7/sample/:id | integer medicine id | simulated flag, medicine_id and positive inventory rows with pharmacy_id, price_pence, quantity, updated_at |
| /api/v7/route/:id | OSM directory branch database id, lat, lng and mode (foot, bike, car) | metres, seconds and line as latitude/longitude pairs |

The first two endpoints use local data. Explicit route requests forward coordinates to FOSSGIS and return Cache-Control no-store. Invalid points or modes give 400, unknown destinations 404, rapid repeats 429 and disabled or failed routing 503. Do not send sensitive origins or use this endpoint for automated route harvesting. Restrict the service to localhost.
