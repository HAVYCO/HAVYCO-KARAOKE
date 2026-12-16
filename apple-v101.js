(() => {
'use strict';
const E=id=>document.getElementById(id), status=t=>E('status').textContent=t;
const bars=[...E('appleWave').children];
function updateStage(){E('stageSong').textContent=E('title').value.trim()||'Elige una canción';E('stageSinger').textContent=E('name').value.trim()||'Participante'}
function levelVisual(value){bars.forEach((b,i)=>{b.style.height=(7+Math.min(33,Math.max(0,value)*95)*(0.45+0.55*Math.sin((i+1)*1.7+performance.now()/240)**2))+'px'})}
function elapsed(seconds){const n=Math.max(0,Math.floor(seconds));return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}

let stream=null, ctx=null, src=null, an=null, buffer=null, timer=0, pending=false, active=false, generation=0, stat=null, last=0, current=null;
const blocked=()=>active||pending;
const micPanel=new HavycoVocal.MicPanel(E('micPanel'),'apple',blocked);
function contest(){return new HavycoContest('havyco_mac_scores_v82')}
function render(){HavycoContestRender(E('board'),contest().board())}
function controls(){const b=blocked();for(const id of ['name','title','start','newRound','applause','nativeRead'])E(id).disabled=b;E('cancel').disabled=!b;E('end').disabled=!active;E('stageStart').disabled=b;E('stageEnd').disabled=!active;E('stageCancel').disabled=!b;E('stageMic').textContent=active?'Activo':pending?'Conectando':'Listo';micPanel.setLocked(b);}
function resetScore(){E('score').textContent='—';E('stars').textContent='☆ ☆ ☆ ☆ ☆';E('metrics').textContent='Puntuación en curso';E('stageScore').textContent='—';E('elapsed').textContent='00:00';for(const id of ['metricStability','metricContinuity','metricSignal'])E(id).textContent='—';E('celebration').hidden=true}
function score(){const r=HavycoVocal.result(stat);E('score').textContent=stat.tonal>=5?r.score:'—';E('stars').textContent=Array.from({length:5},(_,i)=>stat.tonal>=5&&r.score>=20*(i+1)?'★':'☆').join(' ');E('stageScore').textContent=E('score').textContent;E('metricStability').textContent=Math.round(r.stability*100)+'%';E('metricContinuity').textContent=Math.round(r.continuity*100)+'%';E('metricSignal').textContent=Math.round(r.regularity*100)+'%';E('elapsed').textContent=elapsed(stat.seconds);return r.score}
function release(){generation++;active=pending=false;clearInterval(timer);timer=0;try{src?.disconnect()}catch{}stream?.getTracks().forEach(t=>t.stop());ctx?.close().catch(()=>{});ctx=src=an=stream=buffer=null;micPanel.level(0);levelVisual(0);controls()}
function finish(save){if(!blocked())return;const eligible=active&&stat&&HavycoVocal.eligible(stat);release();if(!save){E('metrics').textContent='Actuación cancelada';status('Actuación cancelada; no se guardó un resultado.');return}if(!eligible){E('metrics').textContent='Voz insuficiente para guardar';status('No hay suficiente voz clara para guardar el resultado. Repite la actuación.');return}const c=contest(),result=c.make({name:current.name,title:'[Apple Music] '+current.title,id:current.id,score:score(),mode:stat.mode,source:'Mac'});if(!result||!c.add(result)){status('No se pudo registrar la actuación.');return}render();E('metrics').textContent='¡Actuación finalizada!';HavycoCelebrate(E('celebration'),result,c.board(),HavycoSound.isEnabled());status(c.saving?'Actuación guardada: '+result.score+' puntos.':'Resultado: '+result.score+' puntos. No se pudo guardar permanentemente en este navegador.')}
E('start').onclick=async()=>{
 if(blocked()||micPanel.calibrating)return;const name=E('name').value.trim(),title=E('title').value.trim();if(!name||!title){status('Completa el participante y la canción.');return}
 HavycoContestUnlock();HavycoSound.stop();resetScore();pending=true;controls();const g=++generation;current={name,title,id:'am'+Date.now().toString(36)};status('Solicitando acceso al micrófono…');
 try{const C=window.AudioContext||window.webkitAudioContext;if(!C||!navigator.mediaDevices?.getUserMedia)throw Error('Usa HTTPS o localhost y un navegador compatible.');ctx=new C();await ctx.resume();if(g!==generation)return;const fresh=await navigator.mediaDevices.getUserMedia(micPanel.constraints());if(g!==generation){fresh.getTracks().forEach(t=>t.stop());return}stream=fresh;src=ctx.createMediaStreamSource(stream);an=ctx.createAnalyser();an.fftSize=4096;buffer=new Float32Array(an.fftSize);src.connect(an);stat=HavycoVocal.stats(micPanel.mode);active=true;pending=false;last=performance.now();controls();status('🎙 Puntuando. Mantén la música y HAVYCO abiertos.');
 timer=setInterval(()=>{if(!active||!an)return;const now=performance.now(),dt=(now-last)/1000;last=now;if(dt<=0||dt>.6){stat.lastPitch=null;stat.run=0;return}an.getFloatTimeDomainData(buffer);const r=HavycoVocal.take(stat,buffer,ctx.sampleRate,dt,micPanel.gate());micPanel.level(r.level);levelVisual(r.level);score()},125);
 for(const t of stream.getAudioTracks())t.addEventListener('ended',()=>{if(g===generation){release();status('Micrófono desconectado. Actuación no guardada.')}});
 }catch(e){if(g===generation){release();status('No se pudo activar el micrófono. Revisa permisos y conexión: '+e.message)}}
};
E('end').onclick=()=>finish(true);E('cancel').onclick=()=>finish(false);
E('stageStart').onclick=()=>E('start').click();E('stageEnd').onclick=()=>finish(true);E('stageCancel').onclick=()=>finish(false);
E('name').addEventListener('input',updateStage);E('title').addEventListener('input',updateStage);
E('appleSearch').onclick=()=>{const term=E('title').value.trim();window.open(term?'https://music.apple.com/search?term='+encodeURIComponent(term):'https://music.apple.com/','_blank','noopener,noreferrer')};
const stage=E('appleStage');
function fullState(){E('appleFull').textContent=document.fullscreenElement===stage||stage.classList.contains('tv-fallback')?'✕ Salir de pantalla completa':'⛶ Pantalla completa'}
E('appleFull').onclick=async()=>{if(stage.classList.contains('tv-fallback'))stage.classList.remove('tv-fallback');else if(document.fullscreenElement===stage)await document.exitFullscreen();else{try{if(!stage.requestFullscreen)throw Error();await stage.requestFullscreen()}catch{stage.classList.add('tv-fallback')}}fullState()};document.addEventListener('fullscreenchange',fullState);document.addEventListener('keydown',e=>{if(e.key==='Escape'){stage.classList.remove('tv-fallback');fullState()}});
try{const t=JSON.parse(localStorage.getItem('ks_theme_v2')||'"neon"');E('theme').value=['neon','club','retro'].includes(t)?t:'neon'}catch{E('theme').value='neon'}document.body.dataset.theme=E('theme').value;E('theme').onchange=()=>{document.body.dataset.theme=E('theme').value;try{localStorage.setItem('ks_theme_v2',JSON.stringify(E('theme').value))}catch{}};
E('runtimeNotice').textContent=window.isSecureContext&&navigator.mediaDevices?.getUserMedia?'✓ Navegador compatible con micrófono. Al comenzar, permite el acceso.':'El micrófono necesita una dirección HTTPS o localhost y un navegador compatible.';
let introUrl='',introLoading=false;const intro=E('introDialog'),iv=E('introVideo');E('introOpen').onclick=async()=>{if(introLoading)return;introLoading=true;try{intro.showModal();if(!introUrl){const r=await fetch('./index.html');if(!r.ok)throw Error('Intro no disponible');const doc=new DOMParser().parseFromString(await r.text(),'text/html'),data=doc.getElementById('introData')?.textContent?.trim();if(!data)throw Error('Intro no disponible');const raw=atob(data),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));introUrl=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));iv.src=introUrl}if(intro.open)await iv.play().catch(()=>{})}catch(e){status(e.message);if(intro.open)intro.close()}finally{introLoading=false}};
E('introSkip').onclick=E('introContinue').onclick=()=>intro.close();intro.addEventListener('close',()=>iv.pause());window.addEventListener('pagehide',()=>{iv.pause();if(introUrl)URL.revokeObjectURL(introUrl)});

HavycoSound.mount(E('soundSettings'),blocked);
E('applause').onclick=()=>{if(!blocked()){HavycoContestUnlock();HavycoApplause()}};
E('export').onclick=()=>contest().export();
E('newRound').onclick=()=>{if(!blocked()&&confirm('¿Iniciar un nuevo concurso? El historial se conserva.')){contest().newRound();E('celebration').hidden=true;render()}};
for(const a of document.querySelectorAll('nav a'))a.onclick=e=>{if(blocked()&&!confirm('¿Cancelar esta actuación y cambiar de pantalla?'))e.preventDefault()};
window.addEventListener('storage',e=>{if(e.key==='havyco_contest_v9')render()});window.addEventListener('focus',render);
window.addEventListener('pagehide',()=>{if(blocked())release()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)status('Micrófono activo. Para evitar pausas del navegador, usa Música junto a HAVYCO en ventanas visibles.')});
async function native(action){const r=await fetch('/api/apple-music',{method:'POST',headers:{'Content-Type':'application/json','X-Havyco-Local':'1'},body:JSON.stringify({action}),cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error||'Control nativo no disponible');return j}
if(location.hostname==='127.0.0.1'&&location.protocol==='http:'){
 const connect=E('appleConnectLink');if(connect){connect.href='./pantalla.html';connect.textContent='📱 Conectar con Mac · QR';}

 native('available').then(()=>{E('native').hidden=false;E('nativeStatus').textContent='Control local habilitado. Abre Música y selecciona una canción.'}).catch(()=>{});
 for(const [id,action] of [['nativeOpen','open'],['nativeRead','status'],['nativePlay','play'],['nativePause','pause']]){
  E(id).onclick=async()=>{const b=E(id);b.disabled=true;E('nativeStatus').textContent='Conectando con Música…';try{const j=await native(action);if(action==='status'){if(j.title){E('title').value=[j.title,j.artist].filter(Boolean).join(' — ');updateStage();E('nativeStatus').textContent='Canción detectada ('+j.state+').'}else E('nativeStatus').textContent='Selecciona y reproduce una canción en Música primero.'}else E('nativeStatus').textContent=action==='open'?'Música abierta. Selecciona la canción y activa Letras.':action==='play'?'Orden de reproducción enviada.':'Orden de pausa enviada.'}catch(e){E('nativeStatus').textContent=e.message}finally{b.disabled=id==='nativeRead'&&blocked()}};
 }
}
render();updateStage();controls();
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
})();
