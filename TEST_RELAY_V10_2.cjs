const assert=require('assert/strict'),{spawn}=require('child_process'),fs=require('fs'),vm=require('vm');const path='/tmp/havyco-api-v102-'+process.pid+'.json',base='http://127.0.0.1:18988',proc=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'18988',HAVYCO_PAIR_FILE:path},stdio:'inherit'});
async function req(route,data){const r=await fetch(base+'/api/projection/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return {status:r.status,...await r.json()}}
(async()=>{await new Promise(r=>setTimeout(r,500));for(const asset of ['','apple.html','pantalla.html','sw.js','qr-v102.js','youtube-v92.js','projection-v92.js','pantalla-v92.js','vocal-v92.js','contest-v92.js','sound-v92.js','aplausos-reales.mp3','manifest.webmanifest','icon-192.png','icon-512.png'])assert.equal((await fetch(base+'/'+asset)).status,200,asset);
assert.equal((await (await fetch(base+'/health')).json()).version,'10.2.0');
const mac=await req('create',{}),phone=await req('join',{code:mac.code});assert.equal(phone.code,mac.code);assert.equal((await req('join',{code:mac.code})).status,404);
let seq=0;const send=msg=>req('exchange',{token:phone.token,out:[{seq:++seq,msg}]}),read=ack=>req('exchange',{token:mac.token,ack,out:[]});
for(const action of ['select','open','read','play','pause','start','finish','cancel']){await send({t:'music',action,name:'Javier'});const x=await read(seq-1);assert.equal(x.incoming[0].msg.action,action)}
await send({t:'load',id:'abcdefghijk',title:'Test',name:'Javier'});const yt=await read(seq-1);assert.equal(yt.incoming[0].msg.t,'load');
await req('exchange',{token:mac.token,ack:seq,out:[{seq:1,msg:{t:'musicState',source:'apple',available:true,status:'Canción detectada',title:'Rosas',score:'90'}}]});const state=await req('exchange',{token:phone.token,out:[]});assert.equal(state.incoming[0].msg.score,'90');
await send({t:'music',action:'execute',name:'Javier'});assert.equal((await read(seq-1)).incoming.length,0);
assert.equal((await fetch(base+'/api/apple-music',{method:'POST',headers:{'Content-Type':'application/json','X-Havyco-Local':'1',Origin:base},body:'{"action":"available"}'})).status,403);
await req('resume',{token:phone.token});const recovered=await req('exchange',{token:phone.token,out:[]});assert.equal(recovered.peer,true);
const window={};vm.runInNewContext(fs.readFileSync('qr-v102.js','utf8'),{window});let paints=0;const canvas={getContext:()=>({fillRect(){paints++},fillStyle:''})};window.HavycoQR(canvas,'https://havyco-karaoke-production.up.railway.app/#relay=https%3A%2F%2Fhavyco-karaoke-production.up.railway.app&room='+mac.code);assert(canvas.width>200&&paints>100);
console.log('PASS: HTTP assets; QR drawing; one shared room; all Apple commands, YouTube load, score state; rejected invalid commands; Apple local-only guard; resume.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{proc.kill();try{fs.unlinkSync(path)}catch{}});
