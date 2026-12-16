'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {validateTrack,songURL,searchCatalog}=require('./catalog-v103.cjs');
const APPLE_LOCAL=process.platform==='darwin'&&process.env.HAVYCO_APPLE_MUSIC==='1';
const PORT=Number(process.env.PORT)||8080, ROOMS=new Map(), TOKENS=new Map(), RATE=new Map();
const ALPH='23456789ABCDEFGHJKLMNPQRSTUVWXYZ', MAX_ROOMS=500, IDLE=15*60e3, MAX_AGE=8*3600e3;
const originAllowed=o=>!o||o==='https://havyco.github.io'||o==='https://havyco-karaoke-production.up.railway.app'||o===process.env.CLIENT_ORIGIN||/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)|| (process.env.RAILWAY_PUBLIC_DOMAIN&&o==='https://'+process.env.RAILWAY_PUBLIC_DOMAIN);
const fileTypes={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mp3':'audio/mpeg','.png':'image/png','.webmanifest':'application/manifest+json'};
const publicFiles=new Set(['youtube-v104.js','pantalla-v104.js','projection-v104.js','apple-capture-v104.js','score-clock-v104.js','youtube-v103.js','pantalla-v103.js','projection-v103.js','apple-capture-v103.js','index.html','pantalla.html','apple.html','apple-v101.js','youtube-v92.js','qr-v102.js','vocal-v92.js','contest-v92.js','sound-v92.js','aplausos-reales.mp3','pantalla-v92.js','projection-v92.js','sw.js','manifest.webmanifest','icon-192.png','icon-512.png']);
function json(res,status,value){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value))}
function fail(message,status=400){const e=new Error(message);e.status=status;throw e}
function body(req){return new Promise((resolve,reject)=>{let s='',bytes=0,over=false;req.on('data',b=>{bytes+=b.length;if(bytes>65536){over=true;return}if(!over)s+=b});req.on('end',()=>{if(over){const e=new Error('Solicitud demasiado grande');e.status=413;return reject(e)}try{resolve(JSON.parse(s||'{}'))}catch{const e=new Error('JSON no válido');e.status=400;reject(e)}});req.on('error',reject)})}
const serverEpoch=crypto.randomBytes(12).toString('hex');
function token(){return crypto.randomBytes(32).toString('base64url')}
function code(){return Array.from({length:8},()=>ALPH[crypto.randomInt(ALPH.length)]).join('')}
function endpoint(room,role){const t=token(),p={room,role,token:t,last:Date.now(),seq:0,incoming:[],outSeq:0};TOKENS.set(t,p);room[role]=p;return p}
function drop(room){ROOMS.delete(room.code);for(const p of [room.mac,room.phone])if(p)TOKENS.delete(p.token);persist()}
const store=process.env.HAVYCO_PAIR_FILE||path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH||__dirname,'.havyco-pairs.json');
function persist(){const rows=[...ROOMS.values()].filter(r=>r.phone).map(r=>({code:r.code,created:r.created,mac:r.mac.token,phone:r.phone.token}));fs.mkdirSync(path.dirname(store),{recursive:true});fs.writeFileSync(store+'.tmp',JSON.stringify(rows),{mode:0o600});fs.renameSync(store+'.tmp',store)}
if(fs.existsSync(store)){for(const x of JSON.parse(fs.readFileSync(store,'utf8'))){const r={code:x.code,created:x.created,mac:null,phone:null};ROOMS.set(r.code,r);for(const role of ['mac','phone']){const p={room:r,role,token:x[role],last:0,seq:0,incoming:[],outSeq:0};r[role]=p;TOKENS.set(p.token,p)}}}
function cleanup(){const now=Date.now();for(const room of ROOMS.values()){if(!room.phone&&now-room.created>10*60e3)drop(room)}for(const [k,v] of RATE)if(now-v.start>60000)RATE.delete(k)}
function limit(req,kind,max){const ip=String(req.headers['x-real-ip']||req.socket.remoteAddress||'unknown').slice(0,130),k=kind+':'+ip;let v=RATE.get(k);if(!v||Date.now()-v.start>60000){v={start:Date.now(),n:0};RATE.set(k,v)}if(++v.n>max)fail('Demasiados intentos. Espera un minuto.',429)}
const messages={mac:new Set(['hello','ready','clock','error','snapshot','micmode','board','result','musicState']),phone:new Set(['load','play','pause','stop','score','sync','result','music'])};
function validMessage(role,m){if(!m||typeof m!=='object'||!messages[role].has(m.t)||JSON.stringify(m).length>(m.t==='board'?16000:2000))return false;if(m.t==='music')return ['select','open','read','play','pause','start','finish','cancel','track'].includes(m.action)&&(!m.name||typeof m.name==='string'&&m.name.length<=100)&&(m.action!=='track'||!!validateTrack(m.track));
if(m.t==='musicState')return ['youtube','apple'].includes(m.source)&&typeof m.status==='string'&&m.status.length<=350;
if(!['hello','stop','sync','snapshot','micmode','board'].includes(m.t)&&!/^[\w-]{11}$/.test(m.id||''))return false;return true}
function peerOf(p){return p.room[p.role==='mac'?'phone':'mac']}
const srv=http.createServer(async(req,res)=>{
 try{
  const o=req.headers.origin; if(o&&originAllowed(o)){res.setHeader('Access-Control-Allow-Origin',o);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Methods','POST, GET, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type')}
  const u=new URL(req.url,'http://localhost'),route=u.pathname;
  if(req.method==='OPTIONS'){res.writeHead(route==='/api/apple-music'?403:originAllowed(o)?204:403);return res.end()}
  if(route==='/health'){return json(res,200,{ok:true,version:'10.4.0'})}
  if(route==='/api/apple-search'){
   if(!originAllowed(o))return json(res,403,{error:'Origen no permitido'});
   if(req.method!=='POST')return json(res,405,{error:'Método no válido'});
   const data=await body(req),p=TOKENS.get(String(data?.token||''));
   if(!p||p.role!=='phone'||!p.room.mac)return json(res,401,{error:'Vincula el teléfono con el Mac primero.'});
   limit(req,'apple-search',15);
   if(typeof data.query!=='string'||data.query.trim().length<2||data.query.length>120)return json(res,400,{error:'Escribe entre 2 y 120 caracteres.'});
   try{return json(res,200,{ok:true,results:await searchCatalog(data.query,data.country)})}
   catch{return json(res,503,{error:'El catálogo de Apple no está disponible ahora. Intenta de nuevo o selecciona una canción en Música.'})}
  }
  if(route==='/api/apple-music'){
   // Opt-in only on a Mac, loopback only; no CORS or arbitrary script input.
   const host='127.0.0.1:'+PORT;
   if(!APPLE_LOCAL||req.headers.host!==host||req.headers.origin!=='http://'+host||!['127.0.0.1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress))return json(res,403,{error:'Control nativo no habilitado en este navegador.'});
   if(req.method!=='POST'||req.headers['x-havyco-local']!=='1')return json(res,405,{error:'Solicitud no válida'});
   limit(req,'apple',60);
   const data=await body(req);
   const {execFile}=require('node:child_process');
   const action=data?.action;
   const commands={
    open:['/usr/bin/open',['-a','Music']],
    status:['/usr/bin/osascript',['-e','tell application "Music"','-e','if player state is stopped then return "stopped"','-e','return (player state as string) & linefeed & (name of current track as string) & linefeed & (artist of current track as string) & linefeed & (player position as string)','-e','end tell']],
    play:['/usr/bin/osascript',['-e','tell application "Music" to play']],
    pause:['/usr/bin/osascript',['-e','tell application "Music" to pause']]
   };
   if(action==='available')return json(res,200,{ok:true});
   if(action==='track'){
    const t=validateTrack(data.track);if(!t)return json(res,400,{error:'Canción no válida'});
    const run=(bin,args)=>new Promise((resolve,reject)=>execFile(bin,args,{timeout:12000,maxBuffer:16384},(err,stdout)=>err?reject(err):resolve(stdout.trim())));
    // Exact match in user's existing library; arguments go via argv, not AppleScript source.
    try{if(await run('/usr/bin/osascript',[path.join(__dirname,'apple-library-v103.applescript'),t.title,t.artist])==='played')return json(res,200,{ok:true,mode:'library'});}catch{}
    // Native store link is best-effort, not a guarantee of catalog autoplay.
    try{await run('/usr/bin/open',['-g','-a','Music']);await new Promise(r=>setTimeout(r,500));await run('/usr/bin/open',['-g','-a','Music',songURL(t,'itmss')]);return json(res,200,{ok:true,mode:'catalog',url:songURL(t)});}
    catch{try{await run('/usr/bin/open',[songURL(t)]);return json(res,200,{ok:true,mode:'web',url:songURL(t)})}catch{return json(res,503,{error:'No se pudo abrir la canción. Búscala en la app Música del Mac.'})}}
   }
   if(!Object.hasOwn(commands,action))return json(res,400,{error:'Acción no permitida'});
   try{
    const [bin,args]=commands[action];
    const output=await new Promise((resolve,reject)=>execFile(bin,args,{timeout:15000,maxBuffer:16384},(err,stdout)=>err?reject(err):resolve(stdout.trim())));
    const [state,title,artist,position]=output.split(/\r?\n/);
    return json(res,200,{ok:true,state:action==='status'?state:undefined,title:action==='status'?title:undefined,artist:action==='status'?artist:undefined,position:action==='status'?Number(position):undefined});
   }catch{return json(res,503,{error:'No se pudo controlar Música. Abre Música y autoriza la automatización del Terminal en macOS, o utiliza el modo manual.'})}
  }
  if(route.startsWith('/api/projection/')){
   if(!originAllowed(o))return json(res,403,{error:'Origen no permitido'});if(req.method!=='POST')return json(res,405,{error:'Método no válido'});cleanup();
   const data=await body(req);if(!data||typeof data!=='object')fail('Solicitud no válida');
   if(route.endsWith('/create')){limit(req,'create',20);if(ROOMS.size>=MAX_ROOMS)fail('Servicio ocupado',503);let c;do{c=code()}while(ROOMS.has(c));const r={code:c,created:Date.now(),mac:null,phone:null};ROOMS.set(c,r);const p=endpoint(r,'mac');return json(res,200,{code:c,token:p.token})}
   if(route.endsWith('/join')){limit(req,'join',35);const r=ROOMS.get(String(data.code||'').toUpperCase().replace(/[\s-]/g,''));if(!r||r.phone)fail('Código incorrecto, vencido o ya vinculado. Genera uno nuevo en el Mac.',404);const p=endpoint(r,'phone');persist();return json(res,200,{code:r.code,token:p.token})}
   const p=TOKENS.get(String(data.token||''));if(!p)fail('Sesión finalizada. Genera un código nuevo.',401);
   if(route.endsWith('/close')){drop(p.room);return json(res,200,{ok:true})}
   if(route.endsWith('/resume')){p.seq=0;p.outSeq=0;p.incoming=[];p.last=Date.now();return json(res,200,{ok:true,epoch:serverEpoch})}
   if(!route.endsWith('/exchange'))fail('Ruta no válida',404);
   if(data.epoch&&data.epoch!==serverEpoch)return json(res,200,{reset:true,epoch:serverEpoch});
   p.last=Date.now();const peer=peerOf(p);const ack=Number(data.ack)||0;if(Number.isSafeInteger(ack)&&ack>=0&&ack<=p.outSeq)p.incoming=p.incoming.filter(x=>x.seq>ack);
   const out=Array.isArray(data.out)?data.out.slice(0,100):[];for(const item of out){if(!item||!Number.isSafeInteger(item.seq)||item.seq<=p.seq||item.seq!==p.seq+1)continue;if(validMessage(p.role,item.msg)&&peer){if(['clock','snapshot','micmode','board','musicState'].includes(item.msg.t))peer.incoming=peer.incoming.filter(x=>x.msg.t!==item.msg.t);if(peer.incoming.length>=500)fail('Conexión saturada. Intenta de nuevo.',409);peer.incoming.push({seq:++peer.outSeq,msg:item.msg})}p.seq=item.seq}
   return json(res,200,{epoch:serverEpoch,ack:p.seq,peer:!!peer,active:!!peer&&Date.now()-peer.last<12000,incoming:p.incoming.slice(0,100)})
  }
  if(req.method!=='GET'&&req.method!=='HEAD')return json(res,405,{error:'Método no válido'});
  const name=route==='/'?'index.html':route.slice(1);if(!publicFiles.has(name))return json(res,404,{error:'No encontrado'});
  const fp=path.join(__dirname,name);if(!fs.existsSync(fp))return json(res,404,{error:'No encontrado'});res.writeHead(200,{'Content-Type':fileTypes[path.extname(name)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});if(req.method==='HEAD')return res.end();fs.createReadStream(fp).pipe(res);
 }catch(e){if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:'Error del servicio'});else res.end()}
});
srv.listen(PORT,APPLE_LOCAL?'127.0.0.1':'0.0.0.0',()=>console.log('HAVYCO V10.4 listening on port '+PORT+(APPLE_LOCAL?' (Apple Music local activo)':'')));setInterval(cleanup,60000).unref();
