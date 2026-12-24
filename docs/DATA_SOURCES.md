# Data provenance and limitations

## London pharmacy geography and offline map

Source: OpenStreetMap contributors, Greater London extract distributed by Geofabrik, dated 2026-12-22.
- Extract: https://download.geofabrik.de/europe/united-kingdom/england/greater-london/greater-london-261222.osm.pbf
- Region: https://download.geofabrik.de/europe/united-kingdom/england/greater-london.html
- Copyright: https://www.openstreetmap.org/copyright
- Open Database Licence: https://opendatacommons.org/licenses/odbl/1-0/

database/pharmacies.json is an ODbL-derived database of named OSM pharmacy points with coordinates, IDs and recorded public contact information. District name is sourced from city tags or the nearest OSM place. Missing street addresses are explicitly marked. The 1,234 mapped records are distinct by name and rounded coordinates, not guaranteed to represent 1,234 legally distinct, operating branches. Records are not validated against the GPhC register.

Local basemap tiles in client/public/map are produced from real OSM vector geometries (roads, water, parks and place names), not downloaded from the public raster tile service. Zooms 10–15 cover the Greater London bounding rectangle; higher zooms magnify native tiles. Minor streets outside central London and small green spaces may be omitted. The OSM-derived data are provided under ODbL; attribution appears in the application. The separate application code and retail product imagery are not thereby relicensed.

Simple weekday intervals and 24/7 opening-hours tags are parsed. Complex schedules (split shifts, holiday exceptions, seasonal changes) display source text without a calculated open-now status. Missing hours are unknown, not closed. Even parsed weekly hours may differ on holidays or after OSM updates.

## Product packshots, catalogue and pricing

database/products.json preserves the product page, original image URL, observed retail price, package specifications and source date for all 78 products. All packshots came from public Chemist4U listings (https://www.chemist-4-u.com/), including bestsellers, skincare, dental care, first aid, cold-flu, hay-fever-allergies categories and individual product pages. JPG files are resized copies of original retailer images, which may be photographs or official manufacturer pack renders. No AI product art or generic mock boxes are used. When a retailer used one identical unnumbered image for multiple variants, only one was retained.

Product pages and packaging supplied catalogue attributes. This is a limited academic catalogue rather than a validated medicines formulary. Confirm any medicine information and exact package before use. Packaging and retail reference prices can change. Product imagery/branding remains the rights holders' property; no commercial-use permission is asserted.

## Simulated local inventory

Inventory is simulated for mapped points (deterministic seeded example quantities and branch prices based on retail references), and owner-editable only for two clearly fictional training pharmacies. It is not reported by Chemist4U or the mapped stores. No actual pharmacy partnership, purchase, prescription or dispensing is claimed. Local sandbox collection and reservation are available only at the fictional training branches. Confirm actual availability directly.

V4 commerce metadata: the single training GSL example is Panadol Advance 500 mg (https://www.medicines.org.uk/emc/product/6512/smpc). All other medicine products are blocked from online checkout pending pharmacist/regulatory validation. Non-medicine everyday care products are eligible for test checkout. Missing GTINs and dm+d identifiers remain null rather than invented. No commercial-use image license is asserted.
