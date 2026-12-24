# MedLane V3 historical implementation record (see V4_IMPLEMENTATION.md for current release)

The React/Express/SQLite architecture keeps independently sourced product reference metadata separate from sample branch inventory. Every catalog record has a local product packshot and original source URL. Every mapped pharmacy has an OSM record identifier, source kind, coordinates, raw hours, and recorded public contact data when available. The separate training branch is assigned to the classroom owner account.

Search → SQLite application API → matching products and positive sample stock → client filter, sort, pagination → interactive local map. Possible same-ingredient alternatives match exact ingredient, strength, form, route and release type; these are not clinical recommendations.

Authentication uses bcrypt, two-hour JWTs, revocation and role-based access. Inventory changes are transactional and audited. Customer favourites, notes and watch targets persist in SQLite. More data can be added through JSON source snapshots or the owner portal.

Design: responsive header and catalogue, reusable real-photo component, source-linked retail prices, local favicon and original brand mark, actual street geometry and interactive markers, separate owner and customer flows. Public browsing does not require login. Source records are not represented as live business partnerships.

See DATA_SOURCES.md for licence/provenance, API.md for contracts, and test reports for validation.
