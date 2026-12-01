import {priceLists} from './public/assets/price-list.js';
import {workbookSalePrices} from './public/assets/workbook-sale-prices.js';

// Apply the imported prices once to existing per-item overrides. Subsequent
// changes made through the admin panel remain in control of the price.
export async function applyWorkbookPriceMigration(pool) {
  const updates = [];
  for (const [productName, groups] of Object.entries(priceLists)) {
    for (const entries of Object.values(groups)) for (const entry of entries) {
      if (workbookSalePrices.has(entry.sourceRow)) updates.push({
        product_name: productName, source_row: entry.sourceRow,
        price_rub: workbookSalePrices.get(entry.sourceRow)
      });
    }
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('CREATE TABLE IF NOT EXISTS app_data_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');
    const additionalRows = new Set([3,4,5,7,8,9,918,919,920,924,925,926,927,928,929,930,931,932,964,965,966,967,968]);
    const confirmedRows = new Set([345,351,352,632,633,634,635,636,637,638,639]);
    const fortniteRows = new Set([2,6]);
    const migrations = [
      ['workbook-sale-prices-2026-11-22', updates],
      ['workbook-sale-prices-additional-2026-12-01', updates.filter(row => additionalRows.has(row.source_row))],
      ['workbook-sale-prices-confirmed-2026-12-01', updates.filter(row => confirmedRows.has(row.source_row))],
      ['workbook-fortnite-1000-2026-12-01', updates.filter(row => fortniteRows.has(row.source_row))]
    ];
    for (const [name, rows] of migrations) {
      const marker = await client.query('INSERT INTO app_data_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING RETURNING name', [name]);
      if (marker.rows.length) await client.query(`
        UPDATE catalog_item_prices AS existing SET price_rub = incoming.price_rub, updated_at = NOW()
        FROM jsonb_to_recordset($1::jsonb) AS incoming(product_name text, source_row integer, price_rub numeric)
        WHERE existing.product_name = incoming.product_name AND existing.source_row = incoming.source_row
      `, [JSON.stringify(rows)]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
