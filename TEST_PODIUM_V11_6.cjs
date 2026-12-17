'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{sequence,createSequence}=require('./podium-v116.js');
const make=(name,score,avatar='a01')=>({name,score,avatar});
const snapshot={round:5,published:false,groups:[{mode:'recreativo',places:[{place:1,entries:[make('Marisa',78,'a10')]},{place:2,entries:[make('María',58,'a15')]},{place:3,entries:[make('José',55,'a02')]}]},{mode:'exigente',places:[{place:1,entries:[make('Ana',95),make('Eva',95)]}]}]};
function node(tag='div'){return {tag,children:[],textContent:'',hidden:false,open:false,dataset:{},classList:{add(){},remove(){}},append(...a){this.children.push(...a)},replaceChildren(...a){this.children=a},addEventListener(){},showModal(){this.open=true},close(){this.open=false}}}
(async()=>{
 const original=JSON.stringify(snapshot),order=[],announced=[],groups=[],done=[];
 const seq=createSequence({wait:async()=>{},cue:async p=>order.push('suspense '+p),onGroup:m=>groups.push(m),onReveal:s=>order.push('reveal '+s.place),announce:async t=>announced.push(t),onFinal:s=>done.push(s)});
 assert.deepEqual(sequence(snapshot).map(x=>x.place),[3,2,1,1]);assert.equal(await seq.run(snapshot),true);assert.deepEqual(order,['suspense 3','reveal 3','suspense 2','reveal 2','suspense 1','reveal 1','suspense 1','reveal 1']);assert.equal(announced.length,4);assert.match(announced[1],/María.*58/);assert.match(announced[3],/Empate.*Ana, Eva.*95/);assert.deepEqual(groups,['recreativo','exigente']);assert.equal(done.length,1);assert.equal(JSON.stringify(snapshot),original);
 let release;const slow=createSequence({wait:()=>new Promise(r=>release=r),onReveal:()=>assert.fail('reveal after cancellation')});const executing=slow.run(snapshot);slow.cancel();release();assert.equal(await executing,false);
 const quick=[];const instant=createSequence({onReveal:()=>assert.fail('instant suspense'),onFinal:x=>quick.push(x)});assert.equal(await instant.run(snapshot,{instant:true}),true);assert.equal(quick[0].round,5);
 // Real presentation UI, guest state, and show final / replay controls with simulated DOM.
 const names=['awardDialog','awardBody','awardTitle','awardStatus','awardClose','awardSkip','awardRepeat'];const nodes=Object.fromEntries(names.map(n=>[n,node()]));
 const calls=[],sandbox={document:{createElement:node,getElementById:id=>nodes[id]},HavycoAvatar:{image(id){return {avatar:id}}},HavycoSound:{isEnabled:()=>false,stop(){},announcePlacement(){return Promise.resolve()},applause(){}},setTimeout,clearTimeout,console};
 vm.runInNewContext(fs.readFileSync('podium-v116.js','utf8'),sandbox);const A=sandbox.HavycoPodium,guest=node();A.renderGuest(guest,null);assert.equal(guest.hidden,true);A.renderGuest(guest,{round:5,published:false});assert.equal(guest.hidden,false);assert.equal(guest.children.length,2);A.renderGuest(guest,{...snapshot,published:true});assert.equal(guest.children.length,4);
 const c=A.controller({publish:async r=>{calls.push(r);return true}});const p=JSON.parse(original);await c.play(p,true);assert.equal(nodes.awardDialog.open,true);assert.equal(nodes.awardBody.children.length,2);assert.equal(nodes.awardTitle.textContent,'¡Estrellas de la noche!');
 const [nav,panel]=nodes.awardBody.children;
 const stage=panel.children[0].children[1];
 assert.equal(stage.className,'award-theatre');assert.equal(stage.children[0].src,'./escenario-premiacion-v116.webp');
 const placements=stage.children[3].children;
 assert.deepEqual(placements.map(x=>x.className),['award-place place-2','award-place place-1','award-place place-3']);
 assert.deepEqual(placements.map(x=>x.children[2].children[0].avatar),['a15','a10','a02']);
 assert.deepEqual(placements.map(x=>x.children[3].children[1].textContent),['58 pts','78 pts','55 pts']);
 nav.children[1].onclick();const tied=panel.children[0].children[1].children[3].children[1];
 assert.equal(tied.children[2].textContent,'Empate · 2 participantes');assert.equal(tied.children[3].children.length,2);
 nav.children[0].onclick();assert.deepEqual(calls,[5]);assert.equal(nodes.awardClose.disabled,false);assert.equal(nodes.awardRepeat.hidden,false);nodes.awardClose.onclick();assert.equal(nodes.awardDialog.open,false);assert.equal(JSON.stringify(snapshot),original);
 console.log('PASS V11.6 PODIUM: suspense in 3-2-1 order, true points, ties, separate modes, voice phrases, cancellation, instant result, cinematic stage asset, avatar placement, mode switching, empty places, final UI, guest publication and replay controls.');
})().catch(e=>{console.error(e);process.exitCode=1});
