const $ = selector => document.querySelector(selector);
const characterSurface = new URLSearchParams(location.search).get('surface') === 'character';
document.body.classList.toggle('character',characterSurface);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let state, busy = false, animationTimer, currentGuide=null;
const animations = { idle:['35-RESTPOSE',100], thinking:['32-THINKING',4500], alert:['40-ALERT',2400], explain:['34-EXPLAIN',1500], tap:['05-IDLEFINGERTAP',1150] };
function animate(name) {
  if (!characterSurface) { window.clippy.animate(name).catch(()=>{}); return; }
  clearTimeout(animationTimer);
  const [file,duration] = animations[reducedMotion.matches ? 'idle' : name] || animations.idle;
  $('#clippy-image').src = `../assets/clippy/${file}.webp`;
  if (name !== 'idle' && name !== 'thinking' && !reducedMotion.matches) animationTimer = setTimeout(()=>animate('idle'),duration);
}
function showError(message) { $('#error').textContent = message; $('#error').hidden = !message; }
function renderMessages() {
  $('#messages').replaceChildren();
  if(currentGuide) {
    const instruction=document.createElement('div');instruction.className='message';instruction.textContent=currentGuide.instruction;$('#messages').append(instruction);return;
  }
  if(!state) return;
  for (const message of state.messages) {
    const row = document.createElement('div'); row.className = `message ${message.role}`;
    const author = document.createElement('span'); author.className = 'author'; author.textContent = message.role === 'user' ? 'You:' : 'Clippy:';
    row.append(author,document.createTextNode(message.content)); $('#messages').append(row);
  }
  $('#messages').scrollTop = $('#messages').scrollHeight;
}
if (characterSurface) {
  let drag = null;
  const character = $('#character');
  character.onpointerdown = event => {
    if (event.button !== 0) return;
    character.setPointerCapture(event.pointerId);
    drag = { x:event.screenX, y:event.screenY, moved:false };
    window.clippy.drag({phase:'start',x:event.screenX,y:event.screenY}).catch(()=>{});
  };
  character.onpointermove = event => {
    if (!drag) return;
    if (Math.hypot(event.screenX-drag.x,event.screenY-drag.y)>4) drag.moved = true;
    if (drag.moved) { character.classList.add('dragging'); window.clippy.drag({phase:'move',x:event.screenX,y:event.screenY}).catch(()=>{}); }
  };
  const endDrag = async event => {
    if (!drag) return;
    const moved = drag.moved; drag = null;
    if (character.hasPointerCapture(event.pointerId)) character.releasePointerCapture(event.pointerId);
    character.classList.remove('dragging');
    await window.clippy.drag({phase:'end',x:event.screenX,y:event.screenY});
    if (!moved && event.type === 'pointerup') await window.clippy.toggle();
  };
  character.onpointerup = endDrag; character.onpointercancel = endDrag;
  character.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); window.clippy.toggle(); } };
  window.clippy.onAnimation(animate);
  reducedMotion.addEventListener('change',()=>animate('idle'));
  setInterval(()=>{ if ($('#clippy-image').src.includes('35-RESTPOSE') && !reducedMotion.matches) animate('tap'); },60000);
} else {
  let connecting=false;
  function renderConnection(force=false){
    if(!state)return;
    const provider=state.provider,needs=force||!state.providers[provider];
    $('#connect').hidden=!needs;$('#messages').hidden=needs;$('#chat-form').hidden=needs;
    $('#connect-codex').hidden=provider!=='codex';$('#connect-claude').hidden=provider!=='claude';$('#connect-gemini').hidden=provider!=='gemini';
    $('#connect-title').textContent=provider==='codex'?'Connect your Codex account':provider==='gemini'?'Connect your Gemini API key':'Connect your Claude API key';
    $('#disconnect').hidden=!state.providers[provider];
    $('#login-codex').disabled=connecting||!state.codexAvailable;
    $('#login-codex').textContent=connecting?'Waiting for browser sign-in…':'Sign in to Codex';
    $('#cancel-login').hidden=!connecting;
  }
  window.clippy.onConnection(()=>renderConnection(true));
  $('#login-codex').onclick=async()=>{
    connecting=true;$('#provider').disabled=true;showError('');renderConnection();
    try{state=await window.clippy.connectCodex();renderMessages();}
    catch(error){showError(error.message);}
    finally{connecting=false;$('#provider').disabled=false;renderConnection();}
  };
  $('#cancel-login').onclick=()=>window.clippy.cancelLogin();
  $('#connect-claude').onsubmit=async event=>{
    event.preventDefault();showError('');
    try{state=await window.clippy.connectClaude($('#api-key').value);$('#api-key').value='';$('#provider').value=state.provider;renderConnection();renderMessages();}
    catch(error){showError(error.message);}
  };
  $('#connect-gemini').onsubmit=async event=>{
    event.preventDefault();showError('');
    try{state=await window.clippy.connectGemini($('#gemini-api-key').value);$('#gemini-api-key').value='';$('#provider').value=state.provider;renderConnection();renderMessages();}
    catch(error){showError(error.message);}
  };
  $('#get-key').onclick=()=>window.clippy.openKeyPage('claude');
  $('#get-gemini-key').onclick=()=>window.clippy.openKeyPage('gemini');
  $('#disconnect').onclick=async()=>{try{state=await window.clippy.disconnect(state.provider);renderConnection();}catch(error){showError(error.message);}};
  function renderGuide(step) {
    currentGuide=step;
    $('#guide-controls').hidden=!step;
    renderMessages();
    if(!step) return;
    $('#guide-step').textContent=step.done?'Done':`Step ${step.step}`;
    $('#guide-next').hidden=step.done;
  }
  window.clippy.onGuide(renderGuide);
  $('#guide-stop').onclick=()=>window.clippy.guideStop();
  $('#guide-next').onclick=async()=>{
    if(busy) return;
    busy=true; $('#guide-next').disabled=true; $('#provider').disabled=true; $('#send').textContent='Stop';
    $('#status').textContent='Looking…'; animate('thinking'); showError('');
    try {const response=await window.clippy.guideNext();state=response.state;renderMessages();renderGuide(response.guide);}
    catch(error){showError(error.message);}
    finally{busy=false;$('#guide-next').disabled=false;$('#provider').disabled=false;$('#send').textContent='Send';$('#status').textContent='';animate('idle');}
  };
  $('#close').onclick = ()=>window.clippy.collapse(true);
  $('#provider').onchange = async () => {
    try { state = await window.clippy.settings({provider:$('#provider').value}); showError(''); renderConnection(); }
    catch(error) { $('#provider').value = state.provider; showError(error.message); }
  };
  $('#question').onkeydown = event => { if(event.key==='Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); $('#chat-form').requestSubmit(); } };
  $('#chat-form').onsubmit = async event => {
    event.preventDefault();
    if (busy) { await window.clippy.cancel(); return; }
    const text = $('#question').value.trim(); if(!text) return;
    if (!state.providers[state.provider]) { renderConnection(); return; }
    busy = true; $('#send').textContent = 'Stop'; $('#send').setAttribute('aria-label','Stop answer'); $('#provider').disabled = true;
    showError(''); $('#status').textContent = 'Thinking…'; animate('thinking');
    const previous = state.messages; state.messages = [...previous,{role:'user',content:text}]; renderMessages(); $('#question').value='';
    try { const response = await window.clippy.ask(text); state = response.state; renderMessages(); if(response.guide) renderGuide(response.guide); }
    catch(error) { state.messages = previous; renderMessages(); $('#question').value=text; showError(error.message); }
    finally { busy=false; $('#send').textContent='Send'; $('#send').setAttribute('aria-label','Send message'); $('#provider').disabled=false; $('#status').textContent=''; animate('idle'); $('#question').focus(); }
  };
  window.clippy.onShow(()=>$('#question').focus());
  window.clippy.onReminder(reminder=>{ showError(`Reminder: ${reminder.title}`); animate('alert'); });
  (async()=>{ try { state=await window.clippy.state(); $('#provider').value=state.provider; renderMessages(); renderConnection(); } catch(error) { showError(error.message); } })();
}
