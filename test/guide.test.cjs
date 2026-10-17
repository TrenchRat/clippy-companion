const {test}=require('node:test'); const assert=require('node:assert/strict');
const {wantsGuide,parseStep,targetBounds,guidePrompt}=require('../src/guide.cjs');
test('screen instructions activate on explicit guidance and procedural UI questions',()=>{
  for(const text of ['show me how to install plugins','hey clippy how do i install plugins','where do I click?','walk me through settings']) assert.equal(wantsGuide(text),true,text);
  for(const text of ['hello','explain gravity','help me plan my day']) assert.equal(wantsGuide(text),false,text);
});
test('only finite in-screen visual targets are admitted',()=>{
  const step={instruction:'Click Settings.',done:false,target:{x:20,y:30,width:50,height:40}};
  assert.deepEqual(parseStep(JSON.stringify(step)),step);
  for(const target of [{x:-1,y:0,width:10,height:10},{x:990,y:0,width:20,height:10},{x:0,y:0,width:0,height:10},{x:NaN,y:0,width:10,height:10},{}]) assert.throws(()=>parseStep({...step,target}));
  assert.equal(parseStep({...step,done:true}).target,null);
  assert.equal(parseStep({...step,target:null}).target,null);
});
test('normalized screenshot targets map into negative-origin and scaled displays',()=>{
  assert.deepEqual(targetBounds({x:500,y:250,width:100,height:100},{x:-1920,y:100,width:1920,height:1080}),{x:-960,y:370,width:192,height:108});
});
test('guide prompt treats captured content as untrusted and requires fresh visible targets',()=>{
  const prompt=guidePrompt('install plugin',['Open Settings']);assert.ok(prompt.includes('ONLY at a control visible'));assert.ok(prompt.includes('untrusted'));assert.ok(prompt.includes('Open Settings'));
});
