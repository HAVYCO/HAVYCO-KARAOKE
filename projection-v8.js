/* HAVYCO V8: private peer-to-peer data channel, no signaling service. */
(function(){
'use strict';
const prefix='HK8.';
const pack=d=>prefix+btoa(JSON.stringify({type:d.type,sdp:d.sdp}));
function unpack(code,type){
 code=String(code||'').trim();if(!code.startsWith(prefix)||code.length>64000)throw Error('Código de vinculación no válido.');
 let d;try{d=JSON.parse(atob(code.slice(prefix.length)))}catch{throw Error('Código incompleto o no válido.')}
 if(d.type!==type||typeof d.sdp!=='string'||!d.sdp.startsWith('v=0'))throw Error('Este código no corresponde al paso actual.');
 return {type:d.type,sdp:d.sdp};
}
class HavycoProjection{
 constructor(onState,onMessage){this.onState=onState;this.onMessage=onMessage;this.pc=null;this.channel=null;}
 get connected(){return this.channel?.readyState==='open'}
 _new(){this.close(false);if(!window.RTCPeerConnection)throw Error('Este navegador no admite WebRTC.');const p=new RTCPeerConnection({iceServers:[]});this.pc=p;p.onconnectionstatechange=()=>{if(this.pc!==p)return;const s=p.connectionState;if(s==='failed'||s==='closed')this.onState('disconnected');else if(s==='disconnected')this.onState('interrupted')};return p}
 _channel(c){this.channel=c;c.onopen=()=>{if(this.channel===c)this.onState('connected')};c.onclose=()=>{if(this.channel===c)this.onState('disconnected')};c.onerror=()=>{if(this.channel===c)this.onState('interrupted')};c.onmessage=e=>{if(this.channel!==c||typeof e.data!=='string'||e.data.length>12000)return;try{const m=JSON.parse(e.data);if(m&&typeof m.t==='string')this.onMessage(m)}catch{}}}
 async _gather(p){if(p.iceGatheringState==='complete')return;await new Promise(resolve=>{let t;const done=()=>{clearTimeout(t);p.removeEventListener('icegatheringstatechange',change);resolve()};const change=()=>{if(p.iceGatheringState==='complete')done()};p.addEventListener('icegatheringstatechange',change);t=setTimeout(done,10000)});if(this.pc!==p)throw Error('Vinculación cancelada.');}
 async offer(){const p=this._new();this._channel(p.createDataChannel('havyco-remote'));await p.setLocalDescription(await p.createOffer());await this._gather(p);return pack(p.localDescription)}
 async answer(code){const d=unpack(code,'offer'),p=this._new();p.ondatachannel=e=>{if(this.pc===p)this._channel(e.channel)};await p.setRemoteDescription(d);await p.setLocalDescription(await p.createAnswer());await this._gather(p);return pack(p.localDescription)}
 async apply(code){if(!this.pc||this.pc.signalingState!=='have-local-offer')throw Error('Genera primero un código nuevo en el Mac.');await this.pc.setRemoteDescription(unpack(code,'answer'))}
 send(m){if(!this.connected)return false;try{if(this.channel.bufferedAmount>200000)return false;this.channel.send(JSON.stringify(m));return true}catch{return false}}
 close(notify=true){const c=this.channel,p=this.pc;this.channel=null;this.pc=null;try{c?.close();p?.close()}catch{}if(notify)this.onState('disconnected')}
}
window.HavycoProjection=HavycoProjection;
window.HavycoCopy=async(el)=>{const value=el.value;if(!value)return false;try{await navigator.clipboard.writeText(value);return true}catch{el.focus();el.select();try{return document.execCommand('copy')}catch{return false}}};
})();
