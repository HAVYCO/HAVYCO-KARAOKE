(function(){
'use strict';
const P=HavycoParty,{E,message}=P,key='havyco_party_host_v110',contest=new HavycoContest('havyco_mac_scores_v82');
let session=null,state=null,gen=0,timer=0,pollingGen=-1,rendered=-1,current=null,previous=null,player=null,apiPromise=null,playerGen=0,ready=false,playing=false,turnBusy=false,pendingFinish=null,lastAck=0;
let macActive=false,macPending=false,macGen=0,ctx=null,stream=null,src=null,an=null,buf=null,micTimer=0,stats=null,micState='off',level=0,micHint='Inicia después de los anuncios.',displayScore=null;
let showLive=false;try{showLive=localStorage.getItem('havyco_party_show_live_v111')==='1'}catch{}
E('showLive').checked=showLive;E('showLive').onchange=()=>{showLive=E('showLive').checked;try{localStorage.setItem('havyco_party_show_live_v111',showLive?'1':'0')}catch{}if(macActive&&stats)updateScore()};
document.addEventListener('pointerdown',()=>HavycoReveal.unlock(),{passive:true});document.addEventListener('keydown',()=>HavycoReveal.unlock());
const panel=new HavycoVocal.MicPanel(E('vocalSettings'),'party',()=>macActive||macPending);
HavycoSound.mount(E('soundSettings'),()=>macActive||macPending||playing||turnBusy);HavycoContestRender(E('contestBoard'),contest.board());
E('relay').value=P.defaultRelay();
const request=(a,d={})=>{if(!session)throw Error('Primero crea una sala.');return P.api(session.base,a,{...d,token:session.token})};
const search=P.wireSearch({request,accept:render,ready:()=>!!state?.searchReady,performer:()=>E('performer').value.trim()||null});
function setState(s,hint,pct=0,label=''){micState=s;micHint=hint;level=Math.max(0,Math.min(100,Math.round(pct)));E('micState').dataset.state=s;E('micState').textContent=label||({off:'Micrófono apagado',waiting:'Esperando',voice:'● Voz detectada',listening:'● Escuchando',error:'Micrófono no activado',saved:'Resultado guardado',revealing:'Revelando puntaje…'}[s]||s);E('micHint').textContent=hint;E('micLevel').value=level}
function score(n){displayScore=Number.isFinite(n)?Math.max(0,Math.min(100,Math.round(n))):null;E('score').textContent=displayScore??'—';E('stars').textContent=Array.from({length:5},(_,i)=>displayScore!==null&&displayScore>=20*(i+1)?'★':'☆').join(' ')}
function buttons(){const has=!!current;E('nextBtn').disabled=turnBusy||has||!state?.queue?.length;E('playBtn').disabled=!has||!ready||turnBusy||!!pendingFinish;E('pauseBtn').disabled=!has||!ready||turnBusy||!!pendingFinish;E('skipBtn').disabled=!has||turnBusy||!!pendingFinish;E('micStart').disabled=!ready||!has||macActive||macPending||turnBusy||!!pendingFinish;E('finishBtn').disabled=!has||turnBusy;E('micCancel').disabled=!macActive&&!macPending;E('newRound').disabled=has||turnBusy;E('showLive').disabled=turnBusy;E('closeRoom').disabled=micState==='revealing'}
function closeMic(reset=true){macGen++;macActive=macPending=false;clearInterval(micTimer);try{src?.disconnect()}catch{}stream?.getTracks().forEach(t=>t.stop());ctx?.close().catch(()=>{});ctx=stream=src=an=buf=null;panel.setLocked(false);panel.level(0);if(reset){stats=null;score(null);E('metrics').textContent='';setState('off','Inicia después de los anuncios.')}buttons()}
function updateScore(){if(!stats)return;const r=HavycoVocal.result(stats);score(showLive&&stats.tonal>=5?r.score:null);E('metrics').textContent='Estabilidad '+Math.round(r.stability*100)+'% · Continuidad '+Math.round(r.continuity*100)+'%';return r.score}
function sample(){
 if(!macActive||!an||!player||!stats)return;
 if(ctx.state!=='running'){stats.lastTime=null;setState('error','Cancela e inicia directamente en el Mac.');return}
 let time=0,active=false;try{active=player.getPlayerState()===1;time=player.getCurrentTime()}catch{}const prev=stats.lastTime;stats.lastTime=active?time:null;
 an.getFloatTimeDomainData(buf);const rms=HavycoVocal.rms(buf),pct=Math.min(100,rms*450);panel.level(rms);
 if(!active||prev===null||time<=prev||time-prev>.6){stats.lastPitch=null;stats.run=0;setState('waiting',active?'Esperando avance del vídeo…':'El medidor responde; solo puntúa mientras se reproduce.',pct,active?'Micrófono activo':'Vídeo en pausa');return}
 const r=HavycoVocal.take(stats,buf,ctx.sampleRate,time-prev,panel.gate());updateScore();setState(r.m===null?'listening':'voice',r.m===null?(rms<panel.gate()?'Canta cerca del micrófono.':'Sonido detectado; espera una nota clara.'):'Puntuando · '+Math.floor(stats.seconds)+' s',pct)
}
function deadline(p,ms,hint){let t;return Promise.race([p,new Promise((_,reject)=>{t=setTimeout(()=>reject(Error(hint)),ms)})]).finally(()=>clearTimeout(t))}
async function startMic(local){
 if(!current||!ready||macActive||macPending||turnBusy||pendingFinish||panel.calibrating)return;if(local){HavycoContestUnlock();HavycoReveal.unlock()}HavycoSound.stop();const g=++macGen;macPending=true;stats=null;score(null);E('metrics').textContent='';setState('waiting','Autoriza el acceso al micrófono en el Mac.',0,'Solicitando micrófono');panel.setLocked(true);buttons();
 try{const C=window.AudioContext||window.webkitAudioContext;if(!C||!navigator.mediaDevices?.getUserMedia)throw Error('Micrófono no disponible. Abre el escenario en localhost o HTTPS.');const c=new C();ctx=c;await deadline(c.resume(),2200,'Pulsa Iniciar puntuación directamente en el Mac.');if(g!==macGen)return;if(c.state!=='running')throw Error('Pulsa Iniciar puntuación directamente en el Mac.');
  const pending=navigator.mediaDevices.getUserMedia(panel.constraints());pending.then(s=>{if(g!==macGen)s.getTracks().forEach(t=>t.stop())},()=>{});const s=await deadline(pending,25000,'No se autorizó el micrófono a tiempo. Intenta en el Mac.');if(g!==macGen){s.getTracks().forEach(t=>t.stop());return}
  stream=s;src=c.createMediaStreamSource(s);an=c.createAnalyser();an.fftSize=4096;buf=new Float32Array(an.fftSize);src.connect(an);stats=HavycoVocal.stats(panel.mode);macPending=false;macActive=true;setState('listening','Canta cuando la música esté sonando.');buttons();micTimer=setInterval(sample,125);for(const t of s.getAudioTracks())t.addEventListener('ended',()=>{if(g===macGen){closeMic();setState('error','Vuelve a seleccionar el micrófono.')}})
 }catch(e){if(g!==macGen)return;closeMic();setState('error',e.name==='NotAllowedError'?'Permite el micrófono en Chrome y macOS.':e.message)}
}
function destroyPlayer(){playerGen++;ready=false;playing=false;try{player?.destroy()}catch{}player=null;E('video').replaceChildren();buttons()}
function placeholder(text){const box=P.el('div','placeholder');box.append(P.el('strong','','♫ KARAOKE'),P.el('p','',text));E('video').replaceChildren(box)}
function ytApi(){if(window.YT&&typeof YT.Player==='function')return Promise.resolve();if(apiPromise)return apiPromise;apiPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';const t=setTimeout(()=>{script.remove();reject(Error('YouTube no respondió. Comprueba Internet.'))},15000);window.onYouTubeIframeAPIReady=()=>{clearTimeout(t);resolve()};script.onerror=()=>{clearTimeout(t);script.remove();reject(Error('No se pudo cargar YouTube.'))};document.head.append(script)}).catch(e=>{apiPromise=null;throw e});return apiPromise}
async function loadTurn(item){
 HavycoReveal.cancel();HavycoSound.stop();E('revealStage').hidden=true;closeMic();destroyPlayer();previous=null;E('celebration').hidden=true;E('songTitle').textContent=item.title;E('singer').textContent=item.name;const g=playerGen;message('videoStatus','Cargando YouTube…');placeholder('Cargando vídeo');
 try{await ytApi();if(g!==playerGen)return;const mount=P.el('div');mount.id='ytMount';E('video').replaceChildren(mount);player=new YT.Player('ytMount',{width:'100%',height:'100%',videoId:item.id,playerVars:{playsinline:1,controls:1,origin:location.origin,autoplay:0},events:{onReady:()=>{if(g!==playerGen)return;ready=true;buttons();message('videoStatus','Pulsa Reproducir. Inicia la puntuación después de los anuncios.')},onStateChange:e=>{if(g!==playerGen)return;playing=e.data===1;if(playing)HavycoSound.stop();if(e.data===0&&!turnBusy)void finish(false);buttons()},onError:()=>{if(g!==playerGen)return;ready=false;playing=false;closeMic();buttons();message('videoStatus','Este vídeo no permite reproducirse aquí. Salta el turno y elige otro.','error')}}})}
 catch(e){if(g!==playerGen)return;placeholder('No se pudo cargar el vídeo.');message('videoStatus',e.message,'error')}
}
function render(s){
 if(!s||state&&s.revision<state.revision)return;state=s;E('setup').hidden=true;E('stage').hidden=false;E('connection').textContent='Sala '+s.code;E('connection').classList.add('online');E('guestCount').textContent=s.guests+' celulares conectados · '+(s.registered??s.guests)+' participantes registrados';E('roomCode').textContent=s.code;E('queueCount').textContent=s.queue.length;
 search.setReady(s.searchReady);E('keyStatus').textContent=s.searchReady?'Búsqueda configurada. Los invitados ya pueden buscar.':'Sin clave de búsqueda. Los invitados pueden añadir enlaces.';
 if(rendered!==s.revision){rendered=s.revision;P.queue(true,s,act)}
 if((s.current?.uid||'')!==(current?.uid||'')){const old=current;current=s.current;if(current)void loadTurn(current);else{closeMic(false);destroyPlayer();if(!previous&&old){score(null);setState('off','Turno finalizado.');E('singer').textContent='—'}E('songTitle').textContent='Esperando próximo turno';placeholder('Toma la siguiente canción de la lista');message('videoStatus','Turno terminado. Elige el siguiente.');pendingFinish=null}}
 buttons()
}
async function act(a,d={}){const token=session?.token;try{const j=await request(a,d);if(token!==session?.token)return null;render(j.state);return j}catch(e){message('hostStatus',e.message,'error');return null}}
async function next(){if(turnBusy||current||!state?.queue.length)return;turnBusy=true;buttons();try{await act('next')}finally{turnBusy=false;buttons()}}
function revealBegin(item){
 E('revealStage').hidden=false;E('revealStage').dataset.phase='rolling';E('revealName').textContent=item.name;E('revealLabel').textContent='CALCULANDO PUNTAJE';E('revealNumber').textContent='—';E('revealMessage').textContent='';E('revealProgress').style.setProperty('--reveal-progress','0%');setState('revealing','Preparando el resultado…');buttons()
}
function revealFinal(item,value){
 E('revealStage').dataset.phase='final';E('revealLabel').textContent='PUNTAJE FINAL';E('revealNumber').textContent=value;E('revealMessage').textContent=value>=95?'★ ¡ESTRELLA DE LA NOCHE! ★':value>=85?'★ ¡FELICIDADES! ★':value>=70?'¡MUY BIEN!':'¡GRACIAS POR CANTAR!';score(value)
}
async function finish(skip){
 if(turnBusy||!current||skip&&pendingFinish)return;turnBusy=true;buttons();const item=current,token=session?.token;let result=pendingFinish;
 try{
  if(!result||result.uid!==item.uid){
   try{player?.pauseVideo()}catch{}playing=false;
   const mode=stats?.mode||'recreativo',value=!skip&&stats&&HavycoVocal.eligible(stats)?HavycoVocal.result(stats).score:null;
   result={uid:item.uid,score:value,mode};pendingFinish=result;closeMic(false);stats=null;score(null);HavycoSound.stop();
   if(value!==null){
    revealBegin(item);
    const actual=await HavycoReveal.start(value,{sound:HavycoSound.isEnabled(),onFrame:(n,progress)=>{
     if(session?.token!==token||current?.uid!==item.uid)return;
     // ONLY the DOM spins: displayScore remains null and the server/CSV never receive these values.
     E('revealNumber').textContent=n;E('score').textContent=n;E('revealProgress').style.setProperty('--reveal-progress',Math.round(progress*100)+'%')
    }});
    if(actual===null||token!==session?.token||current?.uid!==item.uid)return;
    revealFinal(item,value);
    const row={...contest.make({id:item.id,name:item.name,title:item.title,score:value,source:'Mac',mode}),uid:item.uid};
    contest.add(row);HavycoContestRender(E('contestBoard'),contest.board());HavycoCelebrate(E('celebration'),row,contest.board(),false);setState('saved','Resultado de '+item.name+' guardado en este Mac.');previous=item;
    if(HavycoSound.isEnabled())Promise.resolve(HavycoSound.announceResult(row)).catch(()=>{});
   }else{E('revealStage').hidden=true;setState('off',skip?'Turno saltado sin puntaje.':'Voz insuficiente: se necesitan 5 s de música y 2 s de voz tonal clara.');previous=null}
  }
  if(token!==session?.token||current?.uid!==item.uid)return;
  const j=await request('finish',result);if(token!==session?.token)return;render(j.state);message('hostStatus',result.score===null?'Turno finalizado sin puntuación.':'Puntuación publicada en la sala.','good');pendingFinish=null
 }catch(e){message('hostStatus','No se pudo publicar el resultado. Pulsa Finalizar y guardar otra vez. '+e.message,'error')}
 finally{if(token===session?.token){turnBusy=false;buttons()}}
}
function play(){if(!ready||!current||turnBusy||pendingFinish)return;HavycoContestUnlock();HavycoReveal.unlock();try{player.playVideo()}catch{}}
function pause(){if(turnBusy||pendingFinish)return;try{player?.pauseVideo()}catch{}}
function remoteAction(a){switch(a){case 'next':void next();break;case 'play':play();break;case 'pause':pause();break;case 'mic':void startMic(false);break;case 'finish':void finish(false);break;case 'skip':void finish(true);break}}
async function poll(g){
 if(g!==gen||!session||pollingGen===g)return;pollingGen=g;
 try{const j=await request('stage',{ack:lastAck,stage:{ready,playing,score:displayScore,mic:micState,level,hint:micHint}});if(g!==gen)return;render(j.state);for(const command of j.commands||[]){if(command.seq<=lastAck)continue;lastAck=command.seq;P.save(key,{...session,ack:lastAck});remoteAction(command.action)}
 }catch(e){if(g!==gen)return;if(e.status===401){disconnectUI(e.message);return}E('connection').textContent='Reconectando';E('connection').classList.remove('online');message('hostStatus',e.message+' El vídeo sigue funcionando; reintentando conexión.','error')}finally{if(pollingGen===g)pollingGen=-1;if(g===gen&&session)timer=setTimeout(()=>poll(g),1050)}
}
function URLs(){const u=new URL('/',session.base);u.searchParams.set('v','111');u.searchParams.set('room',session.code);const admin=new URL('/',session.base);admin.searchParams.set('v','111');admin.hash=new URLSearchParams({admin:session.token});return {guest:u.href,admin:admin.href}}
function prepareQR(){const links=URLs();try{HavycoQR(E('qr'),links.guest)}catch(e){message('hostStatus','No se pudo generar QR. Copia el enlace de invitados.','error')}const local=!session.base.startsWith('https:');E('qrNote').textContent=local?'Modo solo Mac: localhost no es accesible desde los teléfonos. Usa Railway para la fiesta.':'El mismo QR sirve para todos. No caduca mientras la sala esté activa.';E('copyAdmin').disabled=local;E('copyGuest').disabled=local}
function connect(s,j,newRoom){clearTimeout(timer);HavycoReveal.cancel();E('revealStage').hidden=true;turnBusy=false;session=s;lastAck=s.ack||0;P.save(key,s);try{localStorage.setItem('havyco_party_relay_v110',s.base)}catch{}state=null;rendered=-1;current=null;previous=null;pendingFinish=null;score(null);E('singer').textContent='—';E('songTitle').textContent='Esperando canciones';E('celebration').hidden=true;placeholder('Escanea el QR o añade una canción para empezar.');setState('off','Inicia después de los anuncios.');if(newRoom){contest.newRound();HavycoContestRender(E('contestBoard'),contest.board())}prepareQR();E('performer').value=s.name||'Anfitrión';render(j);poll(++gen)}
function disconnectUI(hint){HavycoReveal.cancel();HavycoSound.stop();E('revealStage').hidden=true;turnBusy=false;pendingFinish=null;if(E('qrDialog').open)E('qrDialog').close();gen++;clearTimeout(timer);P.forget(key);session=null;state=null;current=null;previous=null;closeMic();destroyPlayer();E('setup').hidden=false;E('stage').hidden=true;E('connection').textContent='Sin sala';E('connection').classList.remove('online');message('setupStatus',hint);E('createBtn').disabled=false}
E('createForm').onsubmit=async ev=>{ev.preventDefault();E('createBtn').disabled=true;message('setupStatus','Creando sala…');try{const base=P.relay(E('relay').value),name=E('hostName').value.trim()||'Anfitrión';const j=await P.api(base,'create',{name});connect({base,token:j.token,code:j.state.code,name:j.state.name,ack:0},j.state,true)}catch(e){message('setupStatus',e.message,'error');E('createBtn').disabled=false}};
E('copyGuest').onclick=async()=>{if(!session)return;const u=URLs().guest;if(await P.copy(u))message('qrNote','Enlace de invitados copiado.','good');else prompt('Copia el enlace de invitados:',u)};
E('copyAdmin').onclick=async()=>{if(!session||!confirm('Este enlace privado permite controlar la lista y la reproducción. Compártelo únicamente contigo mismo. ¿Copiar?'))return;const u=URLs().admin;if(await P.copy(u))message('qrNote','Enlace PRIVADO copiado. Envíalo solo a tu teléfono.','good');else prompt('Copia solo para ti:',u)};
E('showKey').onclick=()=>{E('keyDetails').open=true;E('keyDetails').scrollIntoView({block:'center'});E('apiKey').focus()};E('showQR').onclick=E('qrZoom').onclick=()=>{if(!session)return;try{HavycoQR(E('qrLarge'),URLs().guest);E('qrLargeCode').textContent=session.code;E('qrDialog').showModal()}catch{E('qrPanel').scrollIntoView({block:'nearest'})}};E('closeQR').onclick=()=>E('qrDialog').close();
E('full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else E('stage').requestFullscreen?.().catch(()=>message('hostStatus','Usa pantalla completa de Chrome.'))};
E('nextBtn').onclick=next;E('playBtn').onclick=play;E('pauseBtn').onclick=pause;E('micStart').onclick=()=>startMic(true);E('finishBtn').onclick=()=>{HavycoReveal.unlock();return finish(false)};E('skipBtn').onclick=()=>{if(confirm('¿Saltar este turno sin guardar puntuación?'))void finish(true)};E('micCancel').onclick=()=>closeMic();
E('keyForm').onsubmit=async ev=>{ev.preventDefault();const keyValue=E('apiKey').value.trim();if(!keyValue){message('keyStatus','Pega la clave de Google Cloud.','error');return}const j=await act('configure',{key:keyValue});if(j){E('apiKey').value='';message('keyStatus','Clave activada para la sala. Comprueba la búsqueda.','good')}};
E('savedKey').onclick=async()=>{let old='';try{old=localStorage.getItem('havyco_youtube_api_key_v7')||''}catch{}if(!old){message('keyStatus','No hay una clave anterior en este navegador. Pega la de Google Cloud.','error');return}if(!confirm('¿Usar la clave guardada en este navegador para habilitar la búsqueda de todos los invitados en el servicio de la sala?'))return;const j=await act('configure',{key:old});if(j)message('keyStatus','Clave anterior activada. Prueba Buscar; si está restringida al navegador, necesitas una clave autorizada para el servidor.','good')};
E('clearKey').onclick=()=>act('configure',{key:''});
E('applause').onclick=()=>{if(playing||macActive||macPending||turnBusy){message('hostStatus','Pausa la música y finaliza la puntuación antes de aplaudir.','error');return}HavycoContestUnlock();HavycoApplause()};
E('export').onclick=()=>contest.export();
E('newRound').onclick=async()=>{if(current||!confirm('¿Iniciar otro concurso? El historial anterior queda archivado en el Mac.'))return;const j=await act('round');if(j){contest.newRound();HavycoContestRender(E('contestBoard'),contest.board());E('celebration').hidden=true;E('revealStage').hidden=true;HavycoSound.stop();score(null);setState('off','Nuevo concurso.')}};
E('closeRoom').onclick=async()=>{if(!session||!confirm('¿Cerrar la sala para todos? La actuación no guardada y la lista de espera se perderán; el historial CSV de este navegador se conservará.'))return;try{await request('close');disconnectUI('Sala cerrada. Puedes crear otra.')}catch(e){if(e.status===401)disconnectUI('Sala cerrada.');else message('hostStatus',e.message,'error')}};
const saved=P.load(key);if(saved?.base&&saved?.token){E('createBtn').disabled=true;message('setupStatus','Recuperando sala anterior…');session=saved;request('state').then(j=>{if(j.state.role!=='host')throw Error('Sesión inválida.');connect(saved,j.state,false)}).catch(e=>{if(e.status===401)disconnectUI(e.message);else{session=null;E('createBtn').disabled=false;message('setupStatus','No se pudo recuperar la sala. Comprueba la conexión o recarga.','error')}})}
window.addEventListener('pagehide',()=>{HavycoReveal.close();HavycoSound.stop();closeMic(false)});
})();
