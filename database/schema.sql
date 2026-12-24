-- MedLane v3: inventory is specific to a product and a pharmacy.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS ingredients(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL, japanese TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS categories(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS medicines(
 id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL, japanese TEXT NOT NULL,
 ingredient_id INTEGER NOT NULL REFERENCES ingredients(id), category_id INTEGER NOT NULL REFERENCES categories(id),
 strength TEXT NOT NULL, form TEXT NOT NULL, route TEXT NOT NULL, release_type TEXT NOT NULL,
 pack_units INTEGER NOT NULL CHECK(pack_units>0), prescription INTEGER NOT NULL CHECK(prescription IN(0,1)),
 pack_unit TEXT NOT NULL, image_path TEXT NOT NULL, image_source_url TEXT NOT NULL, product_source_url TEXT NOT NULL,
 reference_price_pence INTEGER NOT NULL CHECK(reference_price_pence>0), source_name TEXT NOT NULL, source_date TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pharmacies(
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, district TEXT NOT NULL, address TEXT NOT NULL,
 lat REAL NOT NULL CHECK(lat BETWEEN -90 AND 90), lng REAL NOT NULL CHECK(lng BETWEEN -180 AND 180),
 description TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)),
 source_kind TEXT NOT NULL CHECK(source_kind IN('osm','training')), osm_type TEXT, osm_id TEXT, raw_hours TEXT, phone TEXT, website TEXT
);
CREATE TABLE IF NOT EXISTS opening_hours(
 pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
 weekday INTEGER NOT NULL CHECK(weekday BETWEEN 0 AND 6), opens INTEGER NOT NULL CHECK(opens BETWEEN 0 AND 1439),
 closes INTEGER NOT NULL CHECK(closes BETWEEN 1 AND 1440 AND closes>opens), PRIMARY KEY(pharmacy_id,weekday)
);
CREATE TABLE IF NOT EXISTS users(
 id INTEGER PRIMARY KEY, email TEXT UNIQUE COLLATE NOCASE NOT NULL, password_hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN('customer','owner')), pharmacy_id INTEGER REFERENCES pharmacies(id),
 CHECK((role='owner' AND pharmacy_id IS NOT NULL) OR (role='customer' AND pharmacy_id IS NULL))
);
CREATE TABLE IF NOT EXISTS inventory(
 pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
 medicine_id INTEGER NOT NULL REFERENCES medicines(id), price_pence INTEGER NOT NULL CHECK(price_pence BETWEEN 1 AND 1000000),
 quantity INTEGER NOT NULL CHECK(quantity BETWEEN 0 AND 100000), updated_at TEXT NOT NULL,
 PRIMARY KEY(pharmacy_id,medicine_id)
);
CREATE TABLE IF NOT EXISTS favorites(
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
 PRIMARY KEY(user_id,pharmacy_id)
);
CREATE TABLE IF NOT EXISTS inventory_audit(
 id INTEGER PRIMARY KEY, pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id), medicine_id INTEGER NOT NULL REFERENCES medicines(id),
 actor_id INTEGER NOT NULL REFERENCES users(id), action TEXT NOT NULL CHECK(action IN('create','update','delete')),
 old_price INTEGER, old_quantity INTEGER, new_price INTEGER, new_quantity INTEGER, timestamp TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS revoked_tokens(jti TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_inventory_medicine ON inventory(medicine_id,quantity,price_pence);
CREATE INDEX IF NOT EXISTS idx_medicines_ingredient ON medicines(ingredient_id,strength,form,route,release_type);
CREATE INDEX IF NOT EXISTS idx_medicines_category ON medicines(category_id);
CREATE TABLE IF NOT EXISTS favorite_notes(
 user_id INTEGER NOT NULL, pharmacy_id INTEGER NOT NULL, note TEXT NOT NULL CHECK(length(note)<=200),
 PRIMARY KEY(user_id,pharmacy_id),
 FOREIGN KEY(user_id,pharmacy_id) REFERENCES favorites(user_id,pharmacy_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS watchlist(
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 medicine_id INTEGER NOT NULL REFERENCES medicines(id), target_pence INTEGER NOT NULL CHECK(target_pence BETWEEN 1 AND 1000000),
 PRIMARY KEY(user_id,medicine_id)
);

-- V4: white-label organisations, branch-scoped roles, catalogue governance.
CREATE TABLE IF NOT EXISTS organizations(
 id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
 accent TEXT NOT NULL DEFAULT '#087f76', tagline TEXT NOT NULL DEFAULT '',
 domain TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS organization_branches(
 organization_id INTEGER NOT NULL REFERENCES organizations(id),
 pharmacy_id INTEGER NOT NULL UNIQUE REFERENCES pharmacies(id),
 verification TEXT NOT NULL CHECK(verification IN('training','unclaimed','pending','verified','rejected')) DEFAULT 'training',
 registration_code TEXT, PRIMARY KEY(organization_id,pharmacy_id)
);
CREATE TABLE IF NOT EXISTS memberships(
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id),
 role TEXT NOT NULL CHECK(role IN('owner','manager','staff')),
 PRIMARY KEY(user_id,pharmacy_id)
);
CREATE TABLE IF NOT EXISTS product_metadata(
 medicine_id INTEGER PRIMARY KEY REFERENCES medicines(id),
 brand TEXT NOT NULL DEFAULT '', manufacturer TEXT, dmd_code TEXT, gtin TEXT,
 commerce_kind TEXT NOT NULL DEFAULT 'review' CHECK(commerce_kind IN('care','gsl','review','prescription')),
 legal_source TEXT, leaflet_url TEXT, reviewed_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_product_dmd ON product_metadata(dmd_code) WHERE dmd_code IS NOT NULL;
CREATE TABLE IF NOT EXISTS stock_batches(
 id INTEGER PRIMARY KEY, pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id),
 medicine_id INTEGER NOT NULL REFERENCES medicines(id), batch_code TEXT NOT NULL,
 expiry_date TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>=0),
 UNIQUE(pharmacy_id,medicine_id,batch_code)
);
CREATE TABLE IF NOT EXISTS branch_exceptions(
 pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id), date TEXT NOT NULL,
 label TEXT NOT NULL, is_closed INTEGER NOT NULL CHECK(is_closed IN(0,1)),
 opens INTEGER, closes INTEGER,
 PRIMARY KEY(pharmacy_id,date), CHECK(is_closed=1 OR (opens>=0 AND closes<=1440 AND opens<closes))
);
CREATE TABLE IF NOT EXISTS inventory_sync_keys(
 pharmacy_id INTEGER PRIMARY KEY REFERENCES pharmacies(id), key_hash TEXT UNIQUE NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS inventory_sync_runs(
 id INTEGER PRIMARY KEY, pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id),
 source TEXT NOT NULL, rows_count INTEGER NOT NULL, status TEXT NOT NULL, timestamp TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pharmacy_claims(
 id INTEGER PRIMARY KEY, pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id), user_id INTEGER NOT NULL REFERENCES users(id),
 registration_code TEXT NOT NULL, contact_email TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(pharmacy_id,user_id)
);
CREATE TABLE IF NOT EXISTS collection_orders(
 id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id),
 organization_id INTEGER NOT NULL REFERENCES organizations(id),
 idempotency_key TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN('awaiting_payment','requested','paid','ready','collected','cancelled','expired')),
 method TEXT NOT NULL CHECK(method IN('visa','mastercard','alipay','wechat','collect')),
 payment_status TEXT NOT NULL CHECK(payment_status IN('unpaid','test_paid','pay_on_collection','failed','refunded')),
 total_pence INTEGER NOT NULL CHECK(total_pence>=0), currency TEXT NOT NULL DEFAULT 'GBP',
 pickup_code TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT, updated_at TEXT NOT NULL,
 provider TEXT NOT NULL DEFAULT 'demo', provider_session TEXT UNIQUE,
 UNIQUE(user_id,idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON collection_orders(user_id,created_at);
CREATE INDEX IF NOT EXISTS idx_orders_branch ON collection_orders(pharmacy_id,status);
CREATE TABLE IF NOT EXISTS collection_items(
 order_id TEXT NOT NULL REFERENCES collection_orders(id) ON DELETE CASCADE,
 medicine_id INTEGER NOT NULL REFERENCES medicines(id), name TEXT NOT NULL,
 quantity INTEGER NOT NULL CHECK(quantity>0), unit_price_pence INTEGER NOT NULL CHECK(unit_price_pence>0),
 PRIMARY KEY(order_id,medicine_id)
);
CREATE TABLE IF NOT EXISTS collection_events(
 id INTEGER PRIMARY KEY, order_id TEXT NOT NULL REFERENCES collection_orders(id),
 actor TEXT NOT NULL, status TEXT NOT NULL, at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS payment_events(
 provider_event_id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES collection_orders(id), event_type TEXT NOT NULL, received_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS owner_security(
 user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 totp_secret TEXT, pending_secret TEXT, enabled INTEGER NOT NULL DEFAULT 0,
 last_counter INTEGER NOT NULL DEFAULT -1
);

-- V5: local opt-in alerts, consultation queue, movement ledger, supplier planning,
-- product identifier provenance and password recovery codes.
CREATE TABLE IF NOT EXISTS stock_alerts(
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 medicine_id INTEGER NOT NULL REFERENCES medicines(id), pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id),
 created_at TEXT NOT NULL, last_available INTEGER NOT NULL CHECK(last_available IN(0,1)),
 notified_at TEXT, acknowledged_at TEXT, PRIMARY KEY(user_id,medicine_id,pharmacy_id)
);
CREATE TABLE IF NOT EXISTS consultations(
 id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES users(id),
 pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id), topic TEXT NOT NULL CHECK(topic IN('product_information','collection','general')),
 requested_at TEXT NOT NULL, appointment_at TEXT, state TEXT NOT NULL CHECK(state IN('requested','confirmed','completed','cancelled')),
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_consultations_branch ON consultations(pharmacy_id,state);
CREATE TABLE IF NOT EXISTS inventory_movements(
 id INTEGER PRIMARY KEY, pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id),
 medicine_id INTEGER NOT NULL REFERENCES medicines(id), delta INTEGER NOT NULL,
 before_qty INTEGER NOT NULL, after_qty INTEGER NOT NULL, event TEXT NOT NULL, at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_movements_branch ON inventory_movements(pharmacy_id,id);
CREATE TABLE IF NOT EXISTS suppliers(
 id INTEGER PRIMARY KEY, pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id),name TEXT NOT NULL,contact TEXT NOT NULL,
 UNIQUE(pharmacy_id,name)
);
CREATE TABLE IF NOT EXISTS purchase_plans(
 id INTEGER PRIMARY KEY, pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id), supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
 medicine_id INTEGER NOT NULL REFERENCES medicines(id),quantity INTEGER NOT NULL CHECK(quantity>0 AND quantity<=10000),
 state TEXT NOT NULL CHECK(state IN('draft','received','cancelled')),created_at TEXT NOT NULL,updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS account_versions(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,version INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS recovery_codes(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,code_hash TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL,PRIMARY KEY(user_id,code_hash));
CREATE TABLE IF NOT EXISTS catalogue_sources(medicine_id INTEGER PRIMARY KEY REFERENCES medicines(id),identifier_source TEXT,verified_at TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS idx_metadata_gtin ON product_metadata(gtin) WHERE gtin IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_alerts_stock ON stock_alerts(pharmacy_id,medicine_id);
CREATE INDEX IF NOT EXISTS idx_order_expiry ON collection_orders(status,expires_at);
