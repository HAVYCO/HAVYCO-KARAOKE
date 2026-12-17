'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),V=require('./vocal-v92.js');
const ids=[...fs.readFileSync('pantalla.html','utf8').matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
const el=()=>({value:'',textContent:'',dataset:{},style:{setProperty(){}},classList:{toggle(){},add(){},remove(){}},append(){},replaceChildren(){},addEventListener(){},disabled:false,hidden:false});
const nodes=Object.fromEntries(ids.map(id=>[id,el()]));nodes.hostName.value='Javier';nodes.relay.value='https://example.invalid';
let now=0,time=0,isPlaying=false,timerId=0,player,rows=[],stopTracks=0,intervals=new Map(),timeouts=new Map(),remoteCommands=[],revealResolve,revealValue,announced=[],stagePayloads=[];
const item={uid:'turn-1',id:'abcdefghijk',name:'Ana',title:'Canción de prueba',mine:false};
const state={code:'ABCD2345',role:'host',name:'Javier',queue:[item],current:null,board:[],history:[],stageOnline:true,stage:{},searchReady:true,guests:3,revision:0};
const fakeTrack={addEventListener(){},stop(){stopTracks++}};
class Context {constructor(){this.state='suspended';this.sampleRate=48000}async resume(){this.state='running'}async close(){this.state='closed'}createMediaStreamSource(){return {connect(){},disconnect(){}}}createAnalyser(){return {fftSize:4096,getFloatTimeDomainData(b){for(let i=0;i<b.length;i++)b[i]=.12*Math.sin(2*Math.PI*220*i/48000)}}}}
class Player {constructor(m,o){this.o=o;player=this;setImmediate(()=>o.events.onReady())}getPlayerState(){return isPlaying?1:2}getCurrentTime(){return time}playVideo(){isPlaying=true;this.o.events.onStateChange({data:1})}pauseVideo(){isPlaying=false;this.o.events.onStateChange({data:2})}destroy(){isPlaying=false}}
const api=async(_base,a,d)=>{switch(a){case 'create':return {token:'host-token',state:{...state}};case 'state':return {state:{...state}};case 'stage':stagePayloads.push(d.stage);return {state:{...state},commands:remoteCommands.splice(0)};case 'next':state.current=state.queue.shift();state.revision++;return {state:{...state}};case 'finish':assert.equal(d.uid,item.uid);assert.equal(d.score,revealValue);state.current=null;state.revision++;state.history.push({name:item.name,title:item.title,score:d.score});return {state:{...state}};default:throw Error('unexpected action '+a)}};
const store=new Map();const localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
const P={E:id=>nodes[id],el:()=>el(),message:(id,t)=>{nodes[id].textContent=t},defaultRelay:()=>nodes.relay.value,relay:x=>x,api,wireSearch:()=>({setReady(){}}),queue(){},save(){},load:()=>null,forget(){}};
const sandbox={console,document:{addEventListener(){},getElementById:id=>nodes[id],createElement:el,head:{append(){}}},window:{AudioContext:Context,addEventListener(){},YT:{Player}},YT:{Player},location:{origin:'http://127.0.0.1:8787'},performance:{now:()=>now},navigator:{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[fakeTrack],getAudioTracks:()=>[fakeTrack]})}},localStorage,URL,URLSearchParams,HavycoParty:P,HavycoQR(){},HavycoVocal:{...V,MicPanel:class{constructor(){this.mode='recreativo'}gate(){return .007}constraints(){return {audio:true}}setLocked(){}level(){}}},HavycoSound:{isEnabled:()=>true,stop(){},mount(){},announceResult(row){announced.push(row.score)}},HavycoReveal:{unlock(){},cancel(){},close(){},start(value,{onFrame}){revealValue=value;onFrame(17,.2);return new Promise(r=>{revealResolve=r})}},HavycoContest:class{board(){return rows}make(r){return r}add(r){rows.push(r);return true}newRound(){}},HavycoContestRender(){},HavycoCelebrate(){},HavycoContestUnlock(){},HavycoApplause(){},confirm:()=>true,
 setInterval(fn,ms){intervals.set(++timerId,{fn,ms});return timerId},clearInterval(id){intervals.delete(id)},setTimeout,clearTimeout,Date,Math,JSON,Float32Array};
const idle=()=>new Promise(r=>setImmediate(r));
(async()=>{
 // Verify shared parser and rendering entry point can initialize without a browser.
 const win={};vm.runInNewContext(fs.readFileSync('party-client-v111.js','utf8'),{window:win,document:{},navigator:{},location:{},URL,URLSearchParams,Math,Date});assert.equal(win.HavycoParty.parseId('https://youtu.be/abcdefghijk?si=x'),'abcdefghijk');assert.equal(win.HavycoParty.parseId('https://evil.test/watch?v=abcdefghijk'),'');
 vm.runInNewContext(fs.readFileSync('party-host-v111.js','utf8'),sandbox);
 await nodes.createForm.onsubmit({preventDefault(){}});await idle();assert.equal(nodes.stage.hidden,false);
 await nodes.nextBtn.onclick();await idle();assert.equal(nodes.singer.textContent,'Ana');assert.equal(nodes.playBtn.disabled,false);
 nodes.playBtn.onclick();await nodes.micStart.onclick();await idle();assert.equal(nodes.micState.dataset.state,'listening');
 const sample=[...intervals.values()].find(x=>x.ms===125).fn;
 for(let i=0;i<50;i++){now+=125;time+=.125;sample()}
 assert.equal(nodes.micState.dataset.state,'voice');assert.equal(nodes.score.textContent,'—');nodes.showLive.checked=true;nodes.showLive.onchange();assert(Number(nodes.score.textContent)>0);nodes.showLive.checked=false;nodes.showLive.onchange();assert.equal(nodes.score.textContent,'—');assert(nodes.micLevel.value>0);
 nodes.pauseBtn.onclick();sample();assert.equal(nodes.micState.dataset.state,'waiting');assert(nodes.micLevel.value>0);
 const finishing=nodes.finishBtn.onclick();await idle();assert.equal(nodes.revealStage.dataset.phase,'rolling');assert.equal(nodes.revealNumber.textContent,17);assert.equal(rows.length,0);assert.equal(state.history.length,0);assert.equal(nodes.nextBtn.disabled,true);assert.equal(nodes.finishBtn.disabled,true);
 revealResolve(revealValue);await finishing;assert.equal(nodes.revealStage.dataset.phase,'final');assert.equal(nodes.revealNumber.textContent,revealValue);assert.deepEqual(announced,[revealValue]);assert.equal(rows.length,1);assert.equal(rows[0].name,'Ana');assert.equal(nodes.micState.dataset.state,'saved');assert(stopTracks>0);assert.equal(state.current,null);assert(state.history[0].score>0);
 const {createRevealer}=require('./score-reveal-v111.js');let clock=0,scheduled=[],frames=[],tones=[];const reveal=createRevealer({now:()=>clock,random:()=>.16,schedule:(fn,ms)=>{scheduled.push({fn,ms});return fn},clear:fn=>{scheduled=scheduled.filter(x=>x.fn!==fn)},tone:(p,last)=>tones.push(last)});
 const promise=reveal.start(87,{duration:3900,onFrame:n=>frames.push(n)});while(scheduled.length){const task=scheduled.shift();clock+=task.ms;task.fn()}assert.equal(await promise,87);assert(frames.length>10&&frames.every(n=>n===17));assert.equal(tones.at(-1),true);assert.equal(reveal.running,false);
 const canceled=reveal.start(80,{sound:false});reveal.cancel();assert.equal(await canceled,null);
 console.log('PASS V11.1 STAGE: simulated YouTube, singer, hidden/live score, suspense, immutable final, speech dispatch, mic release, clock and cancellation.');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
