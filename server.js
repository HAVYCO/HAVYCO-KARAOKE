'use strict';
// HAVYCO Party: one host, multiple guests, server-authoritative queue.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const PORT=Number(process.env.PORT)||8080,ROOMS=new Map(),TOKENS=new Map(),RATE=new Map();
const ALPH='23456789ABCDEFGHJKLMNPQRSTUVWXYZ',MAX_ROOMS=200,ROOM_IDLE=3*3600e3,MAX_AGE=24*3600e3;
const ENV_KEY=String(process.env.YOUTUBE_API_KEY||'').trim();
const originAllowed=o=>!o||o==='https://havyco.github.io'||o==='https://havyco-karaoke-production.up.railway.app'||o===process.env.CLIENT_ORIGIN||/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)||(process.env.RAILWAY_PUBLIC_DOMAIN&&o==='https://'+process.env.RAILWAY_PUBLIC_DOMAIN);
const files=new Set(['index.html','pantalla.html','party-v116.css','party-client-v116.js','party-guest-v116.js','party-host-v116.js','vocal-v112.js','contest-v114.js','sound-v115.js','score-reveal-v111.js','qr-v102.js','aplausos-reales.mp3','icon-192.png','icon-512.png','manifest.webmanifest','sw.js','avatar-v114.js','podium-v116.js','escenario-premiacion-v116.webp',...Array.from({length:16},(_,i)=>'avatar-a'+String(i+1).padStart(2,'0')+'.webp')]);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.mp3':'audio/mpeg','.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json'};
function json(res,status,value){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});res.end(JSON.stringify(value))}
function fail(message,status=400){const e=new Error(message);e.status=status;throw e}
function body(req){return new Promise((resolve,reject)=>{const chunks=[];let bytes=0;req.on('data',b=>{bytes+=b.length;if(bytes<=32768)chunks.push(b)});req.on('end',()=>{if(bytes>32768)return reject(Object.assign(Error('Solicitud demasiado grande'),{status:413}));try{const value=JSON.parse(Buffer.concat(chunks).toString()||'{}');if(!value||typeof value!=='object'||Array.isArray(value))fail('Solicitud inválida');resolve(value)}catch(e){reject(Object.assign(e,{status:400}))}});req.on('error',reject)})}
const txt=(x,n=100)=>typeof x==='string'?x.trim().slice(0,n):'',uuid=()=>crypto.randomUUID(),token=()=>crypto.randomBytes(32).toString('base64url'),validId=x=>typeof x==='string'&&/^[\w-]{11}$/.test(x);
const validKey=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{20,150}$/.test(x);
function limit(key,max,ms=60000){const now=Date.now();let v=RATE.get(key);if(!v||now-v.start>=ms){v={start:now,n:0,ms};RATE.set(key,v)}if(++v.n>max)fail('Demasiados intentos. Espera un momento.',429)}
function drop(r){ROOMS.delete(r.code);for(const p of r.people.values())TOKENS.delete(p.token);TOKENS.delete(r.host.token)}
function cleanup(){const now=Date.now();for(const r of ROOMS.values())if(now-r.last>ROOM_IDLE||now-r.created>MAX_AGE)drop(r);for(const [k,v] of RATE)if(now-v.start>v.ms)RATE.delete(k)}
const avatarId=x=>typeof x==='string'&&/^a(?:0[1-9]|1[0-6])$/.test(x);
function avatarInput(x){if(x===undefined)return 'a01';if(!avatarId(x))fail('Avatar no válido.');return x}
function person(r,name,role,avatar='a01'){const p={id:uuid(),name,role,token:token(),room:r,last:Date.now(),participants:[name],avatars:new Map([[name,avatar]])};TOKENS.set(p.token,p);if(role==='host')r.host=p;else r.people.set(p.id,p);return p}
function authenticate(data){const p=TOKENS.get(String(data.token||''));if(!p)fail('Sala finalizada o sesión vencida. Escanea el QR nuevamente.',401);p.last=Date.now();p.room.last=p.last;return p}
function hostOnly(p){if(p.role!=='host')fail('Solo el anfitrión puede realizar esta acción.',403)}
function itemPublic(x,p){return x?{uid:x.uid,id:x.id,title:x.title,name:x.name,avatar:x.avatar||'a01',mine:x.owner===p.id,added:x.added,attempt:x.attempt||0,problem:x.problem||null}:null}
function rank(rows,limit=30){const best=new Map();for(const x of rows){if(!Number.isFinite(x.score))continue;const k=x.name.normalize('NFKC').toLocaleLowerCase('es')+'|'+x.mode,old=best.get(k);if(!old||x.score>old.score)best.set(k,x)}return ['recreativo','exigente'].flatMap(mode=>{const list=[...best.values()].filter(x=>x.mode===mode).sort((a,b)=>b.score-a.score||a.finished-b.finished);return list.slice(0,limit).map(x=>({place:list.findIndex(y=>y.score===x.score)+1,name:x.name,avatar:x.avatar||'a01',score:x.score,mode:x.mode,title:x.title}))})}
function podiumSnapshot(r){
 const board=rank(r.history,Infinity),groups=['recreativo','exigente'].map(mode=>({mode,places:[1,2,3].map(place=>({place,entries:board.filter(x=>x.mode===mode&&x.place===place)})).filter(x=>x.entries.length)})).filter(g=>g.places.length);
 if(!groups.length)fail('Todavía no hay actuaciones con puntuación válida.',409);
 return {round:r.round,published:false,created:Date.now(),groups};
}
function publicPodium(r,p){if(!r.podium)return null;return p.role==='host'||r.podium.published?r.podium:{round:r.podium.round,published:false};}
function state(r,p){const now=Date.now();return {code:r.code,role:p.role,name:p.name,participants:[...p.participants],avatars:Object.fromEntries(p.avatars),registered:[...r.people.values()].reduce((n,g)=>n+g.participants.length,0)+Math.max(0,r.host.participants.length-1),queue:r.queue.map(x=>itemPublic(x,p)),current:itemPublic(r.current,p),board:rank(r.history),history:r.history.slice(-30).reverse().map(x=>({name:x.name,avatar:x.avatar||'a01',title:x.title,score:x.score,mode:x.mode,reason:x.reason||'',finished:x.finished})),guests:[...r.people.values()].filter(g=>now-g.last<45000).length,searchReady:!!(r.key||ENV_KEY),stageOnline:now-r.stageAt<12000,stage:r.stage,podium:publicPodium(r,p),round:r.round,revision:r.revision}}
function reply(res,r,p,extra={}){return json(res,200,{ok:true,state:state(r,p),...extra})}
const commands=new Set(['next','play','pause','mic','finish','skip']);
function changed(r){r.revision++}
function idleStage(){return {playing:false,ready:false,score:null,mic:'off',level:0,hint:''}}
const normName=name=>name.normalize('NFKC').toLocaleLowerCase('es');
function parseTrack(d,p){
 const id=txt(d.id,11),title=txt(d.title,160),wanted=txt(d.name,80)||p.name;
 const name=p.role==='host'?wanted:p.participants.find(n=>normName(n)===normName(wanted));
 if(!name)fail('Registra primero al cantante en este celular.',400);
 if(!validId(d.id)||!title)fail('Vídeo o título no válidos.');
 const requested=d.avatar===undefined?undefined:avatarInput(d.avatar);const profile=p.participants.find(n=>normName(n)===normName(name));const avatar=p.role==='host'?(requested||p.avatars.get(profile)||'a01'):(p.avatars.get(name)||'a01');
 return {uid:uuid(),id,title,name,avatar,owner:p.id,added:Date.now(),attempt:0,problem:null}
}
function decode(s){return String(s||'').replace(/&(?:amp|quot|lt|gt|#39|#x27|apos);/g,x=>({'&amp;':'&','&quot;':'"','&lt;':'<','&gt;':'>','&#39;':"'",'&#x27;':"'",'&apos;':"'"})[x]).slice(0,160)}
async function search(r,p,query){
 query=txt(query,120);if(query.length<2)fail('Escribe al menos dos caracteres.');const key=r.key||ENV_KEY;if(!validKey(key))fail('El anfitrión aún no ha configurado la búsqueda. Puedes enviar un enlace de YouTube.',503);
 const q=/\bkaraoke\b/i.test(query)?query:query+' karaoke',cacheKey=q.toLowerCase(),cached=r.cache.get(cacheKey);if(cached&&Date.now()-cached.at<300000)return cached.results.filter(x=>!r.unavailable.has(x.id));
 limit('search-room:'+r.code,30);limit('search-person:'+p.id,8);if(!r.key)limit('search-server-daily',80,24*3600e3);
 const params=new URLSearchParams({part:'snippet',type:'video',q,maxResults:'12',videoEmbeddable:'true',videoSyndicated:'true',key});
 let res,j;try{res=await fetch('https://www.googleapis.com/youtube/v3/search?'+params,{signal:AbortSignal.timeout(12000)});j=await res.json()}catch{fail('YouTube no respondió. Intenta otra vez o pega el enlace.',503)}
 if(!res.ok){const reason=j?.error?.errors?.[0]?.reason||'';fail(reason==='quotaExceeded'||reason==='dailyLimitExceeded'?'Cuota de búsqueda de YouTube agotada. Pega enlaces de vídeos.':'La clave de YouTube no está autorizada para esta búsqueda. Consulta al anfitrión o usa un enlace.',503)}
 const results=(j.items||[]).filter(x=>validId(x?.id?.videoId)).slice(0,12).map(x=>({id:x.id.videoId,title:decode(x.snippet?.title)||'Vídeo de YouTube',channel:decode(x.snippet?.channelTitle)}));if(r.cache.size>=100)r.cache.delete(r.cache.keys().next().value);r.cache.set(cacheKey,{at:Date.now(),results});return results.filter(x=>!r.unavailable.has(x.id))
}
const srv=http.createServer(async(req,res)=>{
 try{
  const o=req.headers.origin;if(o&&originAllowed(o)){res.setHeader('Access-Control-Allow-Origin',o);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Methods','POST, GET, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type')}
  const u=new URL(req.url,'http://localhost'),route=u.pathname;
  if(req.method==='OPTIONS'){res.writeHead(originAllowed(o)?204:403);return res.end()}
  if(route==='/health')return json(res,200,{ok:true,version:'11.6.0'});
  if(route.startsWith('/api/party/')){
   if(!originAllowed(o))fail('Origen no permitido',403);if(req.method!=='POST')fail('Método no válido',405);cleanup();const d=await body(req),a=route.slice(11),ip=req.socket.remoteAddress||'unknown';
   if(a==='create'){
    limit('create:'+ip,25);if(ROOMS.size>=MAX_ROOMS)fail('Servicio ocupado',503);let code;do{code=Array.from({length:8},()=>ALPH[crypto.randomInt(ALPH.length)]).join('')}while(ROOMS.has(code));
    const r={code,created:Date.now(),last:Date.now(),host:null,people:new Map(),queue:[],current:null,history:[],podium:null,revision:0,round:1,key:'',cache:new Map(),unavailable:new Set(),stageAt:0,stage:{playing:false,ready:false,score:null,mic:'off',level:0},commands:[],commandSeq:0,requests:new Map()};ROOMS.set(code,r);const p=person(r,txt(d.name,80)||'Anfitrión','host');return reply(res,r,p,{token:p.token})
   }
   if(a==='join'){
    limit('join:'+ip,120);const r=ROOMS.get(txt(d.code,12).toUpperCase().replace(/[\s-]/g,'')),name=txt(d.name,80);if(!r)fail('Código incorrecto o sala finalizada.',404);if(!name)fail('Escribe tu nombre.');if(r.people.size>=100)fail('Sala llena (100 invitados).',409);const p=person(r,name,'guest',avatarInput(d.avatar));return reply(res,r,p,{token:p.token})
   }
   const p=authenticate(d),r=p.room;limit('req:'+p.id,150);
   if(a==='state')return reply(res,r,p);
   if(a==='search')return json(res,200,{ok:true,results:await search(r,p,d.query)});
   if(a==='register'){
    const name=txt(d.name,80);if(!name||/[\x00-\x1f\x7f]/.test(name))fail('Escribe un nombre válido.');
    const avatar=avatarInput(d.avatar);const existing=p.participants.find(n=>normName(n)===normName(name));
    if(existing)return reply(res,r,p,{participant:existing});
    if(p.participants.length>=30)fail('Este celular ya tiene 30 participantes registrados.',409);
    p.participants.push(name);p.avatars.set(name,avatar);changed(r);return reply(res,r,p,{participant:name})
   }
   if(a==='avatar'){
    const name=p.participants.find(n=>normName(n)===normName(txt(d.name,80)));if(!name)fail('Solo puedes personalizar cantantes registrados en este celular.',403);if(!avatarId(d.avatar))fail('Avatar no válido.');p.avatars.set(name,d.avatar);for(const q of r.queue)if(q.owner===p.id&&normName(q.name)===normName(name))q.avatar=d.avatar;changed(r);return reply(res,r,p,{participant:name});
   }
   if(a==='enqueue'){
    if(r.podium)fail('El concurso ha terminado. Espera un nuevo concurso.',409);
    const request=txt(d.request,90),dedupe=p.id+'|'+request;if(request&&r.requests.has(dedupe))return reply(res,r,p,{uid:r.requests.get(dedupe)});
    if(r.queue.length+(r.current?1:0)>=80)fail('La lista está llena. Espera un turno.',409);const item=parseTrack(d,p);if(r.unavailable.has(item.id))fail('Este vídeo ya falló en esta sala. Elige otra versión.',409);
    if(p.role==='guest'){
     const own=r.queue.filter(x=>x.owner===p.id);
     if(own.length>=30)fail('Este celular tiene 30 canciones pendientes. Espera un turno.',409);
     if(own.filter(x=>normName(x.name)===normName(item.name)).length>=5)fail('Este cantante tiene cinco canciones pendientes. Elige otro participante o espera su turno.',409);
    }
    r.queue.push(item);if(request){r.requests.set(dedupe,item.uid);if(r.requests.size>1000)r.requests.delete(r.requests.keys().next().value)}changed(r);return reply(res,r,p,{uid:item.uid})
   }
   if(a==='remove'){const i=r.queue.findIndex(x=>x.uid===d.uid);if(i<0)fail('La canción ya no está en espera.',409);if(p.role!=='host'&&r.queue[i].owner!==p.id)fail('Solo puedes retirar tus propias canciones.',403);r.queue.splice(i,1);changed(r);return reply(res,r,p)}
   if(a==='leave'){if(p.role==='host')fail('Usa cerrar sala.',403);r.people.delete(p.id);TOKENS.delete(p.token);return json(res,200,{ok:true})}
   if(a==='replace'||a==='postpone'||a==='retry-video'){
    const active=r.current?.uid===d.uid,item=active?r.current:r.queue.find(x=>x.uid===d.uid);
    if(!item)fail('El turno ya cambió.',409);
    if(p.role!=='host'&&item.owner!==p.id)fail('Solo puedes cambiar tus propios turnos.',403);
    if(!item.problem||d.attempt!==item.attempt)fail('El turno ya cambió o el vídeo no está interrumpido.',409);
    if(active&&r.stage.mic==='revealing')fail('El resultado se está revelando.',409);
    if(item.problem.measured&&(p.role!=='host'||d.discard!==true))fail('El anfitrión debe decidir qué hacer con la voz ya medida.',409);
    if(a==='postpone'){
     if(!active)fail('El turno ya está en espera.',409);
     item.attempt++;item.problem={...item.problem,measured:false};r.current=null;r.queue.push(item);r.stage=idleStage();r.commands=[];changed(r);return reply(res,r,p);
    }
    if(a==='retry-video'){
     if(p.role!=='host'||!active)fail('Solo el anfitrión puede reintentar el vídeo actual.',403);
     if(item.problem.permanent)fail('Elige otra versión del vídeo.',409);
    }else{
     const title=txt(d.title,160);
     if(!validId(d.id)||!title)fail('Vídeo o título no válidos.');
     if(d.id===item.id||r.unavailable.has(d.id))fail('Elige una versión diferente que no haya fallado en esta sala.',409);
     item.id=d.id;item.title=title;
    }
    item.attempt++;item.problem=null;if(active){r.stage=idleStage();r.commands=[]}changed(r);return reply(res,r,p)
   }
   hostOnly(p);
   if(a==='video-error'){
    const item=r.current;if(!item||item.uid!==d.uid||item.attempt!==d.attempt)fail('El turno ya cambió.',409);
    if(item.problem)return reply(res,r,p);
    const code=[2,5,100,101,150,153].includes(d.code)?d.code:0,permanent=[100,101,150].includes(code);
    item.problem={code,permanent,measured:d.measured===true};
    if(permanent){if(r.unavailable.size>=300)r.unavailable.delete(r.unavailable.values().next().value);r.unavailable.add(item.id);for(const q of r.queue)if(q.id===item.id&&!q.problem)q.problem={code,permanent:true,measured:false}}
    r.stage={...idleStage(),hint:'Vídeo no disponible. El turno sigue reservado.'};r.commands=[];changed(r);return reply(res,r,p)
   }
   if(a==='configure'){const key=txt(d.key,150);if(key&&!validKey(key))fail('Clave API inválida.');r.key=key;r.cache.clear();return reply(res,r,p)}
   if(a==='stage'){
    r.stageAt=Date.now();const s=d.stage||{};if(d.uid!==undefined&&(d.uid!==(r.current?.uid||'')||(r.current&&d.attempt!==r.current.attempt)))return reply(res,r,p,{commands:[]});r.stage={playing:!!s.playing&&!r.current?.problem,ready:!!s.ready&&!r.current?.problem&&s.mic!=='revealing',score:s.mic!=='revealing'&&Number.isFinite(s.score)?Math.max(0,Math.min(100,Math.round(s.score))):null,mic:['off','waiting','voice','listening','error','saved','revealing','interrupted'].includes(s.mic)?s.mic:'off',level:Number.isFinite(s.level)?Math.max(0,Math.min(100,Math.round(s.level))):0,hint:txt(s.hint,180)};
    const ack=Number(d.ack)||0;r.commands=r.commands.filter(x=>x.seq>ack&&Date.now()-x.at<20000);return reply(res,r,p,{commands:r.commands})
   }
   if(a==='control'){if(!commands.has(d.action))fail('Acción inválida.');r.commands=r.commands.filter(x=>Date.now()-x.at<20000);if(r.commands.length>=30)fail('Demasiados comandos pendientes',409);if(Date.now()-r.stageAt>12000)fail('La pantalla Mac no está conectada.',409);r.commands.push({seq:++r.commandSeq,action:d.action,at:Date.now()});return reply(res,r,p)}
   if(a==='podium'){
    if(r.podium)return reply(res,r,p);
    if(r.current||r.queue.length)fail('Todavía hay canciones pendientes. Finaliza todos los turnos antes de premiar.',409);
    r.podium=podiumSnapshot(r);r.commands=[];changed(r);return reply(res,r,p)
   }
   if(a==='publish-podium'){
    if(!r.podium||d.round!==r.podium.round)fail('La premiación ya cambió.',409);
    if(!r.podium.published){r.podium={...r.podium,published:true};changed(r)}
    return reply(res,r,p)
   }
   if(a==='next'){
    if(r.current)fail('Finaliza el turno actual primero.',409);if(!r.queue.length)fail('No hay canciones en espera.',409);r.current=r.queue.shift();r.stage=idleStage();r.commands=[];changed(r);return reply(res,r,p)
   }
   if(a==='finish'){
    if(!r.current||r.current.uid!==d.uid||(d.attempt!==undefined&&d.attempt!==r.current.attempt))fail('El turno ya cambió.',409);
    if(d.score!==null&&d.score!==undefined&&(!Number.isFinite(d.score)||d.score<0||d.score>100))fail('Puntaje inválido.');
    const valid=Number.isFinite(d.score),reason=(valid?['partial','recovered','video-partial']:['skip','cancelled','mic-lost','no-start','insufficient','video-unavailable']).includes(d.reason)?d.reason:'';r.history.push({...r.current,score:valid?Math.round(d.score):null,mode:d.mode==='exigente'?'exigente':'recreativo',reason,finished:Date.now()});r.history=r.history.slice(-300);r.current=null;r.stage=idleStage();r.commands=[];changed(r);return reply(res,r,p)
   }
   if(a==='move'){if(d.direction!==-1&&d.direction!==1)fail('Dirección no válida.');const i=r.queue.findIndex(x=>x.uid===d.uid),j=i+(d.direction===-1?-1:1);if(i<0||j<0||j>=r.queue.length)fail('Posición no válida.',409);[r.queue[i],r.queue[j]]=[r.queue[j],r.queue[i]];changed(r);return reply(res,r,p)}
   if(a==='round'){if(r.current)fail('Finaliza el turno antes de empezar otro concurso.',409);r.history=[];r.podium=null;r.round++;changed(r);return reply(res,r,p)}
   if(a==='close'){drop(r);return json(res,200,{ok:true})}
   fail('Ruta no válida',404)
  }
  if(req.method!=='GET'&&req.method!=='HEAD')fail('Método no válido',405);
  if(route==='/apple.html'){res.writeHead(302,{Location:'/'});return res.end()}
  const name=route==='/'?'index.html':route.slice(1);if(!files.has(name))fail('No encontrado',404);
  const fp=path.join(__dirname,name);if(!fs.existsSync(fp))fail('No encontrado',404);res.writeHead(200,{'Content-Type':mime[path.extname(name)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':name==='pantalla.html'?'strict-origin-when-cross-origin':'no-referrer'});if(req.method==='HEAD')return res.end();fs.createReadStream(fp).pipe(res)
 }catch(e){if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:'Error del servicio'});else res.end()}
});
srv.listen(PORT,()=>console.log('HAVYCO PARTY V11.6 listening on port '+PORT));setInterval(cleanup,60000).unref();
