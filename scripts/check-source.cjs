const {execFileSync}=require('node:child_process');
const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'..');
const files=execFileSync('git',['ls-files','--cached','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
const tests=[
 ['private key',/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
 ['provider key',/\bsk-(?:proj|svcacct)-[A-Za-z0-9_-]{30,}|\bsk-ant-(?:api\d{2}-)?[A-Za-z0-9_-]{40,}/],
 ['Gemini API key',/\bAIza[0-9A-Za-z_-]{35}\b/],
 ['GitHub token',/\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}/],
 ['credential in URL',/https?:\/\/[^/\s:]+:[^@\s]+@/],
 ['personal home path',/[A-Z]:\\Users\\(?!Public\\|Default\\)[^\\\s]+\\/i]
];
const violations=[];
for(const file of files){
 if(/(^|\/)(?:node_modules|dist|\.data|test-output|\.codex|\.claude)(\/|$)|(^|\/)(?:auth\.json|companion\.json|\.env(?:\..*)?)$|\.secret$/i.test(file))violations.push({file,reason:'private/generated file'});
 if(/\.(?:png|webp|ico|gif|jpe?g)$/i.test(file))continue;
 const contents=execFileSync('git',['show',`:${file}`],{cwd:root,maxBuffer:5*1024*1024}).toString();
 for(const [reason,pattern] of tests)if(pattern.test(contents))violations.push({file,reason});
}
if(violations.length){console.error(JSON.stringify({passed:false,violations},null,2));process.exit(1);}
console.log(JSON.stringify({passed:true,stagedFiles:files.length,credentialPatternsFound:0},null,2));
