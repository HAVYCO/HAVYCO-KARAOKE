/* Ceremony uses only the server's immutable, completed-round podium. */
(function(root){
'use strict';
const labels={1:'Primer lugar',2:'Segundo lugar',3:'Tercer lugar'},medals={1:'🥇',2:'🥈',3:'🥉'},modes={recreativo:'Modo recreativo',exigente:'Modo exigente'};
function phrase(place,entries){
 const names=entries.slice(0,4).map(x=>x.name).join(', ')+(entries.length>4?' y '+(entries.length-4)+' participantes más':'');
 return (entries.length>1?'Empate en el '+labels[place].toLowerCase()+' para ':'¡'+labels[place]+' para ')+names+', con '+entries[0].score+' puntos. ¡Felicidades!';
}
function sequence(snapshot){return (snapshot?.groups||[]).flatMap(g=>[...g.places].sort((a,b)=>b.place-a.place).map(x=>({mode:g.mode,...x,phrase:phrase(x.place,x.entries)})))}
function createSequence({wait=(ms)=>new Promise(r=>setTimeout(r,ms)),cue=()=>{},announce=()=>{},onGroup=()=>{},onReveal=()=>{},onFinal=()=>{}}={}){
 let generation=0;
 function cancel(){generation++}
 async function run(snapshot,{instant=false}={}){
  const token=++generation,steps=sequence(snapshot);let mode='';
  if(!instant)for(const step of steps){
   if(token!==generation)return false;
   if(step.mode!==mode){mode=step.mode;onGroup(mode);await wait(600);if(token!==generation)return false}
   await cue(step.place);if(token!==generation)return false;onReveal(step);await announce(step.phrase);if(token!==generation)return false;await wait(950)
  }
  if(token!==generation)return false;onFinal(snapshot);return true
 }
 return {run,cancel}
}
if(typeof module!=='undefined'&&module.exports)module.exports={sequence,createSequence,phrase};
if(typeof document==='undefined')return;
const E=id=>document.getElementById(id),el=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x};
function card(place,entries,hidden=false){
 const c=el('div','award-place place-'+place+(hidden?' award-secret':'')+(!entries?.length?' award-empty':''));c.append(el('span','award-medal',medals[place]),el('strong','award-place-label',labels[place]));
 const faces=el('div','award-faces'),name=el('div','award-name'),points=el('div','award-points');
 if(hidden){faces.append(el('span','award-mystery','?'));name.textContent='Por revelar';points.textContent='—'}
 else if(!entries?.length){name.textContent='Sin puesto';points.textContent='—'}
 else{for(const x of entries.slice(0,4))faces.append(root.HavycoAvatar.image(x.avatar,'award-avatar'));name.textContent=entries.map(x=>x.name).join(' · ');points.textContent=entries[0].score+' pts';if(entries.length>1)c.append(el('span','award-tie','Empate · '+entries.length+' participantes'))}
 const plaque=el('div','award-plaque');plaque.append(name,points);c.append(faces,plaque,el('div','award-plinth',String(place)));return c
}
function groupView(g,revealed=null,cinematic=false){
 const w=el('section','award-group'+(cinematic?' award-cinematic':''));w.append(el('h3','award-mode',modes[g.mode]||g.mode));
 const grid=el('div','award-grid');for(const place of [2,1,3]){const entries=g.places.find(x=>x.place===place)?.entries;grid.append(card(place,entries,!!entries&&revealed!==null&&!revealed.has(place)))}
 if(cinematic){const theatre=el('div','award-theatre'),set=el('img','award-set');set.src='./escenario-premiacion-v116.webp';set.alt='';set.setAttribute?.('aria-hidden','true');theatre.append(set,el('div','award-spotlight'),el('div','award-stage-glitter'),grid);w.append(theatre)}else w.append(grid);return w
}
function finalView(host,groups){
 host.replaceChildren();if(groups.length<2){if(groups[0])host.append(groupView(groups[0],null,true));return}
 const nav=el('div','award-mode-switch'),panel=el('div','award-mode-panel'),buttons=[];
 function choose(i){panel.replaceChildren(groupView(groups[i],null,true));buttons.forEach((b,j)=>b.setAttribute?.('aria-pressed',String(i===j)))}
 groups.forEach((g,i)=>{const b=el('button','secondary',modes[g.mode]||g.mode);b.type='button';b.onclick=()=>choose(i);buttons.push(b);nav.append(b)});host.append(nav,panel);choose(0)
}
function renderGuest(host,podium){host.replaceChildren();if(!podium){host.hidden=true;return}host.hidden=false;host.append(el('h2','','🏆 Premiación de la noche'));if(!podium.published){host.append(el('p','caption','El escenario está revelando los resultados. ¡Mira la pantalla!'));return}for(const g of podium.groups||[])host.append(groupView(g));host.append(el('p','caption','Concurso finalizado. Espera un nuevo concurso para añadir canciones.'))}
function controller({publish=()=>{}}={}){
 const dialog=E('awardDialog'),body=E('awardBody'),title=E('awardTitle'),status=E('awardStatus'),closeBtn=E('awardClose'),skipBtn=E('awardSkip'),repeatBtn=E('awardRepeat');let snap=null,revealed=new Set(),audio=null,oscillators=new Set(),running=false,generation=0,activeWait=null,publishing=false;
 function unlock(){if(!root.HavycoSound.isEnabled())return;try{const C=root.AudioContext||root.webkitAudioContext;if(C){audio=audio&&audio.state!=='closed'?audio:new C();if(audio.state==='suspended')audio.resume().catch(()=>{})}}catch{}}
 function note(f,t,d,v=.08,type='triangle'){if(!audio||audio.state!=='running')return;try{const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(audio.destination);oscillators.add(o);o.onended=()=>{oscillators.delete(o);try{o.disconnect();g.disconnect()}catch{}};o.start(t);o.stop(t+d+.015)}catch{}}
 function clearAudio(){for(const o of oscillators){try{o.stop()}catch{}}oscillators.clear();root.HavycoSound.stop()}
 const wait=ms=>new Promise(resolve=>{const id=setTimeout(()=>{activeWait=null;resolve()},ms);activeWait=()=>{clearTimeout(id);activeWait=null;resolve()}});
 async function cue(place){body.dataset.focus=String(place);status.textContent='Y el '+labels[place].toLowerCase()+' es…';if(root.HavycoSound.isEnabled()&&audio?.state==='running'){const t=audio.currentTime+.02;for(let i=0;i<13;i++)note(118+i*6,t+i*.13,.08,.1,'triangle');[523.25,659.25,783.99,1046.5,1318.51].forEach((f,i)=>note(f,t+1.68+i*.075,.32,.085,'sine'))}await wait(1750)}
 const ceremony=createSequence({wait,cue,announce:txt=>root.HavycoSound.announcePlacement(txt),onGroup:mode=>{revealed=new Set();body.dataset.revealed='';body.dataset.focus='';body.replaceChildren(groupView(snap.groups.find(g=>g.mode===mode),revealed,true));title.textContent='¡Llegó la premiación!';status.textContent='Preparando '+modes[mode].toLowerCase()+'…'},onReveal:step=>{revealed.add(step.place);body.replaceChildren(groupView(snap.groups.find(g=>g.mode===step.mode),revealed,true));body.dataset.revealed=String(step.place);status.textContent=step.phrase;title.textContent=step.place===1?(step.entries.length>1?'¡Tenemos ganadores!':'¡Tenemos ganador!'):labels[step.place]+' revelado';},onFinal:()=>{title.textContent='¡Estrellas de la noche!';status.textContent='¡Felicitaciones a todos los participantes!';finalView(body,snap.groups);body.dataset.focus='';body.dataset.revealed='final';dialog.classList.add('award-final');}});
 async function publishResult(){if(!snap||snap.published||publishing)return;publishing=true;const target=snap;try{const done=await publish(target.round);if(done){target.published=true;if(snap===target)status.textContent='¡Felicitaciones a todos los participantes!'}}catch{}finally{publishing=false}if(!target.published&&snap===target)status.textContent='Podio listo. No se pudo publicar en los teléfonos; vuelve a abrir la premiación para reintentar.'}
 async function play(snapshot,instant=false){if(!snapshot?.groups?.length)return;stop();snap=snapshot;const g=++generation;running=true;dialog.classList.remove('award-final');body.dataset.revealed='';body.dataset.focus='';title.textContent='Preparando premiación';status.textContent='';body.replaceChildren();closeBtn.disabled=true;skipBtn.hidden=instant;repeatBtn.hidden=true;if(!dialog.open)dialog.showModal();const ok=await ceremony.run(snapshot,{instant});if(!ok||g!==generation)return;running=false;closeBtn.disabled=false;skipBtn.hidden=true;repeatBtn.hidden=false;void publishResult();if(!instant&&g===generation&&root.HavycoSound.isEnabled()){if(audio?.state==='running'){const t=audio.currentTime;[392,523.25,659.25,783.99,1046.5].forEach((f,i)=>note(f,t+i*.1,.6,.08,'sine'))}void root.HavycoSound.applause()}}
 function stop(){generation++;ceremony.cancel();activeWait?.();clearAudio();running=false}
 function close(){stop();if(dialog.open)dialog.close();snap=null}
 closeBtn.onclick=close;skipBtn.onclick=()=>{if(snap)void play(snap,true)};repeatBtn.onclick=()=>{unlock();if(snap)void play(snap)};dialog.addEventListener('cancel',e=>{e.preventDefault();if(!running)close()});
 return {unlock,play,close,get running(){return running}}
}
root.HavycoPodium={controller,renderGuest,sequence};
})(globalThis);
