(function(){
'use strict';
const P=HavycoParty,{E,message}=P,base=location.hostname.endsWith('github.io')?'https://havyco-karaoke-production.up.railway.app':location.origin,key='havyco_party_guest_v110';
let session=null,state=null,timer=0,gen=0,busy=false,rendered=-1,rosterSignature="",registering=false,editingAvatar=false,editingName='';
const params=new URLSearchParams(location.search),hash=new URLSearchParams(location.hash.slice(1));
const initialCode=(params.get('room')||hash.get('room')||'').toUpperCase().replace(/[^A-Z2-9]/g,'').slice(0,8),admin=hash.get('admin');
if(admin)history.replaceState(null,'',location.pathname+location.search);
E('code').value=initialCode;
const request=(a,d={})=>{if(!session)throw Error('Primero entra a la sala.');return P.api(base,a,{...d,token:session.token})};
const A=HavycoAvatar,joinPicker=A.picker(E('joinAvatarPicker')),registerPicker=A.picker(E('registerAvatarPicker'));
const profile=name=>Object.hasOwn(state?.avatars||{},name)?state.avatars[name]:'a01';
const search=P.wireSearch({request,accept:render,ready:()=>!!state?.searchReady&&!state?.podium,performer:()=>E('performerSelect').value||state?.name||null});
const recovery=P.wireRecovery({request,accept:render,ready:()=>!!state?.searchReady});
function render(s){if(!s)return;if(state&&s.revision<state.revision)return;state=s;const host=s.role==='host';E('joinPanel').hidden=true;E('guestPanel').hidden=false;E('adminPanel').hidden=!host;E('performerField').hidden=false;renderRoster(s);E('roleLabel').textContent=host?'Anfitrión · Control privado':'Participante · Sala '+s.code;E('welcome').textContent=s.name;E('connection').textContent='Sala '+s.code;E('connection').classList.add('online');message('partyStatus',s.stageOnline?'🟢 Pantalla Mac conectada · '+s.guests+' celulares en línea':'Sala activa. Esperando la pantalla del Mac.',s.stageOnline?'good':'');
 const last=s.history?.[0],interrupted=s.current&&s.stage.mic==='interrupted';E('currentSinger').textContent=s.current?.name||last?.name||'Sin actuación';A.mount(E('currentAvatar'),s.current?(s.current.avatar||'a01'):last?(last.avatar||'a01'):null);E('currentTitle').textContent=s.current?.title||last?.title||'El anfitrión seleccionará el turno.';const revealing=s.current&&s.stage.mic==='revealing';E('liveBadge').textContent=revealing?'✨ Revelando resultado':s.current?.problem?'⚠ Vídeo no disponible':interrupted?'⚠ Micrófono interrumpido':s.stage.playing?'▶ Cantando':s.current?'Turno actual':last?(Number.isFinite(last.score)?'Último resultado':'Sin puntuación'):'Esperando';E('liveScore').textContent=revealing?'…':s.current?(s.stage.score??'—'):(last?.score??'—');E('liveScore').classList.toggle('rolling',!!revealing);E('micInfo').textContent=s.current?(s.current.problem?'El participante mantiene su turno. Puede elegir otra versión.':(s.stage.hint||'')):({'video-unavailable':'Vídeo no disponible; turno retirado sin penalización.','video-partial':'Puntaje de la voz medida antes del fallo del vídeo.','mic-lost':'No hubo suficiente voz tras la desconexión.','no-start':'No se inició la puntuación.',insufficient:'Voz insuficiente para calificar.',cancelled:'Puntuación cancelada.',skip:'Turno saltado.',partial:'Puntaje de la voz medida antes de la desconexión.',recovered:'Puntaje de la voz medida antes y después de la recuperación.'}[last?.reason]||'');
 E('searchBadge').textContent=s.searchReady?'Búsqueda activa':'Solo enlaces';search.setReady(s.searchReady&&!s.podium);E('guestSearchPanel').hidden=!!s.podium;if(!s.searchReady&&!E('searchStatus').textContent)message('searchStatus','El anfitrión debe configurar la búsqueda una vez. Por ahora puedes enviar enlaces.');if(s.searchReady&&E('searchStatus').textContent.startsWith('El anfitrión debe'))message('searchStatus','Ya puedes buscar canciones.','good');
 if(rendered!==s.revision){rendered=s.revision;HavycoPodium.renderGuest(E('guestPodium'),s.podium);P.queue(host,s,act,recovery.open);P.board(s)}
 recovery.sync(s);
 const my=s.queue.findIndex(q=>q.mine);E('myTurn').textContent=s.current?.mine?'¡Es el turno de '+s.current.name+'!':my>=0?'Próximo turno de este celular: '+s.queue[my].name+' · puesto '+(my+1)+'.':host?'Puedes ordenar y quitar canciones.':'Registra a tus cantantes, añade canciones y espera el turno.';
 for(const b of E('adminPanel').querySelectorAll('[data-command]')){const a=b.dataset.command;b.disabled=!s.stageOnline||revealing||(a==='next'?(!!s.current||!s.queue.length):!s.current||(a==='play'||a==='mic')&&!s.stage.ready||(a==='play'&&interrupted)||(a==='finish'&&s.current?.problem&&!s.current.problem.measured)||a==='mic'&&['voice','listening','waiting'].includes(s.stage.mic))}

}

function renderRoster(s){
 const names=Array.isArray(s.participants)&&s.participants.length?s.participants:[s.name];
 const select=E('performerSelect'),sig=JSON.stringify(names);
 if(sig!==rosterSignature){const last=select.value||session?.selected;select.replaceChildren();for(const name of names){const option=P.el('option','',name);option.value=name;select.append(option)}select.value=names.includes(last)?last:names[0];rosterSignature=sig}
 A.mount(E('performerAvatar'),profile(select.value));
 E('participantCount').textContent=names.length+' registrado'+(names.length===1?'':'s')+' en este celular';
}
function selectSinger(name){E('performerSelect').value=name;A.mount(E('performerAvatar'),profile(name));if(session){session.selected=name;P.save(key,session)}}
E('performerSelect').onchange=()=>selectSinger(E('performerSelect').value);
E('addSinger').onclick=()=>{if(registering)return;editingAvatar=false;editingName='';E('newSingerField').hidden=false;E('saveSinger').textContent='Registrar cantante';registerPicker.set('a'+String(1+Math.floor(Math.random()*16)).padStart(2,'0'));E('registerSinger').hidden=false;E('newSinger').focus()};
E('changeAvatar').onclick=()=>{if(registering)return;editingAvatar=true;editingName=E('performerSelect').value;E('newSingerField').hidden=true;E('saveSinger').textContent='Guardar avatar de '+editingName;registerPicker.set(profile(editingName));E('registerSinger').hidden=false};
E('cancelSinger').onclick=()=>{if(registering)return;E('registerSinger').hidden=true;E('newSinger').value='';message('singerStatus','')};
async function registerSinger(){
 if(registering||!session)return;const name=editingAvatar?editingName:E('newSinger').value.trim();
 if(!name){message('singerStatus','Escribe el nombre del participante.','error');return}
 const token=session.token;registering=true;E('saveSinger').disabled=true;E('cancelSinger').disabled=true;
 try{const j=await request(editingAvatar?'avatar':'register',{name,avatar:registerPicker.value});if(token!==session?.token)return;render(j.state);selectSinger(j.participant);E('newSinger').value='';E('registerSinger').hidden=true;message('singerStatus','✓ '+j.participant+(editingAvatar?' tiene un nuevo avatar.':' está registrado y seleccionado para cantar.'),'good')}
 catch(e){message('singerStatus',e.message,'error')}finally{registering=false;E('saveSinger').disabled=false;E('cancelSinger').disabled=false}
}
E('saveSinger').onclick=registerSinger;E('newSinger').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void registerSinger()}});

async function act(a,d){try{render((await request(a,d)).state)}catch(e){message('partyStatus',e.message,'error')}}
function logout(txt=''){gen++;clearTimeout(timer);session=null;state=null;recovery.sync(null);rendered=-1;rosterSignature='';E('performerSelect').replaceChildren();E('registerSinger').hidden=true;P.forget(key);E('joinPanel').hidden=false;E('guestPanel').hidden=true;E('joinBtn').disabled=false;E('connection').textContent='Sin sala';E('connection').classList.remove('online');message('joinStatus',txt);E('results').replaceChildren()}
async function poll(g){if(g!==gen||!session)return;try{const j=await request('state');if(g!==gen)return;render(j.state)}catch(e){if(g!==gen)return;if(e.status===401){logout(e.message);return}E('connection').textContent='Reconectando';E('connection').classList.remove('online');message('partyStatus',e.message+' · Reintentando…','error')}if(g===gen)timer=setTimeout(()=>poll(g),1600)}
function connect(s,j){session=s;P.save(key,s);state=null;rendered=-1;rosterSignature='';E('performerSelect').replaceChildren();if(j)render(j);poll(++gen)}
E('joinForm').onsubmit=async ev=>{ev.preventDefault();if(busy)return;busy=true;E('joinBtn').disabled=true;message('joinStatus','Entrando a la sala…');try{const code=E('code').value.trim().toUpperCase(),name=E('name').value.trim();const j=await P.api(base,'join',{code,name,avatar:joinPicker.value});connect({token:j.token,code:j.state.code,name:j.state.name,role:'guest'},j.state)}catch(e){message('joinStatus',e.message,'error')}finally{busy=false;E('joinBtn').disabled=false}};
E('leaveBtn').onclick=async()=>{if(!session)return;if(session.role==='guest'){if(!confirm('¿Salir? Tus canciones enviadas permanecerán en la lista.'))return;try{await request('leave')}catch(e){if(e.status!==401){message('partyStatus',e.message,'error');return}}}logout('Has salido de la sala.')};
for(const b of E('adminPanel').querySelectorAll('[data-command]'))b.onclick=async()=>{if(b.dataset.command==='skip'&&!confirm('¿Retirar este turno sin guardar puntuación? El cantante sigue registrado.'))return;try{await request('control',{action:b.dataset.command});message('adminStatus','Orden enviada al Mac.','good')}catch(e){message('adminStatus',e.message,'error')}};
const saved=P.load(key);
if(admin){if(/^[A-Za-z0-9_-]{43}$/.test(admin)){session={token:admin,role:'host'};message('joinStatus','Abriendo control del anfitrión…');request('state').then(j=>{if(j.state.role!=='host')throw Error('No es un enlace de anfitrión.');connect({...session,code:j.state.code,name:j.state.name},j.state)}).catch(e=>logout(e.message))}else message('joinStatus','Enlace privado no válido.','error')}
else if(saved?.token&&(!initialCode||saved.code===initialCode)){E('name').value=saved.name||'';E('code').value=saved.code||initialCode;session=saved;message('joinStatus','Recuperando tu sala…');connect(saved,null);}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session){clearTimeout(timer);poll(++gen)}});
})();
