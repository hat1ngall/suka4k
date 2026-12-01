import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ChatShop} from '../telegram-shop.js';
import {createApp} from '../app.js';
const live=async()=>new Response(JSON.stringify({prices:[],paths:[]}),{headers:{'content-type':'application/json'}});
const action=(shop,id,a)=>shop.handle(id,{action:a});
function findLeaf(n,path=[]){if(n.sourceRow&&n.priceRub>0)return path;for(const [i,c] of (n.children||[]).entries()){const r=findLeaf(c,[...path,i]);if(r)return r;}return null;}
test('chat browsing, fresh prices, isolated persistent carts, quantities and removal',async()=>{
 const carts={},shop=new ChatShop({baseUrl:'https://example.test',carts,fetcher:live});
 const snap=await shop.trees(),p=shop.products.indexOf('Valorant'),path=findLeaf(snap.trees[p]),ref=shop.ref(p,path);
 const menu=await action(shop,1,'catalog');assert.ok(menu[0].reply_markup.inline_keyboard.length);
 assert.ok(!(JSON.stringify(menu).includes('web_app')));
 await action(shop,1,'add:'+ref);await action(shop,1,'add:'+ref);
 assert.equal(carts[1][0].qty,2);assert.equal(carts[2],undefined);
 const restored=new ChatShop({baseUrl:'https://example.test',carts,fetcher:live});
 assert.match((await action(restored,1,'cart'))[0].text,/Итого:/);
 await action(restored,1,'qty:'+carts[1][0].id+':-1');assert.equal(carts[1][0].qty,1);
 await action(restored,1,'remove:'+carts[1][0].id);assert.equal(carts[1].length,0);
});
test('failed price refresh blocks adding and cross-user login cookies do not leak',async()=>{
 const shop=new ChatShop({baseUrl:'https://example.test',fetcher:async(url,options)=>{
  if(url.endsWith('/api/auth/login')){const b=JSON.parse(options.body);assert.equal(b.email,'user@example.test');return new Response(JSON.stringify({user:{nickname:'User'}}),{headers:{'set-cookie':'voreq_session=abc; HttpOnly'}});}
  throw Error('fetch failed');
 }});
 const snap=await shop.trees(),p=shop.products.indexOf('Valorant'),ref=shop.ref(p,findLeaf(snap.trees[p]));
 assert.match((await action(shop,1,'add:'+ref))[0].text,/Нет связи/);assert.equal(shop.carts[1].length,0);
 await action(shop,1,'login');await shop.handle(1,{text:'user@example.test'});assert.equal(shop.isSensitive(1),true);
 await shop.handle(1,{text:'correct-password'});assert.equal(shop.session(1).cookie,'voreq_session=abc');assert.equal(shop.session(2).cookie,'');
 assert.ok(!JSON.stringify(shop.carts).includes('correct-password'));
});
test('Donuts, custom Steam currencies and Stars stay inside chat',async()=>{
 const shop=new ChatShop({baseUrl:'https://example.test',fetcher:live});
 const d=await action(shop,1,'donuts');assert.ok(d[0].reply_markup.inline_keyboard.length>=14);
 await action(shop,1,'custom:Steam:KZT');await shop.handle(1,{text:'500'});
 await action(shop,1,'custom:Telegram Stars:RUB');await shop.handle(1,{text:'100'});
 const cart=await action(shop,1,'cart');assert.match(cart[0].text,/500 KZT/);assert.match(cart[0].text,/150 ₽/);
 assert.ok(!JSON.stringify(cart).includes('web_app'));
 assert.match((await action(shop,1,'checkout'))[0].text,/не подключены/);
});
test('the public catalog API and chat shop use the same current item price',async()=>{
 const app=createApp({query:async sql=>({rows:sql.includes('catalog_item_prices')?[{product_name:'Valorant',source_row:11,price_rub:'777.00'}]:[]})},{production:false});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{const baseUrl='http://127.0.0.1:'+server.address().port;const shop=new ChatShop({baseUrl});const snap=await shop.trees();assert.equal(snap.live,true);const p=shop.products.indexOf('Valorant'),path=findLeaf(snap.trees[p]);assert.equal(shop.priced(snap,{ref:shop.ref(p,path)}).rub,777);}
 finally{await new Promise(r=>server.close(r));}
});
