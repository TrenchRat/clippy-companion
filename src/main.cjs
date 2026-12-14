const { app, BrowserWindow, ipcMain, screen, desktopCapturer, Tray, Menu, nativeImage, Notification, globalShortcut, powerMonitor, safeStorage, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { validateReminder, dueReminders, readState, writeState, conversationPrompt, providerArgs } = require('./core.cjs');
const { bubblePosition } = require('./position.cjs');
const {schema:guideSchema,wantsGuide,parseStep,targetBounds,guidePrompt} = require('./guide.cjs');
const {isolatedCodexEnvironment,bundledCodex,createKeyStore,claudeRequest,geminiRequest}=require('./connectors.cjs');

const root = path.resolve(__dirname, '..');
const smoke = process.argv.includes('--smoke-test');
const outputRoot=app.isPackaged?path.join(app.getPath('temp'),'clippy-release-verification'):root;
app.setPath('userData',smoke?path.join(outputRoot,'test-output','profile'):path.join(app.getPath('appData'),'ClippyCompanion'));
let win, pet, tray, state, file, active, tickTimer, dragOrigin;
let quitting = false;
let guideSession=null, guideEpoch=0, highlight, guideAnimation, guideBusy=false, guideFixture;
const pageUrl = pathToFileURL(path.join(__dirname, 'index.html')).href;
const ownsInstance = app.requestSingleInstanceLock();
if (!ownsInstance && !smoke) app.quit();
const logDirectory = path.join(app.getPath('userData'), 'logs');
fs.mkdirSync(logDirectory, {recursive:true});
function startupLog(message) { fs.appendFileSync(path.join(logDirectory,'startup.log'), `${new Date().toISOString()} ${message}\n`); }

const providers = {};
let keyStore, geminiKeyStore, codexHome, loginProcess=null;
let connected={codex:false,claude:false,gemini:false};
function codexEnvironment(){return isolatedCodexEnvironment(process.env,codexHome);}
async function refreshConnections(){
  connected.claude=keyStore.has();
  connected.gemini=geminiKeyStore.has();
  connected.codex=false;
  if(providers.codex) {
    connected.codex=await new Promise(resolve=>{
      const child=spawn(providers.codex,['-c','cli_auth_credentials_store="file"','login','status'],{env:codexEnvironment(),windowsHide:true,stdio:'ignore'});
      const timer=setTimeout(()=>{child.kill();resolve(false);},8000);
      child.once('error',()=>{clearTimeout(timer);resolve(false);});child.once('close',code=>{clearTimeout(timer);resolve(code===0);});
    });
  }
  return publicState();
}
function requireConnection(provider){
  if(!connected[provider]){
    const label=provider==='codex'?'Codex account':provider==='gemini'?'Gemini API key':'Claude API key';
    throw new Error(`Connect your own ${label} first.`);
  }
}
function save() { writeState(file, state); }
function publicState() { return { ...state, providers:{...connected}, busy:!!active, codexAvailable:!!providers.codex }; }
function anchorBubble() {
  const bounds = pet.getBounds();
  const position = bubblePosition(bounds, screen.getDisplayMatching(bounds).workArea);
  win.setPosition(position.x, position.y);
}
function show() {
  if (!win || win.isDestroyed()) return;
  anchorBubble(); pet.showInactive();
  win.restore(); pet.restore();
  win.show(); win.focus(); win.webContents.send('show-bubble');
  startupLog(`show: dialogue=${win.isVisible()} character=${pet.isVisible()} position=${JSON.stringify(pet.getBounds())}`);
}
function recover() {
  if (!pet || pet.isDestroyed()) return;
  const pointer=screen.getCursorScreenPoint();
  const area=screen.getDisplayNearestPoint(pointer).workArea;
  pet.setPosition(Math.round(Math.max(area.x,Math.min(pointer.x+20,area.x+area.width-180))),Math.round(Math.max(area.y,Math.min(pointer.y+20,area.y+area.height-150))));
  const bounds=pet.getBounds(); state.position={x:bounds.x,y:bounds.y}; save(); show();
}

function terminate() {
  if (!active) return;
  active.cancelled = true;
  if(active.abort){active.abort.abort();return;}
  if (process.platform === 'win32' && active.child.pid) {
    const killer = spawn('taskkill.exe', ['/pid', String(active.child.pid), '/T', '/F'], { windowsHide: true });
    killer.on('error', () => active?.child.kill());
  } else active.child.kill('SIGTERM');
}

async function runProvider(provider,prompt,options={}) {
  requireConnection(provider);
  if(provider==='claude'||provider==='gemini') {
    const controller=new AbortController(); const operation={abort:controller,cancelled:false};active=operation;
    const timer=setTimeout(()=>controller.abort(),120000);
    const request=provider==='gemini'?geminiRequest:claudeRequest;
    const store=provider==='gemini'?geminiKeyStore:keyStore;
    try{return await request({key:store.read(),prompt,image:options.screenshot,schema:options.schema,signal:controller.signal});}
    finally{clearTimeout(timer);if(active===operation)active=null;}
  }
  const directory=fs.mkdtempSync(path.join(app.getPath('temp'),'clippy-provider-'));
  try{
    const answerFile=path.join(directory,'answer.txt'); const args=providerArgs('codex',answerFile);
    args.splice(args.length-1,0,'-c','cli_auth_credentials_store="file"');
    if(options.imagePath)args.splice(args.length-1,0,'--image',options.imagePath);
    if(options.schema){const schemaFile=path.join(directory,'schema.json');fs.writeFileSync(schemaFile,JSON.stringify(options.schema));args.splice(args.length-1,0,'--output-schema',schemaFile);}
    const cwd=path.join(app.getPath('userData'),'assistant-workspace');fs.mkdirSync(cwd,{recursive:true});
    const child=spawn(providers.codex,args,{cwd,env:codexEnvironment(),windowsHide:true,shell:false,stdio:['pipe','pipe','pipe']});
    const operation={child,cancelled:false};active=operation;let errors='';child.stderr.on('data',d=>errors=(errors+d).slice(-3000));child.stdout.on('data',()=>{});child.stdin.on('error',()=>{});child.stdin.end(prompt);
    const timer=setTimeout(()=>terminate(),180000);
    try{
      await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',code=>code===0?resolve():reject(new Error(operation.cancelled?'Answer stopped.':`Codex could not answer. Check your connection or account limits. ${errors.slice(-1000)}`)));});
      if(operation.cancelled)throw new Error('Answer stopped.');
      const answer=fs.readFileSync(answerFile,'utf8').trim();if(!answer)throw new Error('Codex returned no answer.');return answer;
    }finally{clearTimeout(timer);if(active===operation)active=null;}
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
}

function stopGuide() {
  if(guideSession && active) terminate();
  guideEpoch++; guideSession=null; clearInterval(guideAnimation);
  if(highlight && !highlight.isDestroyed()) highlight.hide();
  if(win && !win.isDestroyed()) win.webContents.send('guide-step',null);
}

async function captureGuideScreen(directory) {
  if(smoke && guideFixture) {
    const screenshot=(await guideFixture.webContents.capturePage()).toPNG();
    const imagePath=path.join(directory,'screen.png');fs.writeFileSync(imagePath,screenshot);
    return {screenshot,imagePath,bounds:guideFixture.getBounds()};
  }
  const display=screen.getDisplayMatching(pet.getBounds());
  const visible={bubble:win.isVisible(),pet:pet.isVisible()};
  win.hide(); pet.hide(); highlight.hide();
  try {
    await new Promise(resolve=>setTimeout(resolve,220));
    const sources=await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width:1800,height:1200},fetchWindowIcons:false});
    const source=sources.find(s=>s.display_id===String(display.id));
    if(!source || source.thumbnail.isEmpty()) throw new Error('The screen could not be captured. Try again with the target app visible.');
    const screenshot=source.thumbnail.toPNG();
    const imagePath=path.join(directory,'screen.png'); fs.writeFileSync(imagePath,screenshot);
    return {imagePath,screenshot,bounds:display.bounds};
  } finally { if(visible.pet) pet.showInactive(); if(visible.bubble) win.showInactive(); }
}

function pointAt(step,bounds) {
  clearInterval(guideAnimation); highlight.hide();
  if(!step.target) { show(); return; }
  const target=targetBounds(step.target,bounds);
  highlight.setBounds({x:target.x-6,y:target.y-6,width:target.width+12,height:target.height+12});
  highlight.showInactive();
  const area=screen.getDisplayMatching(bounds).workArea;
  const left=target.x-185;
  const destination={x:Math.round(Math.max(area.x,Math.min(left>=area.x?left:target.x+target.width+12,area.x+area.width-180))),y:Math.round(Math.max(area.y,Math.min(target.y+target.height/2-75,area.y+area.height-150)))};
  const origin=pet.getBounds(); const started=Date.now();
  const reduced= !require('electron').systemPreferences.getAnimationSettings().shouldRenderRichAnimation;
  const move=()=>{
    const progress=reduced?1:Math.min(1,(Date.now()-started)/500); const eased=1-(1-progress)**3;
    pet.setPosition(Math.round(origin.x+(destination.x-origin.x)*eased),Math.round(origin.y+(destination.y-origin.y)*eased));
    if(progress===1) { clearInterval(guideAnimation); guideAnimation=null; }
  };
  pet.showInactive(); win.showInactive(); guideAnimation=setInterval(move,16); move();
}

async function guideQuestion(goal, continuing=false, fixtureCapture=null) {
  if(active || guideBusy) throw new Error('Wait for this step or stop the current answer.');
  if(!continuing) { stopGuide(); guideSession={goal,history:[],provider:state.provider}; }
  if(!guideSession) throw new Error('Ask Clippy to show you something first.');
  const epoch=guideEpoch; guideBusy=true;
  const provider=guideSession.provider, executable=providers[provider];
  const directory=fs.mkdtempSync(path.join(app.getPath('temp'),'clippy-guide-'));
  try {
    requireConnection(provider);
    const capture=fixtureCapture || await captureGuideScreen(directory);
    if(epoch!==guideEpoch) throw new Error('Walkthrough stopped.');
    const prompt=guidePrompt(guideSession.goal,guideSession.history);
    const raw=await runProvider(provider,prompt,{imagePath:capture.imagePath,screenshot:capture.screenshot,schema:guideSchema});
    if(epoch!==guideEpoch)throw new Error('Walkthrough stopped.');
    {
      const step=parseStep(raw);
      guideSession.history.push(step.instruction);
      const guide={...step,step:guideSession.history.length};
      pointAt(step,capture.bounds); win.webContents.send('guide-step',guide);
      if(!continuing) state.messages.push({role:'user',content:goal});
      state.messages.push({role:'assistant',content:step.instruction,provider}); state.messages=state.messages.slice(-100); save();
      return {answer:step.instruction,state:publicState(),guide};
    }
  } catch(error) { if(epoch===guideEpoch) highlight.hide(); throw error; }
  finally {guideBusy=false;fs.rmSync(directory,{recursive:true,force:true});}
}

async function ask(text) {
  if (active) throw new Error('I’m still thinking. Stop this answer before starting another.');
  if (typeof text !== 'string' || !text.trim() || text.length > 12000) throw new Error('Ask a question of 1–12,000 characters.');
  if(wantsGuide(text)) return guideQuestion(text);
  if(guideSession) stopGuide();
  const provider=state.provider;
  requireConnection(provider);
  const messages=[...state.messages,{role:'user',content:text.trim()}];
  const answer=await runProvider(provider,conversationPrompt(messages));
  state.messages=[...messages,{role:'assistant',content:answer,provider}].slice(-100);save();
  return {answer,state:publicState()};
}

function tick() {
  for (const reminder of dueReminders(state.reminders)) {
    try {
      show();
      win.webContents.send('reminder', reminder);
      if (Notification.isSupported()) {
        const notice = new Notification({ title: 'Clippy reminder', body: reminder.title, silent: state.quiet });
        notice.on('click', show); notice.show();
      }
      reminder.notified = true; save();
    } catch (error) { console.error('Reminder delivery:', error.message); }
  }
}

function handle(name, callback) {
  ipcMain.handle(name, (event, ...args) => {
    if (![win.webContents, pet.webContents].includes(event.sender) || ![pageUrl, `${pageUrl}?surface=character`].includes(event.senderFrame.url)) throw new Error('Unknown caller.');
    return callback(...args);
  });
}

app.whenReady().then(async () => {
  if (!ownsInstance && !smoke) return;
  startupLog('Starting '+app.getPath('userData'));
  app.setAppUserModelId('Clippy.Companion');
  file = path.join(app.getPath('userData'), 'companion.json');
  try { state = readState(file); } catch (error) {
    require('electron').dialog.showErrorBox('Clippy could not read saved data', `${error.message}\n${file}`); app.quit(); return;
  }
  save(); // Remove legacy saved conversation history at startup.
  codexHome=path.join(app.getPath('userData'),'codex');fs.mkdirSync(codexHome,{recursive:true});
  keyStore=createKeyStore(path.join(app.getPath('userData'),'claude.secret'),safeStorage);
  geminiKeyStore=createKeyStore(path.join(app.getPath('userData'),'gemini.secret'),safeStorage,{pattern:/^AIza[A-Za-z0-9_-]{20,}$/,invalidMessage:'Enter a valid Gemini API key.'});
  providers.codex=bundledCodex();
  await refreshConnections();
  const area = screen.getPrimaryDisplay().workArea;
  const windowOptions = { frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: true, show: false, hasShadow: false, backgroundColor: '#00000000', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } };
  win = new BrowserWindow({ ...windowOptions, width: 320, height: 280 });
  const savedPosition = state.position;
  const visiblePosition = savedPosition && Number.isFinite(savedPosition.x) && Number.isFinite(savedPosition.y) && screen.getAllDisplays().some(d => savedPosition.x >= d.workArea.x && savedPosition.y >= d.workArea.y && savedPosition.x + 180 <= d.workArea.x + d.workArea.width && savedPosition.y + 150 <= d.workArea.y + d.workArea.height);
  pet = new BrowserWindow({ ...windowOptions, width: 180, height: 150, x: visiblePosition ? savedPosition.x : area.x + area.width - 210, y: visiblePosition ? savedPosition.y : area.y + area.height - 180 });
  highlight = new BrowserWindow({...windowOptions,width:100,height:60,focusable:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  highlight.setIgnoreMouseEvents(true); highlight.setAlwaysOnTop(true,'screen-saver');
  await highlight.loadFile(path.join(__dirname,'highlight.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => { if (url !== pageUrl) event.preventDefault(); });
  win.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  pet.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  pet.webContents.on('will-navigate', event => event.preventDefault());
  pet.on('move', () => { if (!win.isDestroyed()) anchorBubble(); });
  win.on('close', event => { if (!quitting && !smoke) { event.preventDefault(); win.hide(); } });
  handle('state', publicState);
  handle('connection:status',refreshConnections);
  handle('connection:claude',async key=>{
    keyStore.save(key);connected.claude=true;state.provider='claude';save();return publicState();
  });
  handle('connection:gemini',async key=>{
    geminiKeyStore.save(key);connected.gemini=true;state.provider='gemini';save();return publicState();
  });
  handle('connection:codex',async()=>{
    if(loginProcess)throw new Error('Codex sign-in is already open in your browser.');
    if(!providers.codex)throw new Error('The bundled Codex runtime is missing. Reinstall Clippy.');
    loginProcess=spawn(providers.codex,['-c','cli_auth_credentials_store="file"','login'],{env:codexEnvironment(),windowsHide:true,shell:false,stdio:['ignore','pipe','pipe']});
    let loginOutput=''; const track=data=>{loginOutput=(loginOutput+data).slice(-10000);};loginProcess.stdout.on('data',track);loginProcess.stderr.on('data',track);
    const child=loginProcess;
    const timer=setTimeout(()=>child.kill(),300000);
    try{
      await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',code=>code===0?resolve():reject(new Error('Codex sign-in did not complete. Try again.')));});
      await refreshConnections();if(!connected.codex)throw new Error('Codex sign-in could not be verified.');
      state.provider='codex';save();return publicState();
    }finally{clearTimeout(timer);loginProcess=null;}
  });
  handle('connection:cancel',()=>{if(loginProcess)loginProcess.kill();return true;});
  handle('connection:disconnect',async provider=>{
    if(active||guideBusy)throw new Error('Stop the current response first.');
    if(provider==='claude')keyStore.remove();
    else if(provider==='gemini')geminiKeyStore.remove();
    else if(provider==='codex'){
      const auth=path.join(codexHome,'auth.json');if(fs.existsSync(auth))fs.unlinkSync(auth);
    }else throw new Error('Unknown provider.');
    return refreshConnections();
  });
  handle('connection:key-page',provider=>shell.openExternal(provider==='gemini'?'https://aistudio.google.com/apikey':'https://platform.claude.com/settings/keys'));
  handle('ask', ask);
  handle('cancel', () => { terminate(); if(guideSession) stopGuide(); return true; });
  handle('guide:next', () => guideQuestion('',true));
  handle('guide:stop', () => { terminate(); stopGuide(); return true; });
  handle('settings', input => {
    if (input?.provider !== undefined) {
      if (!['codex', 'claude', 'gemini'].includes(input.provider)) throw new Error('Choose Codex, Claude, or Gemini.');
      state.provider = input.provider;
    }
    if (typeof input?.quiet === 'boolean') state.quiet = input.quiet;
    save(); return publicState();
  });
  handle('reminder:add', input => { if (state.reminders.length >= 1000) throw new Error('Your reminder list is full.'); const reminder = validateReminder(input); state.reminders.push(reminder); save(); return publicState(); });
  handle('reminder:finish', id => { const reminder = state.reminders.find(r => r.id === id); if (!reminder) throw new Error('Reminder was not found.'); state.reminders = state.reminders.filter(r => r.id !== id); save(); return publicState(); });
  handle('chat:clear', () => { if (active) throw new Error('Stop the current answer first.'); state.messages = []; save(); return publicState(); });
  handle('collapse', collapsed => { if (collapsed === true) { win.hide(); stopGuide(); } else show(); });
  handle('toggle', () => { if (win.isVisible()) {stopGuide();win.hide();} else show(); });
  handle('drag', point => {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || Math.abs(point.x) > 100000 || Math.abs(point.y) > 100000) throw new Error('Invalid pointer position.');
    if (point.phase === 'start') { clearInterval(guideAnimation); dragOrigin = { pointer: point, bounds: pet.getBounds() }; }
    else if (point.phase === 'move' && dragOrigin) {
      const x = Math.round(dragOrigin.bounds.x + point.x - dragOrigin.pointer.x);
      const y = Math.round(dragOrigin.bounds.y + point.y - dragOrigin.pointer.y);
      pet.setPosition(x, y);
    } else if (point.phase === 'end') {
      if (dragOrigin) { const bounds = pet.getBounds(); state.position = { x: bounds.x, y: bounds.y }; save(); }
      dragOrigin = null;
    }
  });
  handle('animation', name => { if (['idle','thinking','alert','explain'].includes(name)) pet.webContents.send('animation', name); });
  handle('hide', () => { stopGuide(); win.hide(); pet.hide(); });
  // Draw a high-contrast paperclip directly into a 32px BGRA tray bitmap.
  const pixels = Buffer.alloc(32*32*4);
  const points = [[20,10],[20,23],[18,26],[13,26],[10,23],[10,8],[12,5],[18,5],[23,9],[23,23],[20,29],[12,29],[6,24],[6,9]];
  for(let y=0;y<32;y++) for(let x=0;x<32;x++) {
    let distance = Infinity;
    for(let i=1;i<points.length;i++) {
      const [ax,ay]=points[i-1], [bx,by]=points[i];
      const t=Math.max(0,Math.min(1,((x-ax)*(bx-ax)+(y-ay)*(by-ay))/((bx-ax)**2+(by-ay)**2)));
      distance=Math.min(distance,Math.hypot(x-ax-t*(bx-ax),y-ay-t*(by-ay)));
    }
    const offset=(y*32+x)*4;
    const ink=distance<1.35;
    pixels[offset]=ink?255:128; pixels[offset+1]=ink?255:0; pixels[offset+2]=ink?255:0; pixels[offset+3]=255;
  }
  const icon = nativeImage.createFromBitmap(pixels,{width:32,height:32,scaleFactor:1});
  if(icon.isEmpty()) throw new Error('Clippy tray icon could not be created.');
  tray = new Tray(icon); tray.setToolTip('Clippy — an old friend, a new brain');
  const companionMenu = Menu.buildFromTemplate([{ label: 'Talk to Clippy', click: show }, { label:'Connect accounts…',click:()=>{show();win.webContents.send('connection-ui');} }, { label: 'Hide Clippy', click: () => { stopGuide(); win.hide(); pet.hide(); } }, { type: 'separator' }, { label: 'Quit Clippy', click: () => { quitting = true; app.quit(); } }]);
  tray.setContextMenu(companionMenu);
  pet.webContents.on('context-menu', () => companionMenu.popup({window:pet}));
  tray.on('double-click', show);
  startupLog('Shortcut registered: '+globalShortcut.register('Alt+Shift+C', recover));
  await Promise.all([win.loadFile(path.join(__dirname, 'index.html')), pet.loadFile(path.join(__dirname, 'index.html'), { query: { surface: 'character' } })]);
  anchorBubble();
  if (smoke) {
    const output = path.join(outputRoot, 'test-output'); fs.mkdirSync(output, { recursive: true });
    try {
      await new Promise(resolve => setTimeout(resolve, 4700));
      const result = await win.webContents.executeJavaScript(`(async () => {
        const initial = await window.clippy.state();
        const original = initial.provider;
        document.querySelector('#provider').value = original === 'codex' ? 'claude' : 'codex';
        document.querySelector('#provider').dispatchEvent(new Event('change'));
        await new Promise(r => setTimeout(r,100));
        if ((await window.clippy.state()).provider === original) throw new Error('Provider switch failed');
        await window.clippy.settings({provider:original});
        document.querySelector('#provider').value = original;
        document.querySelector('#provider').dispatchEvent(new Event('change'));
        await new Promise(r=>setTimeout(r,100));
        const overflow = document.documentElement.scrollWidth > innerWidth;
        return { providers: initial.providers, providerSwitch: true, overflow, title: document.title };
      })()`);
      if (result.overflow) throw new Error(JSON.stringify(result));
      if(connected.codex||connected.claude||connected.gemini) throw new Error('Clean install unexpectedly has a connected provider');
      result.cleanInstallDisconnected=true;
      result.bundledCodex=!!providers.codex;
      if(!providers.codex)throw new Error('Bundled Codex runtime not found');
      const testKey='sk-ant-smoke-test-only-not-real';
      keyStore.save(testKey);
      if(keyStore.read()!==testKey||fs.readFileSync(path.join(app.getPath('userData'),'claude.secret')).includes(Buffer.from(testKey)))throw new Error('Windows key encryption failed');
      keyStore.remove();
      const geminiTestKey='AIzaSmokeTestOnlyNotReal123';
      geminiKeyStore.save(geminiTestKey);
      if(geminiKeyStore.read()!==geminiTestKey||fs.readFileSync(path.join(app.getPath('userData'),'gemini.secret')).includes(Buffer.from(geminiTestKey)))throw new Error('Windows Gemini key encryption failed');
      geminiKeyStore.remove();result.windowsCredentialEncryption=true;
      result.trayIcon = { empty:icon.isEmpty(), size:icon.getSize(), contextMenuOnCharacter:true };
      const before = pet.getBounds();
      for (let i=0;i<5;i++) {
        await win.webContents.executeJavaScript('window.clippy.collapse(true)');
        await pet.webContents.executeJavaScript('window.clippy.collapse(false)');
      }
      if (JSON.stringify(before) !== JSON.stringify(pet.getBounds())) throw new Error('Clippy moved while toggling dialogue');
      result.stationaryAfterFiveToggles = true;
      // Exercise the same bridge used by character pointer dragging, without synthetic capture.
      await pet.webContents.executeJavaScript(`(async()=>{
        await window.clippy.drag({phase:'start',x:100,y:100});
        await window.clippy.drag({phase:'move',x:65,y:75});
        await window.clippy.drag({phase:'end',x:65,y:75});
      })()`);
      const after = pet.getBounds();
      if(after.x !== before.x-35 || after.y !== before.y-25) throw new Error('Character dragging did not move Clippy');
      result.characterDrag = true;
      pet.showInactive();
      pet.focus();
      await pet.webContents.executeJavaScript(`window.dragEvents=[]; for(const type of ['pointerdown','pointermove','pointerup']) document.querySelector('#character').addEventListener(type,e=>window.dragEvents.push({type:e.type,x:e.screenX,y:e.screenY,buttons:e.buttons}));`);
      await new Promise(resolve => setTimeout(resolve,150));
      const dragBefore = pet.getBounds();
      pet.webContents.sendInputEvent({type:'mouseDown',x:90,y:75,globalX:dragBefore.x+90,globalY:dragBefore.y+75,button:'left',clickCount:1});
      await new Promise(resolve => setTimeout(resolve,100));
      pet.webContents.sendInputEvent({type:'mouseMove',x:70,y:60,globalX:dragBefore.x+70,globalY:dragBefore.y+60,modifiers:['leftButtonDown']});
      await new Promise(resolve => setTimeout(resolve,150));
      pet.webContents.sendInputEvent({type:'mouseUp',x:70,y:60,globalX:dragBefore.x+70,globalY:dragBefore.y+60,button:'left',clickCount:1});
      await new Promise(resolve => setTimeout(resolve,100));
      const dragAfter = pet.getBounds();
      if(dragAfter.x === dragBefore.x && dragAfter.y === dragBefore.y) throw new Error('Dragging the character with mouse input did not move it: '+JSON.stringify(await pet.webContents.executeJavaScript('window.dragEvents')));
      result.characterMouseDrag = true;
      if(process.argv.includes('--capture-test')) {
        const captureDirectory=fs.mkdtempSync(path.join(app.getPath('temp'),'clippy-capture-test-'));
        try {
          const capture=await captureGuideScreen(captureDirectory);
          if(capture.screenshot.length<1000) throw new Error('Screen capture was empty');
          result.desktopCapture={bytes:capture.screenshot.length,bounds:capture.bounds};
        } finally {fs.rmSync(captureDirectory,{recursive:true,force:true});}
      }
      if(process.argv.includes('--guide-test')) {
        guideFixture=new BrowserWindow({...windowOptions,width:900,height:600,x:area.x+40,y:area.y+40,transparent:false,backgroundColor:'#f5f5f0'});
        await guideFixture.loadFile(path.join(root,'test','guide-fixture.html'));
        guideFixture.show();
        await new Promise(resolve=>setTimeout(resolve,300));
        const first=await guideQuestion('In Example Editor, open Plugins and enable Example Tools.');
        if(!first.guide.target || first.guide.done) throw new Error('Guide did not identify the visible Plugins button');
        const button=await guideFixture.webContents.executeJavaScript(`(()=>{const r=document.querySelector('#plugins').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})()`);
        const target=targetBounds(first.guide.target,guideFixture.getBounds());
        const bounds=guideFixture.getBounds();
        if(target.x+target.width < bounds.x+button.x || target.x > bounds.x+button.x+button.width || target.y+target.height < bounds.y+button.y || target.y > bounds.y+button.y+button.height) throw new Error('Guide target missed the Plugins button');
        result.guideFirstStep=first.guide;
        await guideFixture.webContents.executeJavaScript(`document.querySelector('#plugins').click()`);
        await new Promise(resolve=>setTimeout(resolve,200));
        const second=await guideQuestion('',true);
        if(!second.guide.target || second.guide.done) throw new Error('Guide did not identify the fresh Enable button');
        const enableButton=await guideFixture.webContents.executeJavaScript(`(()=>{const r=document.querySelector('#enable').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})()`);
        const secondTarget=targetBounds(second.guide.target,guideFixture.getBounds());
        if(secondTarget.x+secondTarget.width < bounds.x+enableButton.x || secondTarget.x > bounds.x+enableButton.x+enableButton.width || secondTarget.y+secondTarget.height < bounds.y+enableButton.y || secondTarget.y > bounds.y+enableButton.y+enableButton.height) throw new Error('Fresh guide target missed the Enable button');
        result.guideSecondStep=second.guide;
        await new Promise(resolve=>setTimeout(resolve,650));
        fs.writeFileSync(path.join(output,'guide.png'),(await win.webContents.capturePage()).toPNG());
        fs.writeFileSync(path.join(output,'highlight.png'),(await highlight.webContents.capturePage()).toPNG());
        fs.writeFileSync(path.join(output,'guide-fixture.png'),(await guideFixture.webContents.capturePage()).toPNG());
        stopGuide(); guideFixture.destroy(); guideFixture=null;
      }
      result.assets = await pet.webContents.executeJavaScript(`document.querySelector('#clippy-image').naturalWidth > 0`);
      if (!result.assets) throw new Error('Character failed to load');
      if (process.argv.includes('--live-test')) {
        const reply = await ask('Please introduce yourself as Clippy in one short sentence. Do not use any tools.');
        result.liveProvider = state.provider;
        result.liveAnswer = reply.answer;
        await win.webContents.executeJavaScript('location.reload()');
        await new Promise(resolve => setTimeout(resolve, 4700));
      }
      if (process.argv.includes('--test-claude')) {
        const previousProvider = state.provider;
        state.provider = 'claude';
        try {
          const reply = await ask('Say hello as Clippy in one short sentence.');
          result.claudeAnswer = reply.answer;
        } finally { state.provider = previousProvider; save(); }
      }
      if (process.argv.includes('--test-gemini')) {
        const previousProvider = state.provider;
        state.provider = 'gemini';
        try {
          const reply = await ask('Say hello as Clippy in one short sentence.');
          result.geminiAnswer = reply.answer;
        } finally { state.provider = previousProvider; save(); }
      }
      fs.writeFileSync(path.join(output, 'smoke.json'), JSON.stringify(result, null, 2));
      fs.writeFileSync(path.join(output, 'clippy.png'), (await win.webContents.capturePage()).toPNG());
      fs.writeFileSync(path.join(output, 'character.png'), (await pet.webContents.capturePage()).toPNG());
      quitting = true; app.quit();
    } catch (error) { fs.writeFileSync(path.join(output, 'failure.txt'), error.stack); quitting = true; app.exit(1); }
    return;
  }
  pet.showInactive(); show(); tick(); tickTimer = setInterval(tick, 10000); powerMonitor.on('resume', tick);
  setTimeout(process.argv.includes('--show-near-cursor') ? recover : show,250);
}).catch(error => {
  startupLog(error.stack || String(error));
  require('electron').dialog.showErrorBox('Clippy could not start',error.message);
  quitting=true; app.exit(1);
});
app.on('second-instance', (_event, args) => { if(args.includes('--show-near-cursor')) recover(); else show(); });
app.on('before-quit', () => { quitting = true; clearInterval(tickTimer); clearInterval(guideAnimation); terminate(); if(loginProcess)loginProcess.kill(); globalShortcut.unregisterAll(); });
app.on('window-all-closed', () => app.quit());
