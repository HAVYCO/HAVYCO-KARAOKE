(function(){
'use strict';const E=id=>document.getElementById(id),S=t=>E('setupStatus').textContent=t,T=t=>E('stageStatus').textContent=t;
const contest=new HavycoContest('havyco_mac_scores_v82');let celebrationSound=HavycoSound.isEnabled(),pendingCelebration=null;
let player=null,video='',revision=0,apiPromise=null,videoReady=false,explicitDisconnect=false,macActive=false,macPending=false,macGen=0,macCtx=null,macStream=null,macSrc=null,macAnalyser=null,macBuf=null,macTimer=0,macStats=null;
let appleRequested=null;const scoreClock=new HavycoScoreClock();let micState='off',micLevel=0;
let source='youtube',appleAvailable=false,appleTrack='',appleName='',applePlaying=false,appleTime=0,appleAt=0,appleNotice='Selecciona una canción en Música del Mac.',appleBusy=false,appleChain=Promise.resolve();
const appleNow=()=>appleTime+(applePlaying?Math.min(5,Math.max(0,(performance.now()-appleAt)/1000)):0);
async function native(action,extra={}){const r=await fetch('/api/apple-music',{method:'POST',headers:{'Content-Type':'application/json','X-Havyco-Local':'1'},body:JSON.stringify({action,...extra}),cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error||'Música no disponible en el Mac');return j}
function appleState(){if(!link.connected)return;link.send({t:'musicState',source,available:appleAvailable,status:source==='apple'?appleNotice:'Control de YouTube disponible.',title:appleTrack,name:appleName,playing:applePlaying,ready:source==='apple'&&videoReady,mic:macActive||macPending,micState,micLevel,micHint:E('micHint').textContent.slice(0,300),seconds:macStats?Math.round(macStats.seconds):0,score:source==='apple'?E('score').textContent:'—',capture:source==='apple'&&capture.sharing,requested:appleRequested?[appleRequested.title,appleRequested.artist].join(' — '):''})}
function appleMsg(t){appleNotice=String(t).slice(0,300);T(appleNotice);appleState()}
function appleAdapter(){return {getPlayerState:()=>applePlaying?1:2,getCurrentTime:appleNow,destroy:()=>{},pauseVideo:()=>native('pause').catch(e=>appleMsg(e.message))}}
function appleBanner(){E('screen').replaceChildren();const box=document.createElement('div');box.className='empty';box.style.padding='22px';box.style.fontSize='clamp(18px,3vw,38px)';box.textContent='♫ Apple Music';const p=document.createElement('p');p.style.fontSize='16px';p.textContent='Activa Letras en Música y pulsa Compartir ventana Música arriba. HAVYCO mostrará esa ventana aquí junto a la puntuación.';box.append(p);E('screen').append(box)}
const capture=new HavycoAppleCapture({host:E('screen'),bar:E('appleCaptureBar'),start:E('captureMusic'),stop:E('stopCaptureMusic'),view:E('captureView'),fraction:E('captureFraction'),zoom:E('captureZoom'),focus:E('captureFocus'),status:E('captureStatus'),onState:on=>{if(!on&&source==='apple'&&capture.active)appleBanner();appleState()}});
function normTrack(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()}
function matchesRequest(j){return appleRequested&&normTrack(j.title)===normTrack(appleRequested.title)&&normTrack(j.artist)===normTrack(appleRequested.artist)}
async function appleRead(manual=false){
 const j=await native('status');const track=[j.title,j.artist].filter(Boolean).join(' — ');const next=String(track).slice(0,240);
 if(next!==appleTrack){
  const previousTrack=appleTrack,finished=macActive; if(finished)endMacMic(true);else if(macPending)endMacMic(false);
  const saved=finished&&micState==='saved';
  appleTrack=next;video=next?'AM_'+Math.random().toString(36).slice(2,10).padEnd(8,'0'):'';E('song').textContent=next?'[Apple Music] '+next:'Selecciona una canción en Música';
  if(saved)micUI('saved','Resultado anterior','Guardado: '+previousTrack+'. Inicia otra actuación para puntuar.');
  else if(!finished){E('score').textContent='—';E('stars').textContent='☆ ☆ ☆ ☆ ☆';E('macVocalMetrics').textContent='';micUI('off','Micrófono apagado','Inicia la puntuación para la nueva canción.');}
 }
 const before=appleNow(),wasPlaying=applePlaying;applePlaying=j.state==='playing';appleTime=Number.isFinite(j.position)?j.position:(next?before:0);appleAt=performance.now();if(appleRequested&&matchesRequest(j)){appleRequested=null;appleNotice='Canción seleccionada y detectada: '+next}
 else if(appleRequested&&manual&&next){appleRequested=null;appleNotice='Usando la canción que está sonando en Música: '+next}
 E('song').textContent=appleRequested?'Pendiente: '+appleRequested.title+' — '+appleRequested.artist:next?'[Apple Music] '+next:'Selecciona una canción en Música';videoReady=!!next&&!appleRequested;micButtons(); if(wasPlaying&&!applePlaying&&pendingCelebration){const r=pendingCelebration;pendingCelebration=null;HavycoCelebrate(E('contestCelebration'),r,contest.board(),celebrationSound)}if(manual)appleMsg(next?'Canción detectada: '+next:'Selecciona y reproduce una canción en Música.');else appleState();
}
async function appleCommand(m){
 try{
  if(!appleAvailable){await native('available');appleAvailable=true}
  if(source!=='apple'){
   if(macActive||macPending){appleNotice='Finaliza la actuación antes de cambiar de fuente.';link.send({t:'musicState',source:'apple',available:true,status:appleNotice,title:'',name:'',playing:false,ready:false,mic:true,score:'—'});return}
   clearPlayer();source='apple';E('sourceBadge').textContent='♫ Apple Music';appleName='';E('localSinger').value='';E('name').textContent='—';appleTrack='';applePlaying=false;appleTime=0;appleAt=performance.now();player=appleAdapter();appleRequested=null;capture.setActive(true);appleBanner();E('song').textContent='Selecciona una canción en Música';appleMsg('Modo Apple Music activo. Abre Música y activa Letras.');
  }
  if(m.name&&!macActive&&!macPending)setSinger(m.name);
  switch(m.action){
   case 'open':await native('open');appleMsg('Música abierta. Selecciona la canción y activa Letras.');break;
   case 'read':await appleRead(true);break;
   case 'play':if(appleRequested){await appleRead(false);if(appleRequested){appleMsg('El resultado está abierto. Reproduce esa canción en Música primero, o pulsa Leer canción actual para usar la pista que ya suena.');break}}await native('play');await appleRead(true);break;
   case 'track':{
    if(macActive||macPending){appleMsg('Finaliza la actuación antes de cambiar de canción.');break}
    const track=m.track;if(!track||typeof track.title!=='string'||typeof track.artist!=='string'){appleMsg('Canción no válida.');break}
    appleRequested=track;videoReady=false;E('macMic').disabled=true;
    appleMsg('Enviando al Mac: '+track.title+' — '+track.artist);
    try{const result=await native('track',{track});await appleRead(false);
     if(appleRequested)appleMsg(result.mode==='library'?'Música está iniciando la pista de tu biblioteca.':'Resultado abierto en el Mac. Si no comienza, pulsa Reproducir en Música. Activa Letras.');
     else appleMsg('Canción seleccionada: '+appleTrack);
    }catch(e){appleRequested=null;await appleRead(false).catch(()=>{});throw e}break
   }
   case 'pause':await native('pause');await appleRead(false);appleMsg('Música en pausa.');break;
   case 'start':if(!videoReady)await appleRead(false);if(!videoReady){appleMsg('Lee la canción actual antes de puntuar.');break}if(!macActive&&!macPending)void startMacMic(false);break;
   case 'finish':endMacMic(true);break;
   case 'cancel':endMacMic(false);appleMsg('Actuación cancelada.');break;
  }
  appleState();
 }catch(e){if(source==='apple')appleMsg(e.message);else link.send({t:'musicState',source:'apple',available:false,status:e.message,title:'',name:'',playing:false,ready:false,mic:false,score:'—'})}
}
const vocalUI=new HavycoVocal.MicPanel(E('macVocalSettings'),'mac',()=>macActive||macPending);
function showStage(on){E('setupDisconnect').hidden=!link.session;E('setupArea').classList.toggle('hidden',on);E('stage').classList.toggle('visible',on);E('connection').textContent=on?'Teléfono conectado':'Sin conexión'}
function clearPlayer(){capture.setActive(false);appleRequested=null;HavycoSound.stop();E('macVocalMetrics').textContent='';pendingCelebration=null;E('contestCelebration').hidden=true;endMacMic(false);micUI('off','Micrófono apagado','Inicia la puntuación al elegir una canción.');videoReady=false;E('macMic').disabled=true;revision++;if(player){try{player.destroy()}catch{}player=null}video='';E('screen').replaceChildren();const mount=document.createElement('div');mount.id='mount';mount.className='empty';mount.textContent='♫ Selecciona una canción en el teléfono';E('screen').append(mount)}
function api(){if(window.YT&&typeof YT.Player==='function')return Promise.resolve();if(apiPromise)return apiPromise;apiPromise=new Promise((resolve,reject)=>{const el=document.createElement('script');el.src='https://www.youtube.com/iframe_api';const timeout=setTimeout(()=>{el.remove();reject(Error('YouTube no respondió.'))},15000);window.onYouTubeIframeAPIReady=()=>{clearTimeout(timeout);resolve()};el.onerror=()=>{clearTimeout(timeout);el.remove();reject(Error('No se pudo conectar con YouTube.'))};document.head.append(el)}).catch(e=>{apiPromise=null;throw e});return apiPromise}
const link=new HavycoProjection(state=>{if(state==='connected'){showStage(true);S('Conectado.');T('Selecciona una canción desde el teléfono.');link.send({t:'hello'});snapshot();broadcastBoard()}else if(state==='reconnected'){E('connection').textContent='Teléfono conectado';snapshot();broadcastBoard();if(!macActive)T('Teléfono reconectado.');}else if(state==='interrupted'){E('connection').textContent='Teléfono en pausa';S('Teléfono temporalmente ausente.');if(!macActive)T('El vídeo continúa; vuelve al teléfono para recuperar el control.');}else{if(!explicitDisconnect&&video){E('connection').textContent='Sin conexión';if(!macActive)T('La sesión terminó, el vídeo continúa. Desconecta para volver a vincular.');return}clearPlayer();source='youtube';E('sourceBadge').textContent='▶ YouTube';showStage(false);S('Conexión finalizada. Genera un código nuevo.');try{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})}catch{}}},message);
function report(){if(source==='apple')return;if(!link.connected||!player||!video)return;try{const state=player.getPlayerState(),time=player.getCurrentTime();if(Number.isFinite(state)&&Number.isFinite(time))link.send({t:'clock',id:video,state,time})}catch{}}
async function load(m){if(!/^[\w-]{11}$/.test(m.id||''))return;if(source==='apple'){if(macActive||macPending){link.send({t:'error',id:m.id,code:'apple-mic'});appleMsg('Finaliza el micrófono antes de cambiar a YouTube.');return}try{await native('pause')}catch(e){link.send({t:'error',id:m.id,code:'apple-pause'});appleMsg(e.message);return}applePlaying=false;source='youtube';E('sourceBadge').textContent='▶ YouTube';}clearPlayer();const current=revision;video=m.id;E('song').textContent=String(m.title||'Karaoke de YouTube').slice(0,240);setSinger(m.name||'Cantante');E('score').textContent='—';E('stars').textContent='☆ ☆ ☆ ☆ ☆';T('Cargando YouTube…');
 try{await api();if(current!==revision)return;const mount=document.createElement('div');mount.id='mount';E('screen').replaceChildren(mount);player=new YT.Player('mount',{width:'100%',height:'100%',videoId:video,playerVars:{playsinline:1,controls:1,origin:location.origin,autoplay:0},events:{onReady:()=>{if(current!==revision)return;videoReady=true;E('macMic').disabled=false;link.send({t:'ready',id:video});snapshot();T('Pulsa reproducir en el Mac o en el teléfono. Si aparecen anuncios, espera a que terminen.')},onStateChange:e=>{if(current!==revision)return;if(e.data===1)HavycoSound.stop();report();if(e.data===0){endMacMic(true);T('Canción finalizada');}if((e.data===0||e.data===2)&&pendingCelebration){const r=pendingCelebration;pendingCelebration=null;HavycoCelebrate(E('contestCelebration'),r,contest.board(),celebrationSound)}},onError:e=>{if(current!==revision)return;T('No se pudo reproducir el vídeo. Elige otro.');link.send({t:'error',id:video,code:e.data})}}});}catch(e){if(current!==revision)return;T(e.message);link.send({t:'error',id:video,code:'red'})}}
function message(m){if(m.t==='music'){appleChain=appleChain.then(()=>appleCommand(m)).catch(e=>T(e.message));return}if(m.t==='sync'){snapshot();broadcastBoard();return}if(m.t==='result'){if(m.row&&m.row.id===m.id)recordResult(m.row);return}if(m.t==='load'){appleChain=appleChain.then(()=>load(m)).catch(e=>T(e.message));return}if(source==='apple')return;if(m.t==='stop'){try{player?.pauseVideo()}catch{}return}if(m.id!==video)return;if(m.t==='play'){try{player?.playVideo()}catch{}}else if(m.t==='pause'){try{player?.pauseVideo()}catch{}}else if(m.t==='score'&&!macActive&&!macPending){setSinger(m.name||'Cantante');E('score').textContent=Number.isFinite(m.score)?Math.max(0,Math.min(100,Math.round(m.score))):'—';const n=Number.isFinite(m.score)?Math.floor(Math.max(0,Math.min(100,m.score))/20):0;E('stars').textContent=Array.from({length:5},(_,i)=>i<n?'★':'☆').join(' ');T(String(m.label||'Puntuación orientativa').slice(0,180))}}
function broadcastBoard(){const board=contest.board();HavycoContestRender(E('contestBoard'),board);HavycoContestRender(E('setupContestBoard'),board);link.send({t:'board',board:contest.board(20)})}
function recordResult(row){if(!contest.add(row))return;broadcastBoard();if(row.id!==video){link.send({t:'result',id:row.id,row});return}let playing=false;try{playing=player?.getPlayerState()===1}catch{}HavycoCelebrate(E('contestCelebration'),row,contest.board(),celebrationSound&&!playing);pendingCelebration=playing&&celebrationSound?row:null;link.send({t:'result',id:row.id,row})}
const soundBlocked=()=>macActive||macPending||player?.getPlayerState?.()===1;
HavycoSound.mount(E('setupSoundSettings'),soundBlocked);HavycoSound.mount(E('stageSoundSettings'),soundBlocked);
E('contestSound').textContent=celebrationSound?'🔊 Sonido: sí':'🔇 Sonido: no';
window.addEventListener('havycosoundchange',()=>{celebrationSound=HavycoSound.isEnabled();E('contestSound').textContent=celebrationSound?'🔊 Sonido: sí':'🔇 Sonido: no';});
E('contestApplause').onclick=()=>{if(soundBlocked()){T('Pausa el vídeo y finaliza la puntuación antes de aplaudir.');return}HavycoContestUnlock();HavycoApplause()};
E('contestSound').onclick=()=>{celebrationSound=!celebrationSound;HavycoContestSound(celebrationSound);E('contestSound').textContent=celebrationSound?'🔊 Sonido: sí':'🔇 Sonido: no'};
E('contestExport').onclick=E('setupContestExport').onclick=()=>contest.export();
E('contestNew').onclick=()=>{if(macActive||macPending){T('Finaliza la actuación antes de comenzar un concurso nuevo.');return}if(confirm('¿Iniciar otro concurso? El historial anterior se conserva para exportar.')){contest.newRound();pendingCelebration=null;E('contestCelebration').hidden=true;broadcastBoard()}};
HavycoContestRender(E('contestBoard'),contest.board());HavycoContestRender(E('setupContestBoard'),contest.board());
function snapshot(){appleState();if(source==='apple')return;let state=-1,time=0;try{state=player?.getPlayerState()??-1;time=player?.getCurrentTime()??0}catch{}link.send({t:'snapshot',id:video,title:E('song').textContent,name:E('name').textContent,ready:videoReady,state,time,macMic:macActive||macPending,score:E('score').textContent})}
function setSinger(value){
 const name=String(value||'').trim().slice(0,100)||'Cantante';
 E('name').textContent=name;E('localSinger').value=name;if(source==='apple')appleName=name;
}
E('localSinger').addEventListener('input',()=>{if(macActive||macPending)return;const name=E('localSinger').value.trim().slice(0,100);E('name').textContent=name||'Cantante';if(source==='apple')appleName=name;snapshot()});
function micUI(state,label,hint,level=0){
 micState=state;micLevel=Math.max(0,Math.min(100,Math.round(level)));
 E('micIndicator').dataset.state=state;E('micIndicator').textContent=label;E('micHint').textContent=hint;E('micLevel').value=micLevel;
}
function micButtons(){E('macMic').disabled=!videoReady||macActive||macPending;E('macMicEnd').disabled=!macActive;E('micCancel').disabled=!macPending&&!macActive;E('localSinger').disabled=macPending||macActive}
function endMacMic(save){
 if(!macActive&&!macPending)return;macGen++;macActive=false;macPending=false;clearInterval(macTimer);scoreClock.reset();
 try{macSrc?.disconnect()}catch{}macStream?.getTracks().forEach(t=>t.stop());macCtx?.close().catch(()=>{});macCtx=macStream=macSrc=macAnalyser=null;micButtons();vocalUI.setLocked(false);vocalUI.level(0);
 if(save&&macStats&&HavycoVocal.eligible(macStats)){
  const score=macScore();try{const k='havyco_mac_scores_v82',r=JSON.parse(localStorage.getItem(k)||'[]');r.push({id:video,name:E('name').textContent,score,date:Date.now()});localStorage.setItem(k,JSON.stringify(r.slice(-300)))}catch{}
  T('Resultado del micrófono del Mac: '+score+' puntos (orientativo).');if(source==='apple')appleNotice='Resultado guardado: '+score+' puntos (orientativo).';micUI('saved','Resultado guardado','Actuación registrada. Puedes iniciar otra.');recordResult(contest.make({id:video,name:E('name').textContent,title:E('song').textContent,score,source:'Mac',mode:macStats.mode}));
 }else if(save){E('score').textContent='—';E('stars').textContent='☆ ☆ ☆ ☆ ☆';T('Voz insuficiente para guardar el resultado.');if(source==='apple')appleNotice='Voz insuficiente para guardar el resultado.';micUI('off','Sin resultado','Canta al menos 5 s con música y 2 s de voz tonal clara. Comprueba el nivel del micrófono.')}
 else{E('score').textContent='—';E('stars').textContent='☆ ☆ ☆ ☆ ☆';E('macVocalMetrics').textContent='';micUI('off','Micrófono apagado','Inicia la puntuación al elegir una canción.');}
 macStats=null;link.send({t:'micmode',enabled:false,id:video});snapshot();
}
function macScore(){const r=HavycoVocal.result(macStats),score=r.score;E('score').textContent=macStats.tonal>=5?score:'—';E('stars').textContent=Array.from({length:5},(_,i)=>macStats.tonal>=5&&score>=20*(i+1)?'★':'☆').join(' ');E('macVocalMetrics').textContent='Modo '+macStats.mode+' · Estabilidad '+Math.round(r.stability*100)+'% · Continuidad '+Math.round(r.continuity*100)+'% · Señal tonal '+Math.round(r.regularity*100)+'%';return score}
function sampleMac(){
 if(!macActive||!macAnalyser||!player)return;
 if(macCtx.state!=='running'){scoreClock.reset();macStats.lastTime=null;micUI('error','Audio suspendido','Cancela e inicia la puntuación directamente en el Mac.');return}
 let playing=false,dt=0,stale=false;
 try{
  if(source==='apple'){
   stale=performance.now()-appleAt>6500;playing=applePlaying&&!stale;
   dt=scoreClock.tick(performance.now(),playing,!stale);
  }else{
   playing=player.getPlayerState()===1;const time=player.getCurrentTime(),prev=macStats.lastTime;
   macStats.lastTime=playing?time:null;if(playing&&prev!==null&&time>prev&&time-prev<=.6)dt=time-prev;
  }
 }catch{playing=false}
 macAnalyser.getFloatTimeDomainData(macBuf);const level=HavycoVocal.rms(macBuf),pct=Math.min(100,level*450);
 vocalUI.level(level);
 if(!dt){macStats.lastPitch=null;macStats.run=0;micUI('waiting',stale?'Esperando estado de Música':playing?'Micrófono activo':'Música en pausa',stale?'No se recibe el estado actualizado de Apple Music.':playing?'Preparando puntuación…':'El nivel responde, pero solo puntúa durante la reproducción.',pct);return}
 const r=HavycoVocal.take(macStats,macBuf,macCtx.sampleRate,dt,vocalUI.gate());macScore();
 const heard=r.m!==null;micUI(heard?'voice':'listening',heard?'● Voz detectada':'● Escuchando',heard?'Puntuando · '+Math.floor(macStats.seconds)+' s':level<vocalUI.gate()?'Canta cerca del micrófono o ajusta su sensibilidad.':'Hay sonido, pero todavía no se detecta una nota clara.',pct)
}
function deadline(p,ms,message){let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms)})]).finally(()=>clearTimeout(timer))}
async function startMacMic(local){
 if(!videoReady||macActive||macPending||vocalUI.calibrating)return;
 if(local)HavycoContestUnlock();
 HavycoSound.stop();setSinger(E('localSinger').value||E('name').textContent.replace(/^—$/,'')||'Cantante');
 const g=++macGen;macPending=true;macStats=null;scoreClock.reset();vocalUI.setLocked(true);micButtons();E('score').textContent='—';E('stars').textContent='☆ ☆ ☆ ☆ ☆';E('macVocalMetrics').textContent='';link.send({t:'micmode',enabled:true,id:video});
 micUI('waiting','Solicitando micrófono','Autoriza el acceso en el Mac.');T('Solicitando micrófono del Mac…');if(source==='apple')appleNotice='Solicitando micrófono del Mac…';snapshot();
 try{
  const C=window.AudioContext||window.webkitAudioContext;if(!C||!navigator.mediaDevices?.getUserMedia)throw Error('Micrófono no disponible.');
  const ctx=new C();macCtx=ctx;await deadline(ctx.resume(),2200,'Audio bloqueado. Pulsa Iniciar puntuación directamente en el Mac.');if(g!==macGen)return;
  if(ctx.state!=='running')throw Error('Pulsa Iniciar puntuación directamente en el Mac.');
  const requested=navigator.mediaDevices.getUserMedia(vocalUI.constraints());requested.then(stream=>{if(g!==macGen)stream.getTracks().forEach(t=>t.stop())},()=>{});
  const stream=await deadline(requested,25000,'No se autorizó el micrófono a tiempo. Pulsa Iniciar puntuación en el Mac.');
  if(g!==macGen){stream.getTracks().forEach(t=>t.stop());return}
  macStream=stream;macSrc=ctx.createMediaStreamSource(stream);macAnalyser=ctx.createAnalyser();macAnalyser.fftSize=4096;macBuf=new Float32Array(macAnalyser.fftSize);macSrc.connect(macAnalyser);macStats=HavycoVocal.stats(vocalUI.mode);
  macPending=false;macActive=true;micButtons();micUI('listening','● Micrófono activo','Canta cuando la música esté sonando.');T('Micrófono activo · puntuación orientativa');if(source==='apple')appleNotice='Micrófono activo · puntuación orientativa';macTimer=setInterval(sampleMac,125);
  for(const t of stream.getAudioTracks())t.addEventListener('ended',()=>{if(g!==macGen)return;endMacMic(false);micUI('error','Micrófono desconectado','Vuelve a seleccionar el micrófono.');T('Micrófono del Mac desconectado.');if(source==='apple')appleMsg('Micrófono del Mac desconectado.')});
  snapshot()
 }catch(e){
  if(g!==macGen)return;endMacMic(false);const hint=e.name==='NotAllowedError'?'Permite el micrófono en Chrome y macOS; luego pulsa Iniciar puntuación en el Mac.':String(e.message||'Pulsa Iniciar puntuación en el Mac.');micUI('error','Micrófono no activado',hint);T(hint);if(source==='apple')appleMsg(hint);else snapshot()
 }
}
E('macMic').disabled=true;E('macMic').onclick=()=>startMacMic(true);
E('macMicEnd').onclick=()=>endMacMic(true);
E('micCancel').onclick=()=>{endMacMic(false);T('Actuación cancelada.');if(source==='apple')appleMsg('Actuación cancelada.');};
setInterval(report,200);
native('available').then(()=>{appleAvailable=true;appleState()}).catch(()=>{});
setInterval(()=>{if(source!=='apple'||appleBusy)return;appleBusy=true;appleChain=appleChain.then(()=>source==='apple'?appleRead(false):undefined).catch(e=>{applePlaying=false;appleMsg(e.message)}).finally(()=>{appleBusy=false})},3000);
setInterval(()=>{if(source==='apple'&&link.connected)appleState()},700);
E('relay').value=HavycoRelayDefault();
let making=false;E('makeOffer').onclick=async()=>{HavycoContestUnlock();if(making)return;making=true;E('makeOffer').disabled=true;E('offer').value='';E('codeArea').hidden=true;S('Conectando con el servicio…');try{if(!new URL(E('relay').value).protocol.startsWith('https'))throw Error('Introduce el dominio HTTPS de Railway, no 127.0.0.1.');E('offer').value=await link.offer(E('relay').value);HavycoQR(E('pairQR'),HavycoControllerURL(E('relay').value,E('offer').value));E('codeArea').hidden=false;E('setupDisconnect').hidden=false;S('Escanea el QR con el iPhone. Una conexión para YouTube y Apple Music.')}catch(e){S(e.message)}finally{making=false;E('makeOffer').disabled=false}};
E('copyOffer').onclick=async()=>S(await HavycoCopy(E('offer'))?'Código copiado.':'Selecciona y copia el código manualmente.');
E('copyPhone').onclick=async()=>{try{const url=HavycoControllerURL(E('relay').value,E('offer').value);await navigator.clipboard.writeText(url);S('Enlace copiado. Ábrelo en el iPhone.')}catch(e){S('No se pudo copiar. Usa la dirección del servicio y el código.') }};
E('disconnect').onclick=E('setupDisconnect').onclick=async()=>{explicitDisconnect=true;try{await link.close();E('codeArea').hidden=true;E('offer').value='';}catch(e){S(e.message);T(e.message)}finally{explicitDisconnect=false}};E('full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else E('stage').requestFullscreen?.().catch(()=>T('Usa el modo pantalla completa del navegador.'))};
try{const k='havyco_projection_session_v82mac',old=JSON.parse(localStorage.getItem(k)||'null');if(old?.base&&!old.base.startsWith('https://'))localStorage.removeItem(k)}catch{}
if(link.restore('mac')){S('Recuperando vinculación guardada…');E('offer').value=link.room;E('relay').value=link.base;try{HavycoQR(E('pairQR'),HavycoControllerURL(link.base,link.room));E('codeArea').hidden=false}catch{E('codeArea').hidden=true;}E('setupDisconnect').hidden=false;}
window.addEventListener('storage',e=>{if(e.key==='havyco_contest_v9')broadcastBoard()});
window.addEventListener('pagehide',()=>{capture.setActive(false);endMacMic(false);link._save()});
})();
