# MedLane London 7 | Engineering walkthrough

This guide connects the course phases to the code and evidence. See START-HERE.txt to run the build, and README.md for data and deployment limits.

## 1. Requirements and acceptance

A visitor in central London has a medicine name but no confirmed stock information. They must identify the exact pack, choose a likely branch and decide how to contact it. A returning customer needs to retrieve a favourite. A staff member needs exclusive control over the inventory of their own branch.

| Scenario | Action | Expected result | Evidence in this release |
|---|---|---|---|
| Exact strength | Type paracetamol 500mg on Home | Two Panadol packs appear with distinct names and pack sizes | screenshots/search.png and U10 |
| No matching product | Search unknown-xyz | Empty results | F05 |
| Location unavailable | Skip location permission and drop a pin | Centre changes without device position | screenshots/full.png |
| No usable schedule | Select a record with no parsed schedule | Unknown hours remain visible | screenshots/full.png |
| Customer returns | Register, save, reload, sign out and sign in in a fresh browser context | Same favourite persists | BROWSER_SMOKE_TEST.txt |
| Non-staff edit | Submit an inventory request as a customer | Access denied | F13 |
| Invalid listing | Send a blank price or unknown product | HTTP 400 or 404 without saving | Empty-price regression and F16 |
| Valid listing | Change price and quantity, then delete and recreate | Search updates and an audit entry records the edit | F17–F19 |
| Duplicate payment attempt | Retry the same order request | A single reservation | V4 idempotence test |
| Abandoned order | Cancel or expire a pending order | Quantity returns to stock | V4 cancellation and expiry tests |

## 2. System and data design

React displays the catalogue and Leaflet map. Express enforces access and input rules. SQLite stores accounts, listings, favourites, reservations and history. Read docs/API.md for method contracts and database/schema.sql for keys, foreign keys and checks.

One pharmacy has many daily schedules and many inventory records. A product can appear in many pharmacies. Inventory uses the pair (pharmacy_id, medicine_id) as its key. This allows each branch to set its own price without duplicating the product description. A favourite uses (user_id, pharmacy_id) and deleting it removes its dependent note. A product references its ingredient and category. A missing opening interval may mean unknown hours. A straight-line distance is a comparison aid, never an estimate of journey duration.

## 3. Implementation walkthrough

Follow client/src/v6/Access.jsx through server/index.js to the user and revoked_tokens tables. Public registration creates customer accounts. The server compares bcrypt password hashes, signs a session token and checks the account on protected requests. Server-side logout revokes the token. For stock edits, PUT /api/owner/inventory/1 with {"price_pence":299,"quantity":8} uses the authenticated staff member's branch. The write and audit record share a transaction.

For the map, inspect client/src/v6/LondonMap.jsx, client/public/map, client/src/v7/visit.js and server/modules/routes.js. For checkout, follow the order endpoints into server/modules. Only sandbox stores accept orders. The database snapshot in database/ is for inspection. server/data/ is the separate writable store created at runtime.

## 4. Testing and review

Run npm test from the project root. The saved run in test-results.txt contains 76 passing automated checks including sixteen named unit cases and 35 F-series functional cases. DATABASE_VALIDATION.txt reports the clean snapshot counts and integrity. BROWSER_SMOKE_TEST.txt records separate Chromium journeys. The widths in pixels refer to browser viewports. These are local checks. Safari, macOS installation, device cameras, load, live pharmacy feeds and external payments were outside the run.

Two older failure cases are explicitly covered. An unknown product ID returns 404 and a blank price returns 400 without mutation. The older file-upload case has no equivalent upload screen in this build. Do not count it as a tested pass. Catalogue-only search prevents seeded inventory from being presented as a verified branch report.

## Presentation preparation

Allow ten minutes for the walkthrough and five minutes for questions. Start the local app before presenting, open a separate browser profile for the owner and rehearse the saved-item round trip. Each member should be able to explain the complete flow. The team in the supplied deck has four members. Confirm any exception to the course's two-person grouping guidance with the instructor.

The package includes AI-assisted edits. Review them in your team, keep the actual repository history and follow the course disclosure rules. This source archive does not supply the class repository URL, evidence of the required commits, or the formal final reports.
