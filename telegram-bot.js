import {ChatShop} from './telegram-shop.js';
import {showChatScreen} from './telegram-chat.js';
import {readFile,mkdir,writeFile,rename} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {ProxyAgent,setGlobalDispatcher} from 'undici';
import {createServer} from 'node:net';
if(process.env.TELEGRAM_PROXY_URL)setGlobalDispatcher(new ProxyAgent(process.env.TELEGRAM_PROXY_URL));
const token=process.env.TELEGRAM_BOT_TOKEN;
if(!token||!/^\d+:[A-Za-z0-9_-]+$/.test(token))throw Error('Set TELEGRAM_BOT_TOKEN');
const lock=createServer();
try{await new Promise((ok,fail)=>{lock.once('error',fail);lock.listen(20000+Number(token.split(':')[0])%30000,'127.0.0.1',ok);});}
catch{console.log('Bot is already running, or its local lock port is busy.');process.exit(1);}
const file=resolve(process.env.TELEGRAM_STATE_FILE||'.bot-state/carts.json');
let state={offset:0,carts:{}};
try{state=JSON.parse(await readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw Error('Cannot read bot state');}
async function save(){await mkdir(dirname(file),{recursive:true});await writeFile(file+'.tmp',JSON.stringify(state),{mode:0o600});await rename(file+'.tmp',file);}
const photoIds=new Map();
async function telegram(method,body){
 const originalPhoto=method==='sendPhoto'?body.photo:null;
 let request;
 if(originalPhoto&&!photoIds.has(originalPhoto)){
  const form=new FormData();
  for(const [key,value] of Object.entries(body))if(key!=='photo'&&value!==undefined)form.append(key,typeof value==='object'?JSON.stringify(value):String(value));
  form.append('photo',new Blob([await readFile(originalPhoto)],{type:'image/jpeg'}),'category.jpg');
  request={body:form};
 }else request={headers:{'content-type':'application/json'},body:JSON.stringify(originalPhoto?{...body,photo:photoIds.get(originalPhoto)}:body)};
 const response=await fetch(`https://api.telegram.org/bot${token}/${method}`,{method:'POST',...request,signal:AbortSignal.timeout(40000)});
 const result=await response.json();if(!response.ok||!result.ok)throw Error(`Telegram ${method}: HTTP ${response.status}, code ${result.error_code||'unknown'}`);if(originalPhoto&&result.result?.photo?.length)photoIds.set(originalPhoto,result.result.photo.at(-1).file_id);return result.result;
}
const shop=new ChatShop({baseUrl:process.env.TELEGRAM_SITE_URL||process.env.TELEGRAM_MINI_APP_URL||'https://suka4k-ik4i.onrender.com',carts:state.carts,save});
await telegram('setMyCommands',{commands:[{command:'start',description:'Главное меню'},{command:'catalog',description:'Каталог'},{command:'cart',description:'Корзина'},{command:'account',description:'Аккаунт'},{command:'help',description:'Помощь'}]});
await telegram('setChatMenuButton',{menu_button:{type:'commands'}});
await telegram('setMyDescription',{description:'Mupple 💜 Каталог, товары, корзина и аккаунт прямо в чате. Нажми Start и выбирай нужный раздел кнопками.'});
await telegram('setMyShortDescription',{short_description:'Mupple 💜 Товары и корзина прямо в чате Telegram.'});
console.log('Mupple chat shop started');
for(;;){try{
 const updates=await telegram('getUpdates',{offset:state.offset,timeout:25,allowed_updates:['message','callback_query']});
 for(const update of updates){const cb=update.callback_query,m=cb?.message||update.message;
  if(m?.chat?.type==='private'&&(!cb||cb.from.id===m.chat.id)){
   if(cb)await telegram('answerCallbackQuery',{callback_query_id:cb.id}).catch(()=>{});
   // Remove incoming commands and form input, including passwords, immediately.
   if(!cb)await telegram('deleteMessage',{chat_id:m.chat.id,message_id:m.message_id}).catch(()=>{});
   try{const replies=await shop.handle(m.chat.id,cb?{action:cb.data}:{text:m.text||''});await showChatScreen(telegram,state,m,cb,replies);}
   catch{await showChatScreen(telegram,state,m,cb,[{text:'Не удалось выполнить действие. Попробуй /start.'}]).catch(()=>{});}
  }
  state.offset=update.update_id+1;await save();
 }
}catch(error){console.error('Bot connection error:',error.message);await new Promise(r=>setTimeout(r,5000));}}
