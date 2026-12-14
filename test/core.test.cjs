const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { validateReminder, dueReminders, readState, writeState, conversationPrompt, providerArgs } = require('../src/core.cjs');

test('reminders require a meaningful title and a future date', () => {
  for (const input of [{title:'',due:'2030-01-01'}, {title:'task',due:'invalid'}, {title:'task',due:'2020-01-01'}, {title:'x'.repeat(241),due:'2030-01-01'}]) assert.throws(() => validateReminder(input, Date.parse('2026-01-01')));
  const r = validateReminder({title:'  Drink water  ',due:'2030-01-01T10:00:00Z'}, Date.parse('2026-01-01'));
  assert.equal(r.title,'Drink water'); assert.equal(r.due,'2030-01-01T10:00:00.000Z'); assert.equal(r.notified,false);
});
test('missed reminders catch up but completed and notified reminders do not fire again', () => {
  const items = [ {id:'due',due:'2026-01-01'}, {id:'future',due:'2030-01-01'}, {id:'done',due:'2026-01-01',done:true}, {id:'notified',due:'2026-01-01',notified:true} ];
  assert.deepEqual(dueReminders(items,Date.parse('2027-01-01')).map(r=>r.id),['due']);
});
test('state round trips atomically and corrupted data is preserved', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(),'clippy-test-')); t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  const file = path.join(directory,'state.json'); const initial = readState(file);
  initial.reminders.push(validateReminder({title:'Persistent reminder',due:'2030-01-01'},0)); writeState(file,initial);
  assert.deepEqual(readState(file),initial); assert.equal(fs.existsSync(`${file}.tmp`),false);
  fs.writeFileSync(file,'broken'); assert.throws(()=>readState(file)); assert.equal(fs.readFileSync(file,'utf8'),'broken');
});
test('provider commands have no shell interpolation and retain permission boundaries', () => {
  const codex = providerArgs('codex','C:\\temp\\answer.txt');
  assert.equal(codex[codex.indexOf('--sandbox')+1],'read-only'); assert.ok(codex.includes('--ignore-user-config')); assert.equal(codex.at(-1),'-');
  const claude = providerArgs('claude'); assert.equal(claude[claude.indexOf('--tools')+1],''); assert.ok(claude.includes('--strict-mcp-config')); assert.equal(claude[claude.indexOf('--permission-mode')+1],'dontAsk');
  assert.throws(()=>providerArgs('unknown'));
});
test('restart discards legacy chats and new chat history is never saved',t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'clippy-session-'));t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  const file=path.join(directory,'state.json');
  const legacy={provider:'claude',messages:[{role:'user',content:'private old question'}],reminders:[],position:{x:50,y:60},quiet:true};
  fs.writeFileSync(file,JSON.stringify(legacy));
  const state=readState(file);assert.deepEqual(state.messages,[]);assert.equal(state.provider,'claude');assert.deepEqual(state.position,legacy.position);
  const geminiFile=path.join(directory,'gemini-state.json');
  fs.writeFileSync(geminiFile,JSON.stringify({provider:'gemini',messages:[],reminders:[]}));
  assert.equal(readState(geminiFile).provider,'gemini');
  state.messages.push({role:'user',content:'private new question'});writeState(file,state);
  assert.equal(state.messages.length,1);assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')).messages,[]);assert.deepEqual(readState(file).messages,[]);
  assert.ok(!fs.readFileSync(file,'utf8').includes('private'));
});
test('prompt bounds retained history and does not grant capabilities to chat', () => {
  const prompt = conversationPrompt(Array.from({length:40},(_,i)=>({role:'user',content:`question ${i}`})));
  assert.ok(!prompt.includes('"question 0"')); assert.ok(prompt.includes('question 39')); assert.ok(prompt.includes('You cannot see the screen'));
});
