const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {isolatedCodexEnvironment,createKeyStore,claudeRequest}=require('../src/connectors.cjs');
test('Codex strips inherited provider credentials and uses only the app account directory',()=>{
  const source={PATH:'system',OPENAI_API_KEY:'developer-secret',CODEX_HOME:'developer-home',CODEX_ACCESS_TOKEN:'developer-token',CODEX_API_KEY:'other',ANTHROPIC_API_KEY:'claude-secret',CLAUDE_CODE_OAUTH_TOKEN:'token'};
  const env=isolatedCodexEnvironment(source,'recipient-app-profile');
  assert.deepEqual(env,{PATH:'system',CODEX_HOME:'recipient-app-profile'});assert.equal(source.OPENAI_API_KEY,'developer-secret');
});
test('key store never writes plaintext and refuses unavailable OS encryption',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clippy-key-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'key.secret'),key='sk-ant-unit-test-only-not-real';
  const storage={isEncryptionAvailable:()=>true,encryptString:value=>Buffer.from(value.split('').reverse().join('')),decryptString:value=>value.toString().split('').reverse().join('')};
  const store=createKeyStore(file,storage);assert.equal(store.read(),null);store.save(key);assert.equal(store.read(),key);assert.ok(!fs.readFileSync(file,'utf8').includes(key));store.remove();assert.equal(store.has(),false);
  assert.throws(()=>createKeyStore(file,{isEncryptionAvailable:()=>false}).save(key));
});
test('Claude text and visual guides use the recipient key and the official API',async()=>{
  let request;
  const answer=await claudeRequest({key:'recipient-key',prompt:'hello',image:Buffer.from('image'),schema:{type:'object'},fetchImpl:async(url,options)=>{request={url,options};return {ok:true,json:async()=>({content:[{type:'text',text:'answer'}]})};}});
  assert.equal(answer,'answer');assert.equal(request.url,'https://api.anthropic.com/v1/messages');assert.equal(request.options.headers['x-api-key'],'recipient-key');
  const body=JSON.parse(request.options.body);assert.equal(body.messages[0].content[0].type,'image');assert.equal(body.output_config.format.type,'json_schema');
});
test('Claude authentication failures never echo a key in the error',async()=>{
  await assert.rejects(claudeRequest({key:'secret-sentinel',prompt:'hello',fetchImpl:async()=>({ok:false,status:401})}),error=>!error.message.includes('secret-sentinel')&&error.message.includes('rejected'));
});
