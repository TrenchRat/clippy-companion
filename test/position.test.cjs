const {test} = require('node:test');
const assert = require('node:assert/strict');
const {bubblePosition} = require('../src/position.cjs');
test('dialogue placement never mutates the character position',()=>{
  const pet={x:800,y:700,width:180,height:150}; const original={...pet};
  const area={x:0,y:0,width:1920,height:1080};
  for(let i=0;i<10;i++) assert.deepEqual(bubblePosition(pet,area),{x:660,y:432});
  assert.deepEqual(pet,original);
});
test('bubble fits above, below, and on a display with a negative origin',()=>{
  for (const area of [{x:0,y:0,width:1920,height:1080},{x:-1920,y:-200,width:1920,height:1080}]) {
    for(const point of [{x:area.x,y:area.y},{x:area.x+1700,y:area.y+850}]) {
      const p=bubblePosition({...point,width:180,height:150},area);
      assert.ok(p.x>=area.x && p.x+320<=area.x+area.width);
      assert.ok(p.y>=area.y && p.y+280<=area.y+area.height);
    }
  }
});
