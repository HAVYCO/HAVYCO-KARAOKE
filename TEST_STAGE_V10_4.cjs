'use strict';
// UI/controller simulation: fake DOM, native Music status and input signal. Not a physical microphone test.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const V=require('./vocal-v92.js'),Clock=require('./score-clock-v104.js');
const ids=[...fs.readFileSync('pantalla.html','utf8').matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
const el=()=>({value:'',textContent:'',dataset:{},style:{},classList:{toggle(){},add(){},remove(){}},append(){},replaceChildren(){},addEventListener(){},disabled:false,hidden:false});
const nodes=Object.fromEntries(ids.map(id=>[id,el()]));nodes.name.textContent='—';nodes.score.textContent='—';nodes.captureView.value='right';
let now=1000,playing=true,title='Canción de prueba',timerId=0,link,rows=[],sent=[],intervals=new Map(),stopTracks=0;
const store=new Map(),localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
const fakeTrack={addEventListener(){},stop(){stopTracks++}};
class Context{
 constructor(){this.state='suspended';this.sampleRate=48000}
 async resume(){this.state='running'}async close(){this.state='closed'}
 createMediaStreamSource(){return {connect(){},disconnect(){}}}
 createAnalyser(){return {fftSize:4096,getFloatTimeDomainData(b){for(let i=0;i<b.length;i++)b[i]=.12*Math.sin(2*Math.PI*220*i/48000)}}}
}
const sandbox={
 console,document:{getElementById:id=>nodes[id],createElement:el,head:{append(){}}},
 window:{AudioContext:Context,addEventListener(){}},performance:{now:()=>now},
 navigator:{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[fakeTrack],getAudioTracks:()=>[fakeTrack]})}},
 localStorage,HavycoVocal:{...V,MicPanel:class{constructor(){this.mode='recreativo'}gate(){return .007}constraints(){return {audio:true}}setLocked(){}level(){}}},
 HavycoScoreClock:Clock,HavycoSound:{isEnabled:()=>false,stop(){},mount(){}},
 HavycoContest:class{board(){return rows}make(r){return r}add(r){rows.push(r);return true}},
 HavycoContestRender(){},HavycoCelebrate(){},HavycoContestUnlock(){},
 HavycoAppleCapture:class{setActive(){}},
 HavycoProjection:class{constructor(state,message){this.connected=true;this.message=message;link=this}restore(){return false}send(m){sent.push(m);return true}},
 HavycoRelayDefault:()=> 'https://example.invalid',
 async fetch(){return {ok:true,json:async()=>({ok:true,state:playing?'playing':'paused',title,artist:'Artista',position:now/1000})}},
 setInterval(fn,ms){intervals.set(++timerId,{fn,ms});return timerId},clearInterval(id){intervals.delete(id)},setTimeout,clearTimeout,Date,Math,JSON,Float32Array
};
const idle=()=>new Promise(r=>setImmediate(r));
(async()=>{
 vm.runInNewContext(fs.readFileSync('pantalla-v104.js','utf8'),sandbox);await idle();
 link.message({t:'music',action:'read',name:'Javier'});await idle();
 assert(nodes.song.textContent.includes(title));assert.equal(nodes.macMic.disabled,false);
 await nodes.macMic.onclick();await idle();assert.equal(nodes.micIndicator.dataset.state,'listening');assert.equal(nodes.macMic.disabled,true);
 const sample=[...intervals.values()].find(x=>x.ms===125).fn;
 const sync=[...intervals.values()].find(x=>x.ms===3000).fn;
 for(let i=0;i<50;i++){now+=125;if(i===24){sync();await idle()}sample()}
 assert.equal(nodes.micIndicator.dataset.state,'voice');assert(Number(nodes.score.textContent)>0);assert(nodes.micLevel.value>0);
 playing=false;sync();await idle();now+=125;sample();assert.equal(nodes.micIndicator.dataset.state,'waiting');assert(nodes.micLevel.value>0);
 nodes.macMicEnd.onclick();assert.equal(rows.length,1);assert.equal(rows[0].name,'Javier');assert.equal(nodes.micIndicator.dataset.state,'saved');assert(stopTracks>0);
 assert(sent.some(m=>m.t==='musicState'&&m.micState==='saved'));console.log('PASS V10.4 STAGE: simulated native status, start, tone detection, live score, paused meter, saved result, mic release.');
})().catch(e=>{console.error(e);process.exitCode=1});
