import {test} from 'node:test';
import assert from 'node:assert/strict';
import {priceLists} from '../public/assets/price-list.js';
import {applyWorkbookPriceMigration} from '../price-migration.js';

test('workbook prices remain attached to the correct products and regions', () => {
  const price = (product, group, label) => priceLists[product][group].find(item => item.label === label)?.priceRub;
  assert.equal(price('Valorant', 'Россия', 'VP 240 россия'), 279);
  assert.equal(price('Valorant', 'Украина', 'VP 240 украина'), 279);
  assert.equal(price('Apple', 'Россия', 'apple россия 1000'), 1449);
  assert.equal(price('PlayStation Store', 'Польша', 'ps 50 PLN польша'), 1379);
  assert.equal(price('Apex Legends', 'PC', 'apex legends pc 1000'), 1349);
  assert.equal(price('Fortnite', 'Турция', 'VB 1000 турция'), 499);
  assert.equal(price('Fortnite', 'Украина', 'VB 1000 украина'), 599);
});

test('the import updates existing admin item prices once, preserving later edits', async () => {
  const applied = new Set();
  const calls = [];
  const client = {
    async query(sql, args) {
      calls.push({sql, args});
      if (sql.startsWith('INSERT INTO app_data_migrations')) {
        if (applied.has(args[0])) return {rows: []};
        applied.add(args[0]);
        return {rows: [{name: args[0]}]};
      }
      return {rows: []};
    },
    release() {}
  };
  const pool = {connect: async () => client};
  await applyWorkbookPriceMigration(pool);
  await applyWorkbookPriceMigration(pool);
  const updates = calls.filter(call => call.sql.includes('UPDATE catalog_item_prices'));
  assert.equal(updates.length, 4);
  const rows = JSON.parse(updates[0].args[0]);
  assert.ok(rows.some(row => row.product_name === 'Valorant' && row.source_row === 11 && row.price_rub === 279));
  assert.ok(rows.some(row => row.product_name === 'Fortnite' && row.source_row === 2 && row.price_rub === 499));
  const additional = JSON.parse(updates[1].args[0]);
  assert.equal(additional.length, 23);
  assert.ok(additional.some(row => row.product_name === 'Fortnite' && row.source_row === 3 && row.price_rub === 1279));
  const confirmed = JSON.parse(updates[2].args[0]);
  assert.equal(confirmed.length, 11);
  assert.ok(confirmed.some(row => row.product_name === 'PlayStation Store' && row.source_row === 345 && row.price_rub === 1989));
  assert.ok(confirmed.some(row => row.product_name === 'Google Play' && row.source_row === 632 && row.price_rub === 1769));
  const fortnite = JSON.parse(updates[3].args[0]);
  assert.deepEqual(fortnite.map(row => [row.source_row, row.price_rub]), [[2,499],[6,599]]);
});
