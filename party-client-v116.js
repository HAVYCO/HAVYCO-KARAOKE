(function(root){
'use strict';
const E=id=>document.getElementById(id),el=(tag,className,text)=>{const e=document.createElement(tag);if(className)e.className=className;if(text!==undefined)e.textContent=text;return e};
const uid=()=>root.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
function relay(value){const u=new URL(value);if(u.username||u.password||!(u.protocol==='https:'||u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)))throw Error('Usa un dominio HTTPS de Railway o localhost.');return u.origin}
function defaultRelay(){try{const saved=localStorage.getItem('havyco_party_relay_v110');if(saved)return relay(saved)}catch{}return (['127.0.0.1','localhost'].includes(location.hostname)||location.hostname.endsWith('github.io'))?'https://havyco-karaoke-production.up.railway.app':location.origin}
async function api(base,action,data={}){const c=new AbortController(),timer=setTimeout(()=>c.abort(),18000);try{const r=await fetch(relay(base)+'/api/party/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store',credentials:'omit',signal:c.signal});let j;try{j=await r.json()}catch{throw Error('El servicio no tiene instalada la versión requerida. Revisa Railway.')}if(!r.ok){const e=Error(j.error||'Error de conexión');e.status=r.status;throw e}return j}catch(e){if(e.name==='AbortError'||e instanceof TypeError)throw Error('No se pudo contactar el servicio de conexión.');throw e}finally{clearTimeout(timer)}}
function parseId(v){v=String(v||'').trim();if(/^[\w-]{11}$/.test(v))return v;try{const u=new URL(v),h=u.hostname.toLowerCase(),p=u.pathname.split('/').filter(Boolean);if(!['https:','http:'].includes(u.protocol))return '';let x='';if(h==='youtu.be')x=p[0];else if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','www.youtube-nocookie.com','youtube-nocookie.com'].includes(h))x=u.searchParams.get('v')||(['embed','shorts','live'].includes(p[0])?p[1]:'');return /^[\w-]{11}$/.test(x||'')?x:''}catch{return ''}}
function message(id,text,type=''){const e=E(id);if(!e)return;e.textContent=text;e.classList.toggle('error',type==='error');e.classList.toggle('good',type==='good')}
function button(label,fn,className='secondary'){const b=el('button',className,label);b.type='button';b.onclick=fn;return b}
function queue(host,state,act,recover){const target=E('queue'),scroll=target.scrollTop;target.replaceChildren();E('queueCount').textContent=state.queue.length;if(!state.queue.length){target.append(el('p','emptylist','Aún no hay canciones en espera.'));return}
 state.queue.forEach((q,i)=>{const row=el('div',q.problem?'queue-row queue-problem':'queue-row'),body=el('div','queue-text');body.append(el('strong','',q.title),el('small','',q.name+(q.mine?' · Tu canción':'')+(q.problem?' · Cambiar vídeo pendiente':'')));row.append(el('span','queue-number',String(i+1)),HavycoAvatar.image(q.avatar),body);
 if(host){const up=button('↑',()=>act('move',{uid:q.uid,direction:-1}));up.disabled=i===0;up.setAttribute('aria-label','Subir '+q.title);const down=button('↓',()=>act('move',{uid:q.uid,direction:1}));down.disabled=i===state.queue.length-1;down.setAttribute('aria-label','Bajar '+q.title);row.append(up,down)}
 if(q.problem&&(host||q.mine)&&recover){row.append(button('Cambiar vídeo',()=>recover(q)))}
 if(host||q.mine){const remove=button('Quitar',()=>act('remove',{uid:q.uid}));remove.setAttribute('aria-label','Quitar '+q.title);row.append(remove)}target.append(row)});target.scrollTop=scroll}
function board(state){const t=E('ranking');if(!t)return;t.replaceChildren();if(!state.board.length){t.append(el('p','emptylist','Los resultados aparecerán después de cantar.'));return}for(const r of state.board){const row=el('div','rank-row'),b=el('div','queue-text');b.append(el('strong','',r.name),el('small','',r.mode==='exigente'?'Exigente':'Recreativo'));row.append(el('span','queue-number',String(r.place)),HavycoAvatar.image(r.avatar),b,el('b','',r.score+' pts'));t.append(row)}}
function wireSearch({request,accept,ready=()=>true,performer=()=>'',avatar=()=>undefined,status='searchStatus'}){
 let busy=false;
 const enqueue=async (id,title,button)=>{if(button)button.disabled=true;try{const name=performer();if(name===null)throw Error('Escribe el nombre del cantante.');const j=await request('enqueue',{id,title,name,avatar:avatar(),request:uid()});accept(j.state);message(status,'✓ '+(name||'Participante')+' · '+title,'good');return true}catch(e){message(status,e.message,'error');return false}finally{if(button)button.disabled=false}};
 E('searchForm').onsubmit=async ev=>{ev.preventDefault();if(busy||!ready())return;const query=E('query').value.trim();if(query.length<2){message(status,'Escribe al menos dos caracteres.','error');return}busy=true;E('searchBtn').disabled=true;message(status,'Buscando en YouTube…');E('results').replaceChildren();try{const j=await request('search',{query});for(const x of j.results||[]){const row=el('div','result-row'),img=el('img'),body=el('div','queue-text');img.src='https://i.ytimg.com/vi/'+x.id+'/mqdefault.jpg';img.alt='';img.loading='lazy';body.append(el('strong','',x.title),el('small','',x.channel));const b=button('Añadir',()=>enqueue(x.id,x.title,b),'');row.append(img,body,b);E('results').append(row)}message(status,j.results?.length?'Selecciona una versión de karaoke.':'No se encontraron vídeos. Prueba otra canción o pega un enlace.')}catch(e){message(status,e.message,'error');E('manual')&&(E('manual').open=true)}finally{busy=false;E('searchBtn').disabled=!ready()}};
 E('manualForm').onsubmit=async ev=>{ev.preventDefault();const b=ev.submitter,id=parseId(E('manualLink').value),title=E('manualTitle').value.trim();if(!id||!title){message(status,'Pega un enlace de YouTube válido y escribe el título.','error');return}if(await enqueue(id,title,b)){E('manualLink').value='';E('manualTitle').value=''}};
 return {setReady(on){E('searchBtn').disabled=!on||busy}}
}
// Shared recovery UI: the target is a particular turn + attempt, never just a singer name.
function wireRecovery({request,accept,host=false,ready=()=>true,locked=()=>false}){
 let state=null,target=null,signature='',busy=false,chosenUid=null;
 const ref=q=>q?{uid:q.uid,attempt:q.attempt||0}:null;
 const sig=q=>q?q.uid+'|'+(q.attempt||0):'';
 const permitted=q=>!!q?.problem&&(host||state?.role==='host'||q.mine);
 const canAct=()=>!!target&&!busy&&!locked()&&(!target.problem.measured||host||state?.role==='host')&&!(state?.current?.uid===target.uid&&state?.stage?.mic==='revealing');
 const setButtons=()=>{const on=canAct(),active=state?.current?.uid===target?.uid,admin=host||state?.role==='host';E('recoverySearchBtn').disabled=!on||!ready();E('recoveryReplaceBtn').disabled=!on;E('recoveryRetry').hidden=!active||!admin||!!target?.problem?.permanent;E('recoveryRetry').disabled=!on;E('recoveryPostpone').hidden=!active;E('recoveryPostpone').disabled=!on;E('recoveryClose').hidden=active;for(const b of E('recoveryResults').querySelectorAll('button'))b.disabled=!on};
 function sync(s){
  state=s;let q=chosenUid?(s?.queue||[]).find(x=>x.uid===chosenUid&&permitted(x)):null;
  if(!q){chosenUid=null;q=permitted(s?.current)?s.current:null}target=q||null;
  const key=sig(target);E('videoRecovery').hidden=!target;
  if(key!==signature){signature=key;E('recoveryResults').replaceChildren();E('recoveryQuery').value=target?.title.slice(0,120)||'';E('recoveryLink').value='';E('recoveryTitle').value='';message('recoveryStatus','')}
  if(!target)return;
  const active=state.current?.uid===target.uid,problem=target.problem;
  E('recoverySinger').textContent=target.name+' · '+(active?'Turno reservado':'En lista de espera');E('recoverySong').textContent=target.title;
  let hint=problem.permanent?'YouTube no permite reproducir este vídeo aquí o ya no está disponible.':'No se pudo reproducir el vídeo. Puedes sustituirlo'+((host||state.role==='host')&&active?' o reintentarlo':'')+'.';
  hint+=' '+(active?'El turno sigue reservado. Si lo pospones, pasa al final de la lista.':'Puedes elegir otro vídeo sin perder tu posición.');
  if(problem.measured)hint+=' Ya hay voz medida. El anfitrión puede finalizar con la puntuación válida o autorizar descartarla al cambiar.';
  if(!ready())hint+=' La búsqueda requiere la clave de YouTube; también puedes pegar un enlace.';
  E('recoveryHint').textContent=hint;setButtons()
 }
 function open(q){if(!permitted(q))return;chosenUid=state?.current?.uid===q.uid?null:q.uid;sync(state);E('videoRecovery').scrollIntoView?.({block:'nearest'})}
 E('recoveryClose').onclick=()=>{chosenUid=null;sync(state)};
 async function change(action,extra={}){
  if(!canAct())return;const q=target,key=sig(q),who=q.name;
  if(action==='postpone'&&!confirm('¿Posponer el turno de '+who+' al final de la lista, sin calificarlo?'))return;
  if(q.problem.measured&&!confirm('Hay voz medida. ¿Descartar esa medición para realizar este cambio?'))return;
  busy=true;setButtons();message('recoveryStatus','Aplicando cambio…');
  try{const j=await request(action,{...ref(q),...extra,discard:!!q.problem.measured});if(sig(target)!==key)return;accept(j.state);message('searchStatus',action==='postpone'?'✓ '+who+' conserva su turno al final de la lista.':'✓ '+who+' conserva su turno.', 'good')}
  catch(e){if(sig(target)===key)message('recoveryStatus',e.message,'error')}
  finally{busy=false;setButtons()}
 }
 E('recoveryPostpone').onclick=()=>change('postpone');E('recoveryRetry').onclick=()=>change('retry-video');
 E('recoveryManualForm').onsubmit=ev=>{ev.preventDefault();const id=parseId(E('recoveryLink').value),title=E('recoveryTitle').value.trim();if(!id||!title){message('recoveryStatus','Escribe un título y un enlace de YouTube válido.','error');return}return change('replace',{id,title})};
 E('recoverySearch').onsubmit=async ev=>{
  ev.preventDefault();if(!canAct()||!ready())return;const query=E('recoveryQuery').value.trim();if(query.length<2){message('recoveryStatus','Escribe el nombre de la canción.','error');return}
  const q=target,key=sig(q);busy=true;setButtons();E('recoveryResults').replaceChildren();message('recoveryStatus','Buscando versiones…');
  try{const j=await request('search',{query});if(sig(target)!==key)return;const results=(j.results||[]).filter(x=>x.id!==q.id);for(const x of results){const row=el('div','result-row'),img=el('img'),body=el('div','queue-text');img.src='https://i.ytimg.com/vi/'+x.id+'/mqdefault.jpg';img.alt='';img.loading='lazy';body.append(el('strong','',x.title),el('small','',x.channel));row.append(img,body,button('Usar esta versión',()=>{if(sig(target)===key)return change('replace',{id:x.id,title:x.title})},''));E('recoveryResults').append(row)}message('recoveryStatus',results.length?'Elige una versión. No se garantiza que todas permitan reproducirse.':'No hay otras versiones. Cambia la búsqueda o pega un enlace.')}
  catch(e){if(sig(target)===key){message('recoveryStatus',e.message,'error');E('recoveryManual').open=true}}
  finally{busy=false;setButtons()}
 };
 return {sync,open,refresh:setButtons}
}
async function copy(value){try{await navigator.clipboard.writeText(value);return true}catch{try{const t=document.createElement('textarea');t.value=value;t.style.position='fixed';t.style.opacity='0';document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();return ok}catch{return false}}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
function load(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}}
function forget(k){try{localStorage.removeItem(k)}catch{}}
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js?v=116').catch(()=>{});
root.HavycoParty={E,el,uid,relay,defaultRelay,api,parseId,message,button,queue,board,wireSearch,wireRecovery,copy,save,load,forget};
})(window);
