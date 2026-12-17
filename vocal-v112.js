/* HAVYCO 11.2 — local microphone analysis, no audio transmission. */
(function(root){
'use strict';
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
function rms(buf){let mean=0,q=0;for(const v of buf)mean+=v;mean/=buf.length;for(const v of buf)q+=(v-mean)**2;return Math.sqrt(q/buf.length)}
function pitch(buf,sr,strict=false){
 // YIN normalized difference, fixed sample window; reject weak periodicity.
 const min=Math.max(2,Math.floor(sr/1000)),max=Math.min(Math.ceil(sr/70),Math.floor(buf.length/2)-1),w=buf.length-max,d=new Float32Array(max+1);let sum=0;d[0]=1;
 for(let lag=1;lag<=max;lag++){let v=0;for(let i=0;i<w;i+=2){const z=buf[i]-buf[i+lag];v+=z*z}sum+=v;d[lag]=sum?v*lag/sum:1}
 const threshold=strict?.17:.27;let lag=-1;for(let j=min;j<max;j++){if(d[j]<threshold){while(j+1<=max&&d[j+1]<d[j])j++;lag=j;break}}
 if(lag<0)return null;let delta=0;if(lag>1&&lag<max){const a=d[lag-1],b=d[lag],c=d[lag+1],den=a-2*b+c;if(Math.abs(den)>1e-8)delta=clamp(.5*(a-c)/den,-.5,.5)}
 const f=sr/(lag+delta);return f>=70&&f<=1000?{m:69+12*Math.log2(f/440),confidence:clamp(1-d[lag])}:null
}
function stats(mode='recreativo'){return {mode,n:0,audible:0,tonal:0,seconds:0,lastTime:null,voicedSeconds:0,claritySum:0,near:0,stable:0,phraseFrames:0,run:0,lastPitch:null}}
function take(s,buf,sr,dt,gate){const level=rms(buf);s.n++;s.seconds+=dt;let p=null;if(level>=gate){s.audible++;p=pitch(buf,sr,s.mode==='exigente')}
 if(p){s.tonal++;s.voicedSeconds+=dt;s.claritySum+=p.confidence;if(s.lastPitch!==null){s.near++;if(Math.abs(p.m-s.lastPitch)<=3)s.stable++}s.run++;if(s.run===3)s.phraseFrames+=3;else if(s.run>3)s.phraseFrames++;s.lastPitch=p.m}
 else{s.lastPitch=null;s.run=0}return {level,m:p?.m??null}}
function result(s){const rate=s.audible?s.tonal/s.audible:0,confidence=s.tonal?s.claritySum/s.tonal:0,stability=s.near?s.stable/s.near:0,continuity=s.tonal?s.phraseFrames/s.tonal:0;
 // Phrase continuity excludes silence. Regularity measures fraction of audible frames with tone.
 const clarity=clamp((confidence-.65)/.35),regularity=clamp(rate),presence=s.n?s.tonal/s.n:0;
 const raw=s.mode==='exigente'?.35*stability+.25*continuity+.25*clarity+.15*regularity:.35*stability+.25*continuity+.25*clamp((confidence-.55)/.4)+.15*clamp(rate/.78);
 // Prevent a few isolated notes from scoring highly; no bonus for silence or volume.
 const evidence=clamp(s.voicedSeconds/3)*clamp(presence/.16);
 const demanding=s.mode==='exigente'?.85+.15*clamp(presence/.65):1;const score=Math.round(100*clamp(raw*evidence*demanding));return {score,stability,continuity,clarity,regularity,presence}}
function eligible(s){return s.seconds>=5&&s.voicedSeconds>=2&&s.tonal>=12}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
class MicPanel{
 constructor(host,prefix,blocked){this.host=host;this.blocked=blocked;this.floor=.004;this.device='';this.calibrating=false;this.mode='recreativo';this.locked=false;this.modeLocked=false;this.deviceRefresh=0;
 host.innerHTML='<details><summary>🎙 Configuración y prueba de micrófono</summary><label>Modo de puntuación<select data-k="mode"><option value="recreativo">Recreativo</option><option value="exigente">Exigente</option></select></label><label>Entrada de audio<select data-k="device"><option value="">Micrófono predeterminado</option></select></label><label>Sensibilidad<select data-k="sense"><option value="1">Normal</option><option value=".65">Alta (voz suave)</option><option value="1.5">Baja (ambiente ruidoso)</option></select></label><button type="button" class="secondary" data-k="test">Calibrar y probar micrófono</button><meter data-k="level" min="0" max="1" value="0"></meter><small data-k="status" role="status">Pausa la música y prueba el micrófono antes de cantar.</small></details>';
 this.get=k=>host.querySelector('[data-k="'+k+'"]');this.get('mode').onchange=()=>this.mode=this.get('mode').value;this.get('device').onchange=()=>{this.device=this.get('device').value;this.floor=.004;this.get('status').textContent='Entrada modificada. Vuelve a calibrar.'};this.get('test').onclick=()=>this.calibrate();void this.devices();try{navigator.mediaDevices?.addEventListener('devicechange',()=>void this.devices())}catch{}
 }
 gate(){return clamp(Math.max(.003,this.floor*1.8)*Number(this.get('sense').value),.0025,.045)}
 constraints(){return {audio:{echoCancellation:true,noiseSuppression:false,autoGainControl:false,...(this.device?{deviceId:{exact:this.device}}:{})},video:false}}
 setLocked(v){this.locked=!!v;for(const k of ['mode','device','sense','test'])this.get(k).disabled=this.locked||this.calibrating||(k==='mode'&&this.modeLocked)}
 setModeLocked(v){this.modeLocked=!!v;this.setLocked(this.locked)}
 chooseDefault(){this.device='';this.floor=.004;this.get('device').value='';this.get('status').textContent='Micrófono predeterminado seleccionado. Comprueba la señal.'}
 showStatus(text){this.get('status').textContent=text}
 level(v){this.get('level').value=clamp(v*8)}
 async devices(){const generation=++this.deviceRefresh;try{const list=await navigator.mediaDevices.enumerateDevices();if(generation!==this.deviceRefresh)return;const sel=this.get('device'),chosen=this.device;const inputs=list.filter(x=>x.kind==='audioinput'&&x.deviceId&&x.deviceId!=='default');sel.replaceChildren(new Option('Micrófono predeterminado',''));for(const [i,d] of inputs.entries())sel.append(new Option(d.label||'Micrófono '+(i+1),d.deviceId));if(chosen&&!inputs.some(d=>d.deviceId===chosen))sel.append(new Option('Entrada seleccionada (no disponible)',chosen));sel.value=chosen}catch{}}
 async calibrate(){if(this.calibrating||this.blocked())return;this.calibrating=true;this.setLocked(true);let ctx,stream;const status=this.get('status');try{
 const C=root.AudioContext||root.webkitAudioContext;ctx=new C();await ctx.resume();stream=await navigator.mediaDevices.getUserMedia(this.constraints());await this.devices();const an=ctx.createAnalyser();an.fftSize=4096;ctx.createMediaStreamSource(stream).connect(an);const buf=new Float32Array(an.fftSize),quiet=[];status.textContent='Mantén silencio durante 2 segundos…';for(let i=0;i<20;i++){await sleep(100);an.getFloatTimeDomainData(buf);quiet.push(rms(buf));this.level(quiet.at(-1))}quiet.sort((a,b)=>a-b);this.floor=clamp(quiet[10],.0015,.025);
 status.textContent='Ahora canta una nota durante 3 segundos…';let max=0,tones=0;for(let i=0;i<24;i++){await sleep(125);an.getFloatTimeDomainData(buf);let v=rms(buf);max=Math.max(v,max);this.level(v);if(v>=this.gate()&&pitch(buf,ctx.sampleRate))tones++}
 status.textContent=tones>=8?'✓ Voz detectada. Puedes comenzar.':max<this.gate()?'Señal baja. Acércate o selecciona sensibilidad Alta.':'Voz poco clara. Baja la música y repite la prueba.';
 }catch(e){status.textContent='No se pudo probar el micrófono. Revisa permisos y entrada de audio.'}finally{stream?.getTracks().forEach(t=>t.stop());await ctx?.close().catch(()=>{});this.level(0);this.calibrating=false;this.setLocked(false)}}
}
if(typeof document!=='undefined'){const css=document.createElement('style');css.textContent='.vocal-panel{margin:12px 0;padding:10px;border:1px solid #6c508a;border-radius:12px;text-align:left;background:#1c112c;color:#eee}.vocal-panel summary{cursor:pointer;font-weight:650;font-size:14px}.vocal-panel label{display:block;margin:7px 0;font-size:13px}.vocal-panel select{display:block;width:100%;background:#2c2040;color:#fff;border:1px solid #79659a;padding:8px;border-radius:8px;font-size:16px}.vocal-panel meter{display:block;width:100%;height:17px;margin:7px 0}.vocal-panel small{display:block;color:#d0c4df;line-height:1.45}';document.head.append(css)}
const api={rms,pitch,stats,take,result,eligible,MicPanel};if(typeof module!=='undefined'&&module.exports)module.exports=api;root.HavycoVocal=api;
})(globalThis);
