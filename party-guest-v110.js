(function(){
'use strict';
const P=HavycoParty,{E,message}=P,base=location.hostname.endsWith('github.io')?'https://havyco-karaoke-production.up.railway.app':location.origin,key='havyco_party_guest_v110';
let session=null,state=null,timer=0,gen=0,busy=false,rendered=-1;
const params=new URLSearchParams(location.search),hash=new URLSearchParams(location.hash.slice(1));
const initialCode=(params.get('room')||hash.get('room')||'').toUpperCase().replace(/[^A-Z2-9]/g,'').slice(0,8),admin=hash.get('admin');
if(admin)history.replaceState(null,'',location.pathname+location.search);
E('code').value=initialCode;
const request=(a,d={})=>{if(!session)throw Error('Primero entra a la sala.');return P.api(base,a,{...d,token:session.token})};
const search=P.wireSearch({request,accept:render,ready:()=>!!state?.searchReady,performer:()=>state?.role==='host'?E('performer').value.trim()||state.name:''});
function render(s){if(!s)return;if(state&&s.revision<state.revision)return;state=s;const host=s.role==='host';E('joinPanel').hidden=true;E('guestPanel').hidden=false;E('adminPanel').hidden=!host;E('performerField').hidden=!host;E('roleLabel').textContent=host?'Anfitrión · Control privado':'Participante · Sala '+s.code;E('welcome').textContent=s.name;E('connection').textContent='Sala '+s.code;E('connection').classList.add('online');message('partyStatus',s.stageOnline?'🟢 Pantalla Mac conectada · '+s.guests+' invitados en línea':'Sala activa. Esperando la pantalla del Mac.',s.stageOnline?'good':'');
 const last=s.history?.find(x=>Number.isFinite(x.score));E('currentSinger').textContent=s.current?.name||last?.name||'Sin actuación';E('currentTitle').textContent=s.current?.title||last?.title||'El anfitrión seleccionará el turno.';E('liveBadge').textContent=s.stage.playing?'▶ Cantando':s.current?'Turno actual':last?'Último resultado':'Esperando';E('liveScore').textContent=s.current?(s.stage.score??'—'):(last?.score??'—');E('micInfo').textContent=s.stage.hint||'';
 E('searchBadge').textContent=s.searchReady?'Búsqueda activa':'Solo enlaces';search.setReady(s.searchReady);if(!s.searchReady&&!E('searchStatus').textContent)message('searchStatus','El anfitrión debe configurar la búsqueda una vez. Por ahora puedes enviar enlaces.');if(s.searchReady&&E('searchStatus').textContent.startsWith('El anfitrión debe'))message('searchStatus','Ya puedes buscar canciones.','good');
 if(rendered!==s.revision){rendered=s.revision;P.queue(host,s,act);P.board(s)}
 const my=s.queue.findIndex(q=>q.mine);E('myTurn').textContent=s.current?.mine?'¡Es tu turno!':my>=0?'Tu próxima canción está en el puesto '+(my+1)+'.':host?'Puedes ordenar y quitar canciones.':'Añade tu canción y espera el turno.';
 for(const b of E('adminPanel').querySelectorAll('[data-command]')){const a=b.dataset.command;b.disabled=!s.stageOnline||(a==='next'?(!!s.current||!s.queue.length):!s.current||(a==='play'||a==='mic')&&!s.stage.ready||a==='mic'&&['voice','listening','waiting'].includes(s.stage.mic))}

}
async function act(a,d){try{render((await request(a,d)).state)}catch(e){message('partyStatus',e.message,'error')}}
function logout(txt=''){gen++;clearTimeout(timer);session=null;state=null;rendered=-1;P.forget(key);E('joinPanel').hidden=false;E('guestPanel').hidden=true;E('joinBtn').disabled=false;E('connection').textContent='Sin sala';E('connection').classList.remove('online');message('joinStatus',txt);E('results').replaceChildren()}
async function poll(g){if(g!==gen||!session)return;try{const j=await request('state');if(g!==gen)return;render(j.state)}catch(e){if(g!==gen)return;if(e.status===401){logout(e.message);return}E('connection').textContent='Reconectando';E('connection').classList.remove('online');message('partyStatus',e.message+' · Reintentando…','error')}if(g===gen)timer=setTimeout(()=>poll(g),1600)}
function connect(s,j){session=s;P.save(key,s);state=null;rendered=-1;if(j)render(j);poll(++gen)}
E('joinForm').onsubmit=async ev=>{ev.preventDefault();if(busy)return;busy=true;E('joinBtn').disabled=true;message('joinStatus','Entrando a la sala…');try{const code=E('code').value.trim().toUpperCase(),name=E('name').value.trim();const j=await P.api(base,'join',{code,name});connect({token:j.token,code:j.state.code,name:j.state.name,role:'guest'},j.state)}catch(e){message('joinStatus',e.message,'error')}finally{busy=false;E('joinBtn').disabled=false}};
E('leaveBtn').onclick=async()=>{if(!session)return;if(session.role==='guest'){if(!confirm('¿Salir? Tus canciones enviadas permanecerán en la lista.'))return;try{await request('leave')}catch(e){if(e.status!==401){message('partyStatus',e.message,'error');return}}}logout('Has salido de la sala.')};
for(const b of E('adminPanel').querySelectorAll('[data-command]'))b.onclick=async()=>{try{await request('control',{action:b.dataset.command});message('adminStatus','Orden enviada al Mac.','good')}catch(e){message('adminStatus',e.message,'error')}};
const saved=P.load(key);
if(admin){if(/^[A-Za-z0-9_-]{43}$/.test(admin)){session={token:admin,role:'host'};message('joinStatus','Abriendo control del anfitrión…');request('state').then(j=>{if(j.state.role!=='host')throw Error('No es un enlace de anfitrión.');connect({...session,code:j.state.code,name:j.state.name},j.state)}).catch(e=>logout(e.message))}else message('joinStatus','Enlace privado no válido.','error')}
else if(saved?.token&&(!initialCode||saved.code===initialCode)){E('name').value=saved.name||'';E('code').value=saved.code||initialCode;session=saved;message('joinStatus','Recuperando tu sala…');connect(saved,null);}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session){clearTimeout(timer);poll(++gen)}});
})();
