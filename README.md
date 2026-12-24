# MedLane London 7
## 📸 Website Screenshots

![Home Page](<home page .png>)
![Inventory](<Inventory page .png>)
![Directions & Map](<direction&map page .png>)
![Area Map](<erea's map page .png>)
![Mobile Home](<mobile home page .png>)
![Mobile List](<mobile list page .png>)
![Mobile Map](<mobile map .png>)
![Product Guide](<pip product guid .png>)

A local pharmacy directory and product finder with a separate collection sandbox and branch workspace. See START-HERE.txt for credentials and Mac instructions. Extract the project and run `npm ci && npm start` with Node 22+. Open http://localhost:4000. The included web build works after installing server dependencies. Source edits need `npm run build`. Run `npm test` for isolated unit and integration tests.

## What changed
The header links directly to account access. Sign-in uses a native dialog, with confirmation for new passwords, an optional authenticator challenge and server-checked staff access. The browser uses an HttpOnly session cookie. The server persists account hashes and favourites in server/data/medlane-london-v7.db. A fresh launch seeds this separate file. Previous accounts are not migrated. No email verification or outbound mail service is configured. The QR scanner depends on browser camera support and a verified identifier. Manual code entry works without a camera.

The initial finder uses /api/search?catalogOnly=1 and the OSM directory. It lists nearby pharmacies to contact regardless of their sample inventory. The optional comparison control requests simulated values. Only two example branches handle sandbox reservations. Reference prices are snapshots. Stock, checkout, appointments, notifications and purchase plans have no live external fulfilment. Alerts appear in the app. Staff changes apply to their own branch only. The London basemap uses local tiles. Use the numbered pins, drop an origin, check arrival times or choose Walk, Cycle or Drive for an optional online route. The latter sends both points to FOSSGIS. Set ROUTING_DISABLED=true to disable route requests. See docs/V7.md for data handling and the demo sequence.

## Local accounts and features

Use customer@medlane.demo for saved branches or owner@medlane.demo for the pharmacy admin portal. Both use MedLaneDemo!2026 on a clean installation. Use only locally. Run npm run evidence to reproduce the directory counts and JSON sizes.

- Search by name or active ingredient with strength and unit checks. Inspect pack photos, form, price and same-ingredient candidates.
- Ask Pip for general uses, cautions or pregnancy and breastfeeding topics with source links for each of the 78 packs.
- Filter by radius, recorded telephone number and scheduled arrival. Compare optional simulated prices.
- Save places, watch products, compare a basket, place local test orders and view receipts.
- Manage stock, prices, batches, staff access, collection states and audit history.

## How to review
- client/src/v7 contains Pip, footer configuration, arrival logic and styles. client/src/v6 contains account access, the map and London styling. client/src/main.jsx orchestrates pages. v4 and v5 directories contain shared commerce, staff, search and account features still in use.
- server/index.js handles REST routes and session checks. server/modules covers order, stock and account workflows. database/schema.sql defines constraints and triggers. The database snapshot is for inspection only.
- docs/API.md gives endpoint contracts. docs/COURSE.md connects the four course phases to implemented features and tests. docs/DATA_SOURCES.md records sources and limitations. Earlier design records are historical.
- The Node runtime creates a local signing secret. Do not commit server/data, .env or credentials. This package contains publicly documented sample accounts. Keep it local. For real operations, replace those accounts, onboard licensed operators, obtain current authorised feeds and rights, review privacy and security, configure HTTPS, validate backups and separately approve any payment provider. No live payment integration is enabled.

## Attribution
The client uses React (https://react.dev), Vite (https://vite.dev), Leaflet (https://leafletjs.com), Lucide (https://lucide.dev) and Fraunces and DM Sans (OFL in client/public/fonts). Server dependencies include Express (https://expressjs.com), better-sqlite3 (https://github.com/WiseLibs/better-sqlite3), bcryptjs (https://github.com/dcodeIO/bcrypt.js), jsonwebtoken (https://github.com/auth0/node-jsonwebtoken) and qrcode (https://github.com/soldair/node-qrcode). See package-lock.json for resolved packages. Map data © OpenStreetMap contributors, https://www.openstreetmap.org/copyright. Pack images and observed price sources are documented per product in database/products.json. The home portrait is an AI-generated editorial illustration and does not identify any participating pharmacy or employee. Product images come from the existing sourced catalogue. Commercial rights are not included. AI assistance was used for design, code and review. Team members should review the work and be ready to explain it individually.
