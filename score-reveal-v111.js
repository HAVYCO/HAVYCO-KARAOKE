/* Original score reveal: the rolling numbers are decorative; the result is immutable. */
(function(root){
'use strict';
function createRevealer({now=()=>Date.now(),random=Math.random,schedule=(fn,ms)=>setTimeout(fn,ms),clear=id=>clearTimeout(id),tone=()=>{}}={}){
 let active=null;
 function cancel(){if(!active)return;const r=active;active=null;clear(r.timer);r.resolve(null)}
 function start(value,{duration=3900,onFrame=()=>{},sound=true}={}){
  cancel();if(!Number.isFinite(value)||value<0||value>100)throw Error('Puntaje no válido.');
  const final=Math.round(value),ms=Math.max(0,Math.min(10000,Number(duration)||0));
  return new Promise(resolve=>{const r={resolve,timer:null,started:now()};active=r;
   function frame(){if(active!==r)return;const elapsed=Math.max(0,now()-r.started),progress=ms===0?1:Math.min(1,elapsed/ms);
    if(progress>=1){active=null;if(sound)try{tone(1,true)}catch{}resolve(final);return}
    const n=Math.max(1,Math.min(100,1+Math.floor(random()*100)));onFrame(n,progress);
    if(sound)try{tone(progress,false)}catch{}
    r.timer=schedule(frame,Math.max(45,Math.min(ms-elapsed,progress<.7?72:110+Math.round(progress*130))));
   }frame()
  })
 }
 return {start,cancel,get running(){return !!active}}
}
if(typeof module!=='undefined'&&module.exports)module.exports={createRevealer};
if(typeof document==='undefined')return;
let audio=null,output=null,nodes=new Set();
function unlock(){
 try{const C=root.AudioContext||root.webkitAudioContext;if(!C)return;if(!audio||audio.state==='closed'){audio=new C();output=audio.createGain();output.gain.value=.42;output.connect(audio.destination)}if(audio.state==='suspended')audio.resume().catch(()=>{})}catch{}
}
function pulse(freq,when,duration,volume,type){
 if(!audio||audio.state!=='running'||!output)return;
 const osc=audio.createOscillator(),g=audio.createGain();osc.type=type;osc.frequency.setValueAtTime(freq,when);g.gain.setValueAtTime(.0001,when);g.gain.exponentialRampToValueAtTime(volume,when+.009);g.gain.exponentialRampToValueAtTime(.0001,when+duration);osc.connect(g);g.connect(output);nodes.add(osc);osc.onended=()=>{nodes.delete(osc);try{osc.disconnect();g.disconnect()}catch{}};osc.start(when);osc.stop(when+duration+.02)
}
function tone(progress,final){if(!audio||audio.state!=='running')return;const t=audio.currentTime+.01;
 if(final){[523.25,659.25,783.99,1046.5].forEach((f,i)=>pulse(f,t+i*.075,.29,.16,'sine'));return}
 pulse(150+progress*215,t,.055,.13,'triangle');pulse(380+progress*250,t+.012,.037,.065,'sine')
}
const revealer=createRevealer({tone});
function cancel(){revealer.cancel();for(const osc of nodes){try{osc.stop()}catch{}}nodes.clear()}
function close(){cancel();try{audio?.close().catch(()=>{})}catch{}audio=output=null}
root.HavycoReveal={start:(value,opts)=>revealer.start(value,opts),unlock,cancel,close};
})(globalThis);
