import {test} from 'node:test';
import assert from 'node:assert/strict';
import {showChatScreen} from '../telegram-chat.js';

test('new screens replace previous replies and survive serialized state', async () => {
  const calls = [];
  let nextId = 20;
  const telegram = async (method, body) => {calls.push({method, body}); return method==='sendMessage'?{message_id: nextId++}:true;};
  let state = {screens: {'1': [10,11]}};
  await showChatScreen(telegram,state,{chat:{id:1},message_id:12},null,[{text:'Каталог'}]);
  assert.deepEqual(calls.map(x=>[x.method,x.body.message_id]),[['sendMessage',undefined],['deleteMessage',10],['deleteMessage',11]]);
  assert.deepEqual(state.screens[1],[20]);
  state=JSON.parse(JSON.stringify(state));
  calls.length=0;
  await showChatScreen(telegram,state,{chat:{id:1},message_id:20},{data:'nav'},[{text:'Товар'}]);
  assert.equal(calls.filter(x=>x.method==='deleteMessage').length,1);
  assert.deepEqual(state.screens[1],[21]);
});

test('a failed replacement keeps the previous screen and tolerates expired messages', async () => {
  const state={screens:{'1':[10]}};
  await assert.rejects(showChatScreen(async()=>{throw Error('offline');},state,{chat:{id:1}},null,[{text:'Каталог'}]));
  assert.deepEqual(state.screens[1],[10]);
  await showChatScreen(async method=>{if(method==='deleteMessage')throw Error('too old');return {message_id:20};},state,{chat:{id:1}},null,[{text:'Каталог'}]);
  assert.deepEqual(state.screens[1],[20]);
});
