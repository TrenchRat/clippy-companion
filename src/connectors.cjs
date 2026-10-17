const fs=require('node:fs');
const path=require('node:path');

function isolatedCodexEnvironment(environment,home) {
  const clean={...environment};
  for(const key of Object.keys(clean)) if(/^(OPENAI_|CODEX_|ANTHROPIC_|CLAUDE_)/i.test(key)) delete clean[key];
  clean.CODEX_HOME=home;
  return clean;
}
function bundledCodex() {
  if(process.platform!=='win32' || process.arch!=='x64') return null;
  try {
    const packageDirectory=path.dirname(require.resolve('@openai/codex-win32-x64/package.json'));
    const candidate=path.join(packageDirectory,'vendor','x86_64-pc-windows-msvc','bin','codex.exe');
    const unpacked=candidate.replace(`${path.sep}app.asar${path.sep}`,`${path.sep}app.asar.unpacked${path.sep}`);
    return fs.existsSync(unpacked)?unpacked:fs.existsSync(candidate)?candidate:null;
  } catch {return null;}
}
function createKeyStore(file,safeStorage) {
  return {
    has:()=>fs.existsSync(file),
    read:()=>{
      if(!fs.existsSync(file)) return null;
      if(!safeStorage.isEncryptionAvailable()) throw new Error('Windows credential encryption is unavailable.');
      return safeStorage.decryptString(fs.readFileSync(file));
    },
    save:key=>{
      if(typeof key!=='string'||!/^sk-ant-[\w-]{12,}$/.test(key.trim())||key.length>1000) throw new Error('Enter a valid Anthropic API key.');
      if(!safeStorage.isEncryptionAvailable()) throw new Error('Windows credential encryption is unavailable.');
      fs.mkdirSync(path.dirname(file),{recursive:true});
      fs.writeFileSync(file,safeStorage.encryptString(key.trim()),{mode:0o600});
    },
    remove:()=>{if(fs.existsSync(file))fs.unlinkSync(file);}
  };
}
async function claudeRequest({key,prompt,image,schema,signal,fetchImpl=fetch}) {
  if(!key) throw new Error('Connect your own Claude API key first.');
  const content=[];
  if(image) content.push({type:'image',source:{type:'base64',media_type:'image/png',data:image.toString('base64')}});
  content.push({type:'text',text:prompt});
  const body={model:'claude-sonnet-5-5',max_tokens:2048,messages:[{role:'user',content}]};
  if(schema) body.output_config={format:{type:'json_schema',schema}};
  let response;
  try {response=await fetchImpl('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01'},body:JSON.stringify(body),signal});}
  catch(error){if(signal?.aborted)throw new Error('Answer stopped.');throw new Error('Claude could not be reached. Check your internet connection.');}
  if(!response.ok){
    if(response.status===401||response.status===403)throw new Error('Claude rejected this API key. Reconnect with a valid key.');
    if(response.status===429)throw new Error('Claude API limit reached. Check your API usage or try again later.');
    throw new Error(`Claude API request failed (${response.status}). Check your API credits and model access.`);
  }
  const data=await response.json();
  const text=(data.content||[]).filter(c=>c.type==='text').map(c=>c.text).join('\n').trim();
  if(!text)throw new Error('Claude returned no text. Try again.');
  return text;
}
module.exports={isolatedCodexEnvironment,bundledCodex,createKeyStore,claudeRequest};
