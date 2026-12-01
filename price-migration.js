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
    const marker = await client.query("INSERT INTO app_data_migrations (name) VALUES ('workbook-sale-prices-2026-11-22') ON CONFLICT DO NOTHING RETURNING name");
    if (marker.rows.length) await client.query(`
      UPDATE catalog_item_prices AS existing SET price_rub = incoming.price_rub, updated_at = NOW()
      FROM jsonb_to_recordset($1::jsonb) AS incoming(product_name text, source_row integer, price_rub numeric)
      WHERE existing.product_name = incoming.product_name AND existing.source_row = incoming.source_row
    `, [JSON.stringify(updates)]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
