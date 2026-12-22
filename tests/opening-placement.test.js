import test from 'node:test';
import assert from 'node:assert/strict';
import {wallCentreLines,placeOpening,openingInterval} from '../src/architecture/core/openingPlacement.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<.01,`${a} != ${b}`);
test('A new horizontal wall can host a building window and create an opening interval',()=>{
 const [wall]=wallCentreLines([], [{id:'wall-a',start:{x:0,y:0},end:{x:3000,y:0},thickness:180}]);
 const f={type:'windowbuilt',cx:1500,cy:120,w:1200,rot:0};
 const pos=placeOpening(f,[wall]); assert.equal(pos.wallId,'wall-a'); near(pos.cy,0);
 const hole=openingInterval({...f,...pos},wall);near(hole.start,900);near(hole.end,2100);
});
test('Angled-wall doors and windows snap rotation and align to the centerline',()=>{
 const [wall]=wallCentreLines([], [{id:'diagonal',start:{x:0,y:0},end:{x:3000,y:3000},thickness:200}]);
 const f={type:'dooropen',cx:1650,cy:1550,w:850,rot:0};
 const pos=placeOpening(f,[wall]);near(pos.rot,45);near(pos.cx,pos.cy);
 assert.ok(openingInterval({...f,...pos},wall));
});
test('After a cross split, a window can still sit on one of the segments',()=>{
 const lines=wallCentreLines([], [{id:'left',start:{x:0,y:0},end:{x:2000,y:0},thickness:180},{id:'right',start:{x:2000,y:0},end:{x:4000,y:0},thickness:180}]);
 const f={type:'windowbuilt',cx:3000,cy:130,w:1000,rot:0};
 const pos=placeOpening(f,lines); assert.equal(pos.wallId,'right');
 assert.ok(openingInterval({...f,...pos},lines[1]));
});
test('A window wider than the wall segment must not create an illegal opening',()=>{
 const [wall]=wallCentreLines([], [{id:'short',start:{x:0,y:0},end:{x:600,y:0},thickness:180}]);
 const f={type:'window',cx:250,cy:5,w:1200,rot:0};
 assert.equal(openingInterval(f,wall),null);
});
test('Legacy walls still work with the same placement API',()=>{
 const [wall]=wallCentreLines([[0,0,3000,240,'b']],[]);
 const p=placeOpening({cx:1500,cy:300,w:900},[wall]);assert.equal(p.wallId,'legacy-0');near(p.cy,120);
});
