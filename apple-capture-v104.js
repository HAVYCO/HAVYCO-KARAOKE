/* Local presentation of a user-selected Music window. No recorder, upload, audio, or remote capture. */
(function(){
'use strict';
function layout(vw,vh,w,h,fraction=1,zoom=1,focus=.4){
 if(![vw,vh,w,h].every(v=>Number.isFinite(v)&&v>0))return null;
 const f=Math.min(1,Math.max(.15,Number(fraction)||1)),z=Math.min(2.5,Math.max(1,Number(zoom)||1)),y=Math.min(1,Math.max(0,Number(focus)||0)),crop=vw*f,cropH=vh/z,scale=Math.min(w/crop,h/cropH);
 return {clipW:crop*scale,clipH:cropH*scale,videoW:vw*scale,videoH:vh*scale,left:-(vw-crop)*scale,top:-(vh-cropH)*y*scale};
}
class HavycoAppleCapture{
 constructor({host,bar,start,stop,view,fraction,zoom,focus,status,onState=()=>{}}){
  Object.assign(this,{host,bar,start,stop,view,fraction,zoom,focus,status,onState});this.active=false;this.stream=null;this.pending=false;this.generation=0;this.frame=null;this.video=null;
  start.addEventListener('click',()=>this.begin());stop.addEventListener('click',()=>this.end('Captura terminada. Puedes compartir Música otra vez.'));
  view.addEventListener('change',()=>this.fit());fraction.addEventListener('input',()=>this.fit());zoom?.addEventListener('input',()=>this.fit());focus?.addEventListener('input',()=>this.fit());this.resize=()=>this.fit();window.addEventListener('resize',this.resize);
  this.observer=typeof ResizeObserver==='function'?new ResizeObserver(this.resize):null;this.observer?.observe(host);
  this.sync();
 }
 setActive(on){this.active=!!on;if(!on)this.end();this.sync()}
 sync(){this.bar.hidden=!this.active;this.start.disabled=this.pending||!!this.stream;this.stop.disabled=!this.pending&&!this.stream;this.view.disabled=!this.stream;this.fraction.disabled=!this.stream||this.view.value!=='right';if(this.zoom)this.zoom.disabled=this.fraction.disabled;if(this.focus)this.focus.disabled=this.fraction.disabled}
 note(s){this.status.textContent=s;this.sync()}
 async begin(){
  if(!this.active||this.pending||this.stream)return;
  if(!navigator.mediaDevices?.getDisplayMedia){this.note('Usa Chrome en el Mac con localhost y permite compartir pantalla.');return}
  const g=++this.generation;this.pending=true;this.note('Elige la ventana Música, no Chrome ni la pantalla completa.');
  let fresh;
  try{
   fresh=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'window',frameRate:{ideal:24,max:30}},audio:false,selfBrowserSurface:'exclude',surfaceSwitching:'exclude',monitorTypeSurfaces:'exclude'});
   if(g!==this.generation||!this.active){fresh.getTracks().forEach(t=>t.stop());return}
   const track=fresh.getVideoTracks()[0];if(!track)throw Error('No se seleccionó una ventana.');
   const surface=track.getSettings?.().displaySurface;
   if(surface&&surface!=='window')throw Error('Selecciona solamente la ventana Música, no una pantalla o pestaña.');
   fresh.getAudioTracks().forEach(t=>t.stop());
   this.stream=fresh;
   const frame=document.createElement('div');frame.className='apple-capture-clip';const video=document.createElement('video');video.muted=true;video.autoplay=true;video.playsInline=true;video.srcObject=fresh;
   frame.append(video);this.frame=frame;this.video=video;this.host.replaceChildren(frame);this.host.classList.add('apple-capture-active');
   video.addEventListener('loadedmetadata',()=>this.fit());video.addEventListener('resize',()=>this.fit());
   track.addEventListener('ended',()=>{if(this.stream===fresh)this.end('La ventana dejó de compartirse. Puedes seleccionarla de nuevo.')},{once:true});
   await video.play();
   if(g!==this.generation||this.stream!==fresh)return;
   this.pending=false;this.fit();this.note('Captura local activa. Letras grandes: ajusta ancho, zoom y posición vertical. Si no ves las letras, actívalas en Música.');this.onState(true);
  }catch(e){
   if(fresh&&fresh!==this.stream)fresh.getTracks().forEach(t=>t.stop());
   if(g!==this.generation)return;
   this.end(e.name==='NotAllowedError'?'Captura no autorizada. Permite compartir pantalla en Chrome/macOS e inténtalo otra vez.':String(e.message||'No se pudo capturar Música.'));
  }
 }
 fit(){this.sync();if(!this.frame||!this.video)return;const b=this.host.getBoundingClientRect(),f=this.view.value==='right'?Number(this.fraction.value)/100:1,fit=layout(this.video.videoWidth,this.video.videoHeight,b.width,b.height,f,this.view.value==='right'?Number(this.zoom?.value||1):1,Number(this.focus?.value||40)/100);if(!fit)return;Object.assign(this.frame.style,{width:fit.clipW+'px',height:fit.clipH+'px'});Object.assign(this.video.style,{width:fit.videoW+'px',height:fit.videoH+'px',left:fit.left+'px',top:fit.top+'px'})}
 end(message=''){
  this.generation++;this.pending=false;const stream=this.stream,was=!!stream;this.stream=null;if(this.video){this.video.srcObject=null;this.video.remove();}this.video=null;this.frame?.remove();this.frame=null;stream?.getTracks().forEach(t=>t.stop());this.host.classList.remove('apple-capture-active');if(message)this.note(message);else this.sync();if(was)this.onState(false);
 }
 get sharing(){return !!this.stream}
}
window.HavycoAppleCapture=HavycoAppleCapture;window.HavycoCaptureLayout=layout;
})();
