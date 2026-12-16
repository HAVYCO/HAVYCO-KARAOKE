'use strict';
const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'havyco-v104-')),pairFile=path.join(dir,'pairs.json'),fixture=path.join(dir,'fixture.cjs'),base='http://127.0.0.1:18988';
fs.writeFileSync(fixture,`const baseFetch=global.fetch;global.fetch=async (url,opts)=>{const u=new URL(url);if(u.origin==='https://itunes.apple.com'&&u.pathname==='/search'){if(u.searchParams.get('country')!=='ec'||u.searchParams.get('entity')!=='song'||u.searchParams.get('term')!=='José José')throw Error('wrong request');return {ok:true,json:async()=>({results:[{kind:'song',trackId:123456,collectionId:321654,trackName:'Canción de prueba',artistName:'Artista',collectionName:'Álbum',previewUrl:'https://example.invalid/audio'},{kind:'song',trackId:123456,collectionId:321654,trackName:'Duplicado',artistName:'Artista'},{kind:'podcast',trackId:3,collectionId:4,trackName:'No incluir',artistName:'No incluir'}]})}}return baseFetch(url,opts)}`);
const proc=spawn(process.execPath,['--require',fixture,path.join(__dirname,'server.js')],{env:{...process.env,PORT:'18988',HAVYCO_APPLE_MUSIC:'0',HAVYCO_PAIR_FILE:pairFile},stdio:'inherit'});
async function req(route,data){const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return {status:r.status,...await r.json()}}
const projection=(route,data)=>req('/api/projection/'+route,data);
async function testCapture(){
 function el(){return {style:{},value:'',disabled:false,hidden:false,children:[],listeners:{},classList:{add(){},remove(){}},addEventListener(n,fn){this.listeners[n]=fn},append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},remove(){},getBoundingClientRect(){return {width:800,height:450}},videoWidth:1000,videoHeight:600,play:async()=>{}}}
 const window={addEventListener(){}};let stopped=0,videoSettings='window',options;
 const media=()=>({getTracks:()=>[track],getVideoTracks:()=>[track],getAudioTracks:()=>[]});const track={getSettings:()=>({displaySurface:videoSettings}),stop(){stopped++},addEventListener(){}};
 const sandbox={window,navigator:{mediaDevices:{getDisplayMedia:async opts=>{options=opts;return media()}}},document:{createElement:()=>el()},Number,Math,String,Error};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'apple-capture-v104.js'),'utf8'),sandbox);
 const view=el(),fraction=el(),host=el(),on=[];view.value='right';fraction.value='35';const cap=new window.HavycoAppleCapture({host,bar:el(),start:el(),stop:el(),view,fraction,status:el(),onState:x=>on.push(x)});
 cap.setActive(true);await cap.begin();assert(cap.sharing);assert.equal(options.audio,false);assert.equal(options.video.displaySurface,'window');assert(cap.frame.style.width);assert(cap.video.style.left.startsWith('-'));cap.setActive(false);assert(!cap.sharing);assert(stopped>0);assert.deepEqual(on,[true,false]);
 cap.setActive(true);videoSettings='monitor';await cap.begin();assert(!cap.sharing,'full-screen sharing must be rejected when browser reports monitor');assert(stopped>1);
 const f=window.HavycoCaptureLayout(1000,600,800,450,.35);assert.equal(f.clipH,450);assert.equal(f.clipW,262.5);assert.equal(f.left,-487.5);
 const z=window.HavycoCaptureLayout(1000,600,800,450,.25,2,.5);assert.equal(z.clipH,450);assert.equal(z.clipW,375);assert.equal(z.videoH,900);assert.equal(z.left,-1125);assert.equal(z.top,-225);
 const full=window.HavycoCaptureLayout(1000,600,800,450,1,1,.5);assert.equal(Math.abs(full.top),0);assert.equal(Math.abs(full.left),0);assert.equal(full.clipH,450);
}
function testScore(){
 const Clock=require('./score-clock-v104.js'),V=require('./vocal-v92.js'),clock=new Clock();
 assert.equal(clock.tick(0,true),0);assert.equal(clock.tick(125,true),.125);
 assert.equal(clock.tick(250,false),0);assert.equal(clock.tick(375,true),0);assert.equal(clock.tick(500,true),.125);
 assert.equal(clock.tick(1400,true),0);assert.equal(clock.tick(1525,true,false),0);assert.equal(clock.tick(1650,true),0);
 const sine=Float32Array.from({length:4096},(_,i)=>.12*Math.sin(2*Math.PI*220*i/48000)),silence=new Float32Array(4096);
 const good=V.stats(),quiet=V.stats();clock.reset();
 for(let i=0;i<50;i++){const dt=clock.tick(i*125,true);if(dt){V.take(good,sine,48000,dt,.007);V.take(quiet,silence,48000,dt,.007)}}
 assert(V.eligible(good));assert(V.result(good).score>0);assert(!V.eligible(quiet));assert.equal(V.result(quiet).score,0);
}
(async()=>{
 await new Promise((resolve,reject)=>{setTimeout(resolve,550);proc.once('error',reject)});
 for(const asset of ['','apple.html','pantalla.html','sw.js','qr-v102.js','youtube-v104.js','projection-v104.js','pantalla-v104.js','apple-capture-v104.js','score-clock-v104.js','vocal-v92.js','contest-v92.js','sound-v92.js','aplausos-reales.mp3','manifest.webmanifest','icon-192.png','icon-512.png'])assert.equal((await fetch(base+'/'+asset)).status,200,asset);
 assert.equal((await (await fetch(base+'/health')).json()).version,'10.4.0');
 const mac=await projection('create',{}),phone=await projection('join',{code:mac.code});assert.equal(phone.code,mac.code);assert.equal((await projection('join',{code:mac.code})).status,404);
 const q={query:'José José',country:'EC'};
 assert.equal((await req('/api/apple-search',q)).status,401);
 assert.equal((await req('/api/apple-search',{...q,token:mac.token})).status,401);
 const search=await req('/api/apple-search',{...q,token:phone.token});assert.equal(search.status,200);assert.equal(search.results.length,1);const track=search.results[0];assert.equal(track.id,'123456');assert(!('previewUrl'in track));assert.equal(track.country,'ec');
 assert.equal((await req('/api/apple-search',{...q,query:'x',token:phone.token})).status,400);
 assert.equal((await fetch(base+'/catalog-v103.cjs')).status,404);
 assert.equal((await fetch(base+'/apple-library-v103.applescript')).status,404);
 let seq=0;const send=msg=>projection('exchange',{token:phone.token,out:[{seq:++seq,msg}]}),read=ack=>projection('exchange',{token:mac.token,ack,out:[]});
 for(const action of ['select','open','read','play','pause','start','finish','cancel']){await send({t:'music',action,name:'Javier'});const x=await read(seq-1);assert.equal(x.incoming[0].msg.action,action)}
 await send({t:'music',action:'track',name:'Javier',track});const selected=await read(seq-1);assert.deepEqual(selected.incoming[0].msg.track,track);
 await send({t:'music',action:'track',track:{...track,id:'https://evil.test'}});assert.equal((await read(seq-1)).incoming.length,0);
 await send({t:'load',id:'abcdefghijk',title:'Test',name:'Javier'});assert.equal((await read(seq-2)).incoming[0].msg.t,'load');
 await projection('exchange',{token:mac.token,ack:999,out:[{seq:1,msg:{t:'musicState',source:'apple',available:true,status:'Canción detectada',title:'Canción de prueba',score:'90',capture:true,micState:'voice',micLevel:35,micHint:'Puntuando',seconds:8}}]});const info=await projection('exchange',{token:phone.token,out:[]});assert.equal(info.incoming[0].msg.score,'90');assert(info.incoming[0].msg.capture);assert.equal(info.incoming[0].msg.micState,'voice');assert.equal(info.incoming[0].msg.micLevel,35);
 assert.equal((await fetch(base+'/api/apple-music',{method:'POST',headers:{'Content-Type':'application/json','X-Havyco-Local':'1',Origin:base},body:'{"action":"track","track":{}}'})).status,403);
 await projection('resume',{token:phone.token});assert.equal((await projection('exchange',{token:phone.token,out:[]})).peer,true);
 const {songURL}=require('./catalog-v103.cjs');assert.equal(songURL(track,'itmss'),'itmss://music.apple.com/ec/album/321654?i=123456');assert.throws(()=>songURL({...track,albumId:';open'}));
 const window={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'qr-v102.js'),'utf8'),{window});let paints=0;const canvas={getContext:()=>({fillRect(){paints++},fillStyle:''})};window.HavycoQR(canvas,'https://havyco-karaoke-production.up.railway.app/#relay=https%3A%2F%2Fhavyco-karaoke-production.up.railway.app&room='+mac.code);assert(canvas.width>200&&paints>100);
 await testCapture();testScore();
 console.log('PASS V10.4: HTTP, QR, session, mocked Apple catalog search, track command validation, YouTube, score, resume, native route protection, local window capture, zoom geometry, score clock, synthetic tonal signal and silence.');
 console.log('PENDIENTE: Apple catalog live in Railway, macOS Music native playback, physical window sharing/microphone.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{proc.kill();try{fs.rmSync(dir,{recursive:true,force:true})}catch{}});
