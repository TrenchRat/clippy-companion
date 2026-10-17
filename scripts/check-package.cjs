const fs=require('node:fs');const path=require('node:path');const asar=require('@electron/asar');
const root=path.resolve(__dirname,'..');const archive=path.join(root,'dist','win-unpacked','resources','app.asar');
const files=asar.listPackage(archive);
const forbidden=files.filter(file=>/(auth\.json|companion\.json|\.secret$|\.env|test-output|startup\.log|research|\.codex|\.claude)/i.test(file));
if(forbidden.length)throw new Error('Unexpected profile/configuration files: '+forbidden.join(', '));
for(const file of files.filter(file=>/^[/\\]src[/\\]/.test(file)&&/\.(cjs|js|html)$/.test(file))){
  const text=asar.extractFile(archive,file.slice(1)).toString();
  if(/[A-Z]:\\Users\\(?!Public\\|Default\\)[^\\\s]+\\|sk-ant-api03-[a-zA-Z0-9_-]{20,}|sk-proj-[a-zA-Z0-9_-]{20,}/i.test(text))throw new Error('Unexpected private path or embedded key in '+file);
}
const native=path.join(root,'dist','win-unpacked','resources','app.asar.unpacked','node_modules','@openai','codex-win32-x64','vendor','x86_64-pc-windows-msvc','bin','codex.exe');
if(!fs.existsSync(native))throw new Error('Bundled Codex executable is missing');
console.log(JSON.stringify({passed:true,archiveEntries:files.length,forbiddenFiles:forbidden.length,bundledCodex:true},null,2));
