# MedLane London V5 — implementation and release notes
## Purpose
A locally runnable academic prototype and white-label pharmacy discovery blueprint. The operational workflows use simulated data; mapped businesses are not participating pharmacies.

## Implemented
| Area | V5 change |
| --- | --- |
| Search | Ranked exact, prefix, ingredient/brand, alias, typo and documented identifier matching; paginated catalogue API |
| Geolocation | Offline OSM map, local address/postcode lookup, search current map area, selected result and external directions; straight-line distance |
| Data provenance | Existing 78 genuine retailer packshots, product URLs, references; 1,234 mapped real locations and two fictional training stores; no fabricated GTINs |
| Comparison | Product/pack matching, price/distance/opening-hours filters, freshness labels and formulation matches; never automatic clinical substitution |
| Customer planning | Compare a list of up to ten distinct packs across fictional collection branches, with explicit missing items and calculated price |
| Stock alerts | Authenticated opt-in alerts, restock transition detection, acknowledgement/delete; in-app only |
| Code lookup | Internal product labels, exact documented GTIN/dm+d support, camera feature detection and manual fallback; internal QR labels are not commercial barcodes |
| Appointments | Customer request and branch-scoped owner confirmation/complete/cancel queue; no real clinical consultation |
| Commerce | Existing sandbox checkout, inventory reservation and collection workflow, downloadable training receipt, expiry sweep |
| Business operations | Stock movement audit, reconciliation, supplier purchase-plan drafts, appointment queue; existing owner roles and inventory editor |
| Analytics | Actual demo collection history aggregated by day; 7-day moving mean only with enough observed days; separately marked illustration |
| Security | Existing authentication, branch access and MFA; hashed one-time recovery codes, session version invalidation and password change |
| Design | Search-first original navy/green visual identity, responsive layout, mobile navigation, visible focus and reduced-motion support |
| Engineering | V5 SQLite schema with constraints and transaction triggers, isolated tests, reproducible built frontend, catalogue ingestion CLI |

## Scope and production readiness
No real pharmacy stock feed, merchant approval, health assessment, dispensing or live charge. Mapped pharmacy hours/stock/prices must be verified directly; all local stock and prices are simulated. Distances are straight-line; external maps may offer directions, but V5 does not calculate travel ETA. A pharmacy must verify any substitution. Supplier drafts do not contact suppliers or automatically alter inventory. Camera support depends on device/browser. Recovery codes are local, not emailed. The catalogue import accepts documented identifiers and existing licensed images; bulk commercial data rights and expanded catalogue import remain future work. No existing V4 database migration: V5 seeds a separate file. Production deployment requires regulatory and privacy/security review, approved payments and partner feeds, commercial image/data rights, monitored HTTPS infrastructure, managed database migration and restore testing. See V4 docs for carried-forward features.

## Catalogue import
After obtaining rights and verifying exact package identifiers, place licensed images in client/public/products and run npm run build. Use node scripts/import-catalogue.mjs records.json with the fields described in the script. Existing exact-name entries may be enriched with verified GTIN/dm+d, manufacturer, HTTPS identifier source, verification date. New entries additionally need ingredient/category/form/strength/route/release, pack quantity/unit, positive integer reference price in pence, licensed image path and source URLs. Imported entries remain review-only and do not create stock. Test on a database copy first.

## Sources and review references
- OpenStreetMap contributors: https://www.openstreetmap.org/copyright
- NHS dm+d: https://www.nhsbsa.nhs.uk/pharmacies-gp-practices-and-appliance-contractors/dictionary-medicines-and-devices-dmd
- General Pharmaceutical Council: https://www.pharmacyregulation.org/
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- Individual product packshot and reference URLs: database/products.json.
