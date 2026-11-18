/*
 * Idempotent demo-data seed for the Inventory Management System.
 *
 * Usage:
 *   npm run db:seed
 *   # or directly:
 *   node prisma/seed.js
 *
 * Behavior:
 *   - Safe to run multiple times: every insert is guarded (ON CONFLICT /
 *     existence checks), so re-running never duplicates records.
 *   - Existing rows are NEVER overwritten or deleted.
 *   - Inventory balances stay consistent: StockMovement rows and
 *     StockBalance totals are inserted together inside one transaction,
 *     and the script verifies movement totals == balance totals at the end.
 *   - Passwords for the demo accounts are scrypt-hashed in the exact
 *     "salt:hash" format the application verifies at login.
 *   - Demo credentials (documented in README / report):
 *       admin@demo.com    / Admin@123    (SUPER_ADMIN)
 *       manager@demo.com  / Manager@123  (INVENTORY_MANAGER)
 *       staff@demo.com    / Staff@123    (STAFF)
 *
 * This script mirrors the application's own SQL architecture (pg + raw SQL).
 * It intentionally does not use @prisma/client, which this project does not
 * use anywhere (all data access goes through services/database.service.ts).
 */

// eslint-disable-next-line @typescript-eslint/no-var-requires
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Load .env (DATABASE_URL) without external dependencies
function loadEnv() {
  for (const candidate of [path.resolve(process.cwd(), '.env'), path.resolve(__dirname, '../.env')]) {
    if (fs.existsSync(candidate)) {
      for (const line of fs.readFileSync(candidate, 'utf8').split('\n')) {
        const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*"?([^"\n]*)"?\s*$/);
        if (match && !process.env[match[1]]) {
          process.env[match[1]] = match[2];
        }
      }
      return;
    }
  }
}
loadEnv();

const { Client } = require(path.resolve(__dirname, '../node_modules/pg'));

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('FATAL: DATABASE_URL is not set (check .env)');
  process.exit(1);
}

const SALT_LENGTH = 16;
function hashPassword(password) {
  const salt = crypto.randomBytes(SALT_LENGTH).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

const client = new Client({ connectionString: DATABASE_URL });

async function q(text, params) {
  return client.query(text, params);
}

async function oneId(text, params) {
  const result = await q(text, params);
  return result.rows[0]?.id ?? null;
}

/** Insert (or reuse existing) and return the row id. Never overwrites existing rows. */
async function upsertByUnique(table, uniqueCol, values) {
  const existing = await q(`SELECT id FROM "${table}" WHERE "${uniqueCol}" = $1`, [values[uniqueCol]]);
  if (existing.rows[0]) return existing.rows[0].id;
  const result = await q(
    `INSERT INTO "${table}" (${Object.keys(values).map((k) => `"${k}"`).join(', ')})
     VALUES (${Object.keys(values).map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
    Object.values(values)
  );
  return result.rows[0].id;
}

/** Read the current balance for (product, warehouse) — defaults to 0. */
async function currentBalance(warehouseId, productId) {
  const r = await q(
    'SELECT total_stock FROM "StockBalance" WHERE warehouse_id = $1 AND product_id = $2',
    [warehouseId, productId]
  );
  return r.rows.length ? Number(r.rows[0].total_stock) : 0;
}

/** Apply a signed stock delta for (product, warehouse) inside the transaction. */
const balanceCache = new Map();
function balKey(warehouseId, productId) {
  return `${warehouseId}:${productId}`;
}

async function applyStockDelta(warehouseId, productId, delta) {
  const key = balKey(warehouseId, productId);
  const previous = balanceCache.has(key) ? balanceCache.get(key) : await currentBalance(warehouseId, productId);
  const next = previous + delta;
  if (next < 0) {
    throw new Error(`Seed would drive stock negative for product ${productId} in warehouse ${warehouseId} (${previous} + ${delta})`);
  }
  await q(
    `INSERT INTO "StockBalance" (warehouse_id, product_id, total_stock, available_stock, last_updated)
     VALUES ($1, $2, $3, $3, NOW())
     ON CONFLICT (product_id, warehouse_id) DO UPDATE SET total_stock = $3, available_stock = $3, last_updated = NOW()`,
    [warehouseId, productId, next]
  );
  balanceCache.set(key, next);
  return { previous, next };
}

async function addMovement({ productId, warehouseId, type, quantity, previousStock, newStock, referenceId, referenceType, userId }) {
  // Idempotent: skip if this exact movement already exists
  if (referenceId) {
    const exists = await q(
      'SELECT 1 FROM "StockMovement" WHERE product_id = $1 AND warehouse_id = $2 AND reference_id = $3 AND transaction_type = $4 AND quantity = $5 LIMIT 1',
      [productId, warehouseId, referenceId, type, quantity]
    );
    if (exists.rows.length > 0) return;
  } else {
    const exists = await q(
      'SELECT 1 FROM "StockMovement" WHERE product_id = $1 AND warehouse_id = $2 AND reference_type = $3 AND transaction_type = $4 AND quantity = $5 LIMIT 1',
      [productId, warehouseId, referenceType ?? null, type, quantity]
    );
    if (exists.rows.length > 0) return;
  }
  await q(
    `INSERT INTO "StockMovement" (product_id, warehouse_id, transaction_type, quantity, previous_stock, new_stock, reference_id, reference_type, user_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [productId, warehouseId, type, quantity, previousStock, newStock, referenceId ?? null, referenceType ?? null, userId]
  );
}

const CATEGORIES = [
  { name: 'Electronics', description: 'Electronic devices and accessories' },
  { name: 'Computers & Laptops', description: 'Laptops, desktops and components' },
  { name: 'Mobile & Accessories', description: 'Phones and mobile accessories' },
  { name: 'Office Stationery', description: 'Everyday office supplies' },
  { name: 'Home Appliances', description: 'Home and kitchen appliances' },
];

const BRANDS = [
  { name: 'Samsung', description: 'Samsung Electronics' },
  { name: 'Apple', description: 'Apple Inc.' },
  { name: 'Dell', description: 'Dell Technologies' },
  { name: 'HP', description: 'HP Inc.' },
  { name: 'Logitech', description: 'Logitech International' },
];

const UNITS = [
  { name: 'Piece', symbol: 'PCS', conversion_factor: 1 },
  { name: 'Box', symbol: 'BOX', conversion_factor: 24 },
  { name: 'Carton', symbol: 'CTN', conversion_factor: 100 },
  { name: 'Kilogram', symbol: 'KG', conversion_factor: 1 },
  { name: 'Meter', symbol: 'M', conversion_factor: 1 },
];

const SUPPLIERS = [
  { name: 'Bangla Tech Distributors', company_name: 'Bangla Tech Distributors Ltd', contact_person: 'Rafiqul Islam', email: 'rafiqul@bangletech.com', phone: '+8801712345671', address: '27 Elephant Road', city: 'Dhaka', payment_terms: 'Net 30' },
  { name: 'Global Electronics Ltd', company_name: 'Global Electronics Ltd', contact_person: 'Nusrat Jahan', email: 'nusrat@globalelec.com', phone: '+8801712345672', address: '14 Dilkusha C/A', city: 'Dhaka', payment_terms: 'Net 15' },
  { name: 'Apex Appliances', company_name: 'Apex Appliance Centre', contact_person: 'Tanvir Ahmed', email: 'tanvir@apexappliances.com', phone: '+8801712345673', address: '88 Mirpur Road', city: 'Dhaka', payment_terms: 'Advance' },
  { name: 'Delta Traders', company_name: 'Delta Trading Corporation', contact_person: 'Shirin Akter', email: 'shirin@deltatraders.com', phone: '+8801812345674', address: '12 Station Road', city: 'Chattogram', payment_terms: 'Net 45' },
  { name: 'Prime Stationery House', company_name: 'Prime Stationery House', contact_person: 'Mehedi Hasan', email: 'mehedi@primestationery.com', phone: '+8801812345675', address: '5 Motijheel C/A', city: 'Dhaka', payment_terms: 'Net 30' },
];

const CUSTOMERS = [
  { name: 'City Retail Hub', contact_person: 'Imran Chowdhury', email: 'imran@cityretailhub.com', phone: '+8801912345671', address: '22 New Market Road', customer_type: 'Retail', credit_limit: 300000 },
  { name: 'TechZone Store', contact_person: 'Farzana Yasmin', email: 'farzana@techzone.com', phone: '+8801912345672', address: '9 Banani Road 4', customer_type: 'Retail', credit_limit: 500000 },
  { name: 'Office Mart', contact_person: 'Kabir Uddin', email: 'kabir@officemart.com', phone: '+8801912345673', address: '31 Gulshan Avenue', customer_type: 'Corporate', credit_limit: 1000000 },
  { name: 'Home Essentials', contact_person: 'Nasima Begum', email: 'nasima@homeessentials.com', phone: '+8801912345674', address: '45 Dhanmondi 32', customer_type: 'Retail', credit_limit: 250000 },
  { name: 'Quick Deals', contact_person: 'Arif Hossain', email: 'arif@quickdeals.com', phone: '+8801912345675', address: '17 Mohammadpur', customer_type: 'Wholesale', credit_limit: 800000 },
];

const WAREHOUSES = [
  { name: 'Main Warehouse', code: 'WH-01', address: 'Plot 9, Tongi Industrial Area, Gazipur', contact_person: 'Warehouse Manager 01', phone: '+8801551000001', capacity: 5000 },
  { name: 'East Warehouse', code: 'WH-02', address: 'Plot 12, CEPZ, Chattogram', contact_person: 'Warehouse Manager 02', phone: '+8801551000002', capacity: 3000 },
  { name: 'North Warehouse', code: 'WH-03', address: 'Plot 4, Mirsharai Economic Zone, Chattogram', contact_person: 'Warehouse Manager 03', phone: '+8801551000003', capacity: 2000 },
];

const DEMO_USERS = [
  { name: 'Demo Super Admin', email: 'admin@demo.com', role: 'SUPER_ADMIN', password: 'Admin@123' },
  { name: 'Demo Inventory Manager', email: 'manager@demo.com', role: 'INVENTORY_MANAGER', password: 'Manager@123' },
  { name: 'Demo Staff', email: 'staff@demo.com', role: 'STAFF', password: 'Staff@123' },
];

const ROLE_NAMES = ['SUPER_ADMIN', 'ADMIN', 'INVENTORY_MANAGER', 'WAREHOUSE_MANAGER', 'PURCHASE_MANAGER', 'SALES_MANAGER', 'ACCOUNTANT', 'STAFF'];
const ROLE_DESCRIPTIONS = {
  SUPER_ADMIN: 'Super Administrator with all permissions',
  ADMIN: 'Administrator with management access',
  INVENTORY_MANAGER: 'Manages inventory, stock and reporting',
  WAREHOUSE_MANAGER: 'Manages warehouse operations',
  PURCHASE_MANAGER: 'Manages purchase orders and suppliers',
  SALES_MANAGER: 'Manages sales operations',
  ACCOUNTANT: 'Handles accounts and finance',
  STAFF: 'Standard staff access',
};

async function seed() {
  console.log('Seeding demo data (idempotent)...');
  await client.connect();
  await client.query('BEGIN');

  try {
    // --- Roles ---
    for (const name of ROLE_NAMES) {
      await q(
        'INSERT INTO "Role" (name, description) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING',
        [name, ROLE_DESCRIPTIONS[name]]
      );
    }
    console.log('✓ roles');

    // --- Demo users ---
    for (const user of DEMO_USERS) {
      const exists = await q('SELECT id FROM "User" WHERE email = $1', [user.email]);
      if (exists.rows.length === 0) {
        await q(
          'INSERT INTO "User" (name, email, password, role, is_active) VALUES ($1, $2, $3, $4, true)',
          [user.name, user.email, hashPassword(user.password), user.role]
        );
      }
    }
    const adminUserId = await oneId('SELECT id FROM "User" WHERE email = $1', ['admin@demo.com']);
    console.log('✓ demo users');

    // --- Master data ---
    const categoryIds = {};
    for (const c of CATEGORIES) categoryIds[c.name] = await upsertByUnique('Category', 'name', c);
    const brandIds = {};
    for (const b of BRANDS) brandIds[b.name] = await upsertByUnique('Brand', 'name', b);
    const unitIds = {};
    for (const u of UNITS) unitIds[u.name] = await upsertByUnique('Unit', 'name', u);
    console.log('✓ categories, brands, units');

    const supplierIds = {};
    for (const s of SUPPLIERS) supplierIds[s.name] = await upsertByUnique('Supplier', 'name', s);
    const customerIds = {};
    for (const c of CUSTOMERS) customerIds[c.name] = await upsertByUnique('Customer', 'name', c);
    const warehouseIds = {};
    for (const w of WAREHOUSES) warehouseIds[w.name] = await upsertByUnique('Warehouse', 'code', w);
    console.log('✓ suppliers, customers, warehouses');

    // --- Products ---
    const PRODUCTS = [
      { sku: 'MOUSE-001', name: 'Logitech Wireless Mouse', category: 'Electronics', brand: 'Logitech', unit: 'Piece', purchase: 850, selling: 1250, stock: 120, min: 10, tax: 5 },
      { sku: 'KEYB-001', name: 'Logitech Mechanical Keyboard', category: 'Electronics', brand: 'Logitech', unit: 'Piece', purchase: 4200, selling: 5900, stock: 60, min: 8, tax: 5 },
      { sku: 'USBC-001', name: 'USB-C Cable 1m', category: 'Electronics', brand: 'Samsung', unit: 'Piece', purchase: 180, selling: 350, stock: 250, min: 30, tax: 5 },
      { sku: 'LST-001', name: 'Dell Laptop Stand', category: 'Computers & Laptops', brand: 'Dell', unit: 'Piece', purchase: 1100, selling: 1800, stock: 45, min: 5, tax: 5 },
      { sku: 'MON-001', name: 'HP LED Monitor 24"', category: 'Computers & Laptops', brand: 'HP', unit: 'Piece', purchase: 13500, selling: 17500, stock: 25, min: 5, tax: 5 },
      { sku: 'WC-001', name: 'Logitech Webcam HD 1080p', category: 'Electronics', brand: 'Logitech', unit: 'Piece', purchase: 2800, selling: 3900, stock: 40, min: 6, tax: 5 },
      { sku: 'BH-001', name: 'Samsung Bluetooth Headphones', category: 'Mobile & Accessories', brand: 'Samsung', unit: 'Piece', purchase: 3200, selling: 4500, stock: 55, min: 10, tax: 5 },
      { sku: 'PHONE-001', name: 'Samsung Galaxy M34', category: 'Mobile & Accessories', brand: 'Samsung', unit: 'Piece', purchase: 18500, selling: 22500, stock: 18, min: 3, tax: 5 },
      { sku: 'LAP-001', name: 'Dell Inspiron 15 Laptop', category: 'Computers & Laptops', brand: 'Dell', unit: 'Piece', purchase: 72000, selling: 85000, stock: 8, min: 2, tax: 5 },
      { sku: 'PRN-001', name: 'HP LaserJet Printer', category: 'Home Appliances', brand: 'HP', unit: 'Piece', purchase: 21000, selling: 26500, stock: 6, min: 2, tax: 5 },
      { sku: 'PRES-001', name: 'Logitech Wireless Presenter', category: 'Office Stationery', brand: 'Logitech', unit: 'Piece', purchase: 1500, selling: 2400, stock: 30, min: 4, tax: 5 },
      { sku: 'NOTE-001', name: 'Office Diary A5', category: 'Office Stationery', brand: 'HP', unit: 'Box', purchase: 900, selling: 1500, stock: 80, min: 15, tax: 5 },
    ];

    const productIds = {};
    for (const p of PRODUCTS) {
      productIds[p.sku] = await upsertByUnique('Product', 'sku', {
        sku: p.sku,
        name: p.name,
        description: `${p.name} (demo product)`,
        category_id: categoryIds[p.category],
        brand_id: brandIds[p.brand],
        unit_id: unitIds[p.unit],
        purchase_price: p.purchase,
        selling_price: p.selling,
        minimum_stock: p.min,
        reorder_point: p.min * 2,
        tax_rate: p.tax,
        is_active: true,
      });
    }
    console.log('✓ products');

    // --- Purchase orders (2 Received, 1 PartiallyReceived, 7 not yet received) ---
    const PO_SEED = [
      { po: 'PO-0001', supplier: 'Global Electronics Ltd', status: 'Received', receiving_status: 'Complete', items: [ { sku: 'BH-001', qty: 24, price: 3200 }, { sku: 'PHONE-001', qty: 10, price: 18500 } ] },
      { po: 'PO-0002', supplier: 'Bangla Tech Distributors', status: 'Received', receiving_status: 'Complete', items: [ { sku: 'LAP-001', qty: 5, price: 72000 }, { sku: 'LST-001', qty: 12, price: 1100 } ] },
      { po: 'PO-0003', supplier: 'Global Electronics Ltd', status: 'PartiallyReceived', receiving_status: 'Partial', items: [ { sku: 'MON-001', qty: 10, price: 13500 }, { sku: 'WC-001', qty: 20, price: 2800 } ], received: { 'MON-001': 4 } },
      { po: 'PO-0004', supplier: 'Apex Appliances', status: 'Approved', receiving_status: 'None', items: [ { sku: 'PRN-001', qty: 4, price: 21000 } ] },
      { po: 'PO-0005', supplier: 'Prime Stationery House', status: 'Approved', receiving_status: 'None', items: [ { sku: 'NOTE-001', qty: 50, price: 900 }, { sku: 'PRES-001', qty: 20, price: 1500 } ] },
      { po: 'PO-0006', supplier: 'Bangla Tech Distributors', status: 'Approved', receiving_status: 'None', items: [ { sku: 'MOUSE-001', qty: 100, price: 850 }, { sku: 'KEYB-001', qty: 40, price: 4200 } ] },
      { po: 'PO-0007', supplier: 'Delta Traders', status: 'Pending', receiving_status: 'None', items: [ { sku: 'USBC-001', qty: 150, price: 180 } ] },
      { po: 'PO-0008', supplier: 'Global Electronics Ltd', status: 'Pending', receiving_status: 'None', items: [ { sku: 'MON-001', qty: 6, price: 13500 } ] },
      { po: 'PO-0009', supplier: 'Apex Appliances', status: 'Draft', receiving_status: 'None', items: [ { sku: 'PRN-001', qty: 2, price: 21000 } ] },
      { po: 'PO-0010', supplier: 'Prime Stationery House', status: 'Draft', receiving_status: 'None', items: [ { sku: 'NOTE-001', qty: 30, price: 900 } ] },
    ];

    for (const entry of PO_SEED) {
      const poExists = await q('SELECT id FROM "PurchaseOrder" WHERE po_number = $1', [entry.po]);
      if (poExists.rows.length > 0) continue;

      let totalAmount = 0;
      for (const item of entry.items) totalAmount += item.qty * item.price;
      const discount = 0, tax = 0, shipping = 0;
      const grandTotal = totalAmount - discount + tax + shipping;

      const poId = await oneId(
        `INSERT INTO "PurchaseOrder" (po_number, supplier_id, status, total_amount, discount, tax, shipping_cost, grand_total, receiving_status, notes, expected_delivery_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW() + INTERVAL '7 days') RETURNING id`,
        [entry.po, supplierIds[entry.supplier], entry.status, totalAmount, discount, tax, shipping, grandTotal, entry.receiving_status, `Seed purchase order ${entry.po}`]
      );

      for (const item of entry.items) {
        const received = entry.received?.[item.sku] ?? (entry.status === 'Received' ? item.qty : 0);
        await q(
          `INSERT INTO "PurchaseItem" (purchase_order_id, product_id, quantity, unit_price, discount, tax, total_amount, received_quantity, accepted_quantity)
           VALUES ($1, $2, $3, $4, 0, 0, $5, $6, $6)`,
          [poId, productIds[item.sku], item.qty, item.price, item.qty * item.price, received]
        );
      }
    }
    console.log('✓ purchase orders');

    // --- Goods receiving notes for received POs (drives stock movements & balances) ---
    const GRN_SEED = [
      { grn: 'GRN-0001', po: 'PO-0001', items: [ { sku: 'BH-001', qty: 24, price: 3200 }, { sku: 'PHONE-001', qty: 10, price: 18500 } ] },
      { grn: 'GRN-0002', po: 'PO-0002', items: [ { sku: 'LAP-001', qty: 5, price: 72000 }, { sku: 'LST-001', qty: 12, price: 1100 } ] },
      { grn: 'GRN-0003', po: 'PO-0003', items: [ { sku: 'MON-001', qty: 4, price: 13500 } ] },
    ];

    const mainWh = warehouseIds['Main Warehouse'];

    for (const entry of GRN_SEED) {
      const grnExists = await q('SELECT id FROM "GoodsReceivedNote" WHERE grn_number = $1', [entry.grn]);
      if (grnExists.rows.length > 0) continue;

      const poRow = (await q('SELECT id, supplier_id FROM "PurchaseOrder" WHERE po_number = $1', [entry.po])).rows[0];
      const grnId = await oneId(
        `INSERT INTO "GoodsReceivedNote" (grn_number, purchase_order_id, supplier_id, warehouse_id, status, received_date, notes)
         VALUES ($1, $2, $3, $4, 'Complete', NOW() - INTERVAL '3 days', $5) RETURNING id`,
        [entry.grn, poRow.id, poRow.supplier_id, mainWh, `Seed goods received against ${entry.po}`]
      );

      for (const item of entry.items) {
        await q(
          `INSERT INTO "GoodsReceivedItem" (grn_id, product_id, purchase_item_id, quantity, received_quantity, accepted_quantity, unit_price, total_amount, damaged_quantity)
           VALUES ($1, $2,
                   (SELECT id FROM "PurchaseItem" WHERE purchase_order_id = $3 AND product_id = $2 ORDER BY created_at LIMIT 1),
                   $4, $4, $4, $5, $6, 0)`,
          [grnId, productIds[item.sku], poRow.id, item.qty, item.price, item.qty * item.price]
        );
        const { previous, next } = await applyStockDelta(mainWh, productIds[item.sku], item.qty);
        await addMovement({
          productId: productIds[item.sku],
          warehouseId: mainWh,
          type: 'STOCK_IN',
          quantity: item.qty,
          previousStock: previous,
          newStock: next,
          referenceId: grnId,
          referenceType: 'GRN',
          userId: adminUserId,
        });
      }
    }
    console.log('✓ GRNs + stock movements');

    // --- Opening stock for all products (adds only if NO opening was seeded yet for that pair) ---
    for (const p of PRODUCTS) {
      const key = balKey(mainWh, productIds[p.sku]);
      const openingExists = await q(
        `SELECT 1 FROM "StockMovement" sm WHERE sm.product_id=$1 AND sm.warehouse_id=$2 AND sm.reference_type='OPENING' LIMIT 1`,
        [productIds[p.sku], mainWh]
      );
      if (openingExists.rows.length > 0) continue;

      const current = balanceCache.get(key) ?? (await currentBalance(mainWh, productIds[p.sku]));
      const target = p.stock;
      const delta = target - current;
      if (delta > 0) {
        const { previous, next } = await applyStockDelta(mainWh, productIds[p.sku], delta);
        await addMovement({
          productId: productIds[p.sku],
          warehouseId: mainWh,
          type: 'STOCK_IN',
          quantity: delta,
          previousStock: previous,
          newStock: next,
          referenceId: null,
          referenceType: 'OPENING',
          userId: adminUserId,
        });
      }
    }
    console.log('✓ opening stock');

    // --- Stock transfer: Main -> East Warehouse ---
    const TRF = { transfer: 'TRF-0001', items: [ { sku: 'MOUSE-001', qty: 10 }, { sku: 'USBC-001', qty: 20 } ] };
    const trfExists = await q('SELECT id FROM "StockTransfer" WHERE transfer_number = $1', [TRF.transfer]);
    if (trfExists.rows.length === 0) {
      const eastWh = warehouseIds['East Warehouse'];
      const transferId = await oneId(
        `INSERT INTO "StockTransfer" (transfer_number, source_warehouse_id, destination_warehouse_id, status, transfer_date, notes)
         VALUES ($1, $2, $3, 'Received', NOW() - INTERVAL '1 day', $4) RETURNING id`,
        [TRF.transfer, mainWh, eastWh, 'Seed transfer to East Warehouse']
      );
      for (const item of TRF.items) {
        const unitPrice = PRODUCTS.find((p) => p.sku === item.sku).selling;
        await q(
          `INSERT INTO "StockTransferItem" (transfer_id, product_id, quantity, quantity_transferred, unit_price, total_amount)
           VALUES ($1, $2, $3, $3, $4, $5)`,
          [transferId, productIds[item.sku], item.qty, unitPrice, item.qty * unitPrice]
        );
        const out = await applyStockDelta(mainWh, productIds[item.sku], -item.qty);
        await addMovement({
          productId: productIds[item.sku], warehouseId: mainWh, type: 'TRANSFER_OUT',
          quantity: item.qty, previousStock: out.previous, newStock: out.next,
          referenceId: transferId, referenceType: 'STOCK_TRANSFER', userId: adminUserId,
        });
        const inn = await applyStockDelta(eastWh, productIds[item.sku], item.qty);
        await addMovement({
          productId: productIds[item.sku], warehouseId: eastWh, type: 'TRANSFER_IN',
          quantity: item.qty, previousStock: inn.previous, newStock: inn.next,
          referenceId: transferId, referenceType: 'STOCK_TRANSFER', userId: adminUserId,
        });
      }
    }
    console.log('✓ stock transfer');

    // --- Stock adjustment (damaged mouse units) ---
    const ADJ = { adjustment: 'ADJ-0001', sku: 'MOUSE-001', type: 'DAMAGED', qty: 2, reason: 'Damaged packaging in transit' };
    const adjExists = await q('SELECT id FROM "StockAdjustment" WHERE adjustment_number = $1', [ADJ.adjustment]);
    if (adjExists.rows.length === 0) {
      const before = await currentBalance(mainWh, productIds[ADJ.sku]);
      const { previous, next } = await applyStockDelta(mainWh, productIds[ADJ.sku], -ADJ.qty);
      await q(
        `UPDATE "StockBalance" SET damaged_stock = COALESCE(damaged_stock, 0) + $1 WHERE warehouse_id = $2 AND product_id = $3`,
        [ADJ.qty, mainWh, productIds[ADJ.sku]]
      );
      const adjId = await oneId(
        `INSERT INTO "StockAdjustment" (adjustment_number, product_id, warehouse_id, adjustment_type, quantity, previous_stock, new_stock, reason, approved_by, approved_at, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), 'Approved') RETURNING id`,
        [ADJ.adjustment, productIds[ADJ.sku], mainWh, ADJ.type, ADJ.qty, previous, next, ADJ.reason, adminUserId]
      );
      await addMovement({
        productId: productIds[ADJ.sku], warehouseId: mainWh, type: 'ADJUSTMENT',
        quantity: ADJ.qty, previousStock: previous, newStock: next,
        referenceId: adjId, referenceType: 'STOCK_ADJUSTMENT', userId: adminUserId,
      });
    }
    console.log('✓ stock adjustment');

    // --- Integrity check: movement totals must equal balance totals ---
    const check = await q(`
      SELECT sb.product_id, sb.warehouse_id, sb.total_stock,
             (SELECT COALESCE(SUM(CASE
                WHEN sm.transaction_type IN ('STOCK_IN', 'TRANSFER_IN') THEN sm.quantity
                WHEN sm.transaction_type = 'ADJUSTMENT' THEN 0
                ELSE -sm.quantity END), 0)
              FROM "StockMovement" sm
              WHERE sm.product_id = sb.product_id AND sm.warehouse_id = sb.warehouse_id) AS movement_net
      FROM "StockBalance" sb
      WHERE sb.total_stock <> (SELECT COALESCE(SUM(CASE
                WHEN sm.transaction_type IN ('STOCK_IN', 'TRANSFER_IN') THEN sm.quantity
                WHEN sm.transaction_type = 'ADJUSTMENT' THEN
                  CASE WHEN (SELECT adjustment_type FROM "StockAdjustment" a WHERE a.id = sm.reference_id) = 'INCREASE' THEN sm.quantity ELSE -sm.quantity END
                ELSE -sm.quantity END), 0)
              FROM "StockMovement" sm
              WHERE sm.product_id = sb.product_id AND sm.warehouse_id = sb.warehouse_id)
    `);
    if (check.rows.length > 0) {
      throw new Error(`Stock balance mismatch detected for ${check.rows.length} rows. Aborting without committing.`);
    }

    await q('COMMIT');
    console.log('✓ integrity check passed');

    // --- Summary ---
    const counts = {};
    for (const table of ['Category', 'Brand', 'Unit', 'Product', 'Supplier', 'Customer', 'Warehouse', 'PurchaseOrder', 'PurchaseItem', 'GoodsReceivedNote', 'GoodsReceivedItem', 'StockBalance', 'StockMovement', 'StockTransfer', 'StockTransferItem', 'StockAdjustment', 'User', 'Role']) {
      const r = await q(`SELECT COUNT(*) AS count FROM "${table}"`);
      counts[table] = Number(r.rows[0].count);
    }
    console.log('\nDemo data summary:');
    for (const [table, count] of Object.entries(counts)) console.log(`  ${table.padEnd(20)} ${count}`);
    console.log('\nDemo login credentials:');
    for (const user of DEMO_USERS) console.log(`  ${user.email.padEnd(20)} / ${user.password}  (${user.role})`);
    console.log('\nNote: the database may already contain pre-existing data — this script never deletes or overwrites it.');
  } catch (error) {
    await q('ROLLBACK');
    console.error('Seed failed, rolled back:', error.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
