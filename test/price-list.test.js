import {test} from 'node:test';
import assert from 'node:assert/strict';
import {priceLists} from '../public/assets/price-list.js';

test('price list preserves product, region, denomination and price',()=>{
 const region=(product,name)=>priceLists[product][name];
 assert.equal(region('Valorant','Россия').find(x=>x.label==='VP 240 россия').priceRub,279);
 assert.equal(region('Fortnite','Турция').find(x=>x.label==='VB 1000 турция').priceRub,499);
 assert.equal(region('Fortnite','Украина').find(x=>x.label==='VB 1000 украина').priceRub,599);
 assert.deepEqual(region('PlayStation Store','Великобритания').map(x=>x.priceRub),[1319,2529,4999,6299,8449,11999,14399,18209,23989]);
 assert.deepEqual(region('PlayStation Store','Индонезия').map(x=>x.priceRub),[579,1299,1729,3429,5729,8539]);
 assert.equal(region('Apex Legends','Xbox').find(x=>x.label==='apex legends xbox 1000').priceRub,879);
 assert.equal(region('Apex Legends','PC').find(x=>x.label==='apex legends pc 1000').priceRub,1349);
 assert.deepEqual(region('Google Play','Япония').filter(x=>x.label.toLowerCase()==='google play япония jpy 1000').map(x=>x.priceRub),[679]);
 assert.ok(Object.values(priceLists).flatMap(Object.values).flat().every(x=>Number.isFinite(x.priceRub)&&x.priceRub>0));
});
