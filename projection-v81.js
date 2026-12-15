/* HAVYCO V8.1: HTTPS relay, short room code, no microphone/audio transmission. */
(function(){
'use strict';
const key='havyco_projection_relay_v81',gh='https://havyco.github.io/HAVYCO-KARAOKE/';
function norm(s){let u;try{u=new URL(String(s||'').trim())}catch{throw Error('Ingresa la dirección HTTPS del servicio de conexión.')}if(u.username||u.password||!['https:','http:'].includes(u.protocol)||(u.protocol==='http:'&&!['localhost','127.0.0.1'].includes(u.hostname)))throw Error('La dirección debe utilizar HTTPS.');return u.origin}
function relayDefault(){const q=new URLSearchParams(location.hash.slice(1)||location.search).get('relay');if(q){try{const x=norm(q);localStorage.setItem(key,x);return x}catch{}}if(!location.hostname.endsWith('github.io'))return location.origin;try{return localStorage.getItem(key)||''}catch{return ''}}
function storeRelay(s){const x=norm(s);try{localStorage.setItem(key,x)}catch{}return x}
async function request(base,route,data,keepalive=false){const c=new AbortController(),timer=setTimeout(()=>c.abort(),7000);try{const r=await fetch(base+'/api/projection/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),credentials:'omit',cache:'no-store',signal:c.signal,keepalive});let j;try{j=await r.json()}catch{throw Error('El servicio no está disponible. Revisa su dirección.')}if(!r.ok){const e=new Error(j.error||'Error de conexión');e.status=r.status;throw e}return j}catch(e){if(e.name==='AbortError'||e instanceof TypeError)throw Error('No se pudo contactar al servicio. Revisa Internet y la dirección.');throw e}finally{clearTimeout(timer)}}
class HavycoProjection{
 constructor(onState,onMessage){this.onState=onState;this.onMessage=onMessage;this.base='';this.session=null;this.room='';this.role='';this.live=false;this.ever=false;this.timer=0;this.generation=0;this.out=[];this.clientSeq=0;this.ack=0;this.failures=0;this.interrupted=false}
 get connected(){return !!this.session&&this.live}
 async offer(base){this.close(false);const gen=this.generation;this.base=storeRelay(base);const j=await request(this.base,'create',{});if(gen!==this.generation){request(this.base,'close',{token:j.token},true).catch(()=>{});throw Error('Vinculación cancelada')}this._begin(j,'mac');return j.code}
 async join(base,code){this.close(false);const gen=this.generation;this.base=storeRelay(base);const c=String(code||'').toUpperCase().replace(/[\s-]/g,'');if(!/^[A-Z2-9]{8}$/.test(c))throw Error('Escribe el código de 8 caracteres que aparece en el Mac.');const j=await request(this.base,'join',{code:c});if(gen!==this.generation){request(this.base,'close',{token:j.token},true).catch(()=>{});throw Error('Vinculación cancelada')}this._begin(j,'phone');return j.code}
 _begin(j,role){this.role=role;this.session=j.token;this.room=j.code;this.live=false;this.ever=false;this.interrupted=false;this.out=[];this.clientSeq=0;this.ack=0;this.failures=0;this._tick(this.generation)}
 async _tick(gen){if(gen!==this.generation||!this.session)return;const session=this.session;try{const j=await request(this.base,'exchange',{token:session,ack:this.ack,out:this.out.slice(0,100)});if(gen!==this.generation)return;this.failures=0;this.out=this.out.filter(x=>x.seq>j.ack);if(j.active){if(!this.ever){this.live=true;this.ever=true;this.onState('connected')}else if(this.interrupted){this.live=true;this.interrupted=false;this.onState('reconnected')}}else if(this.ever&&!this.interrupted){this.interrupted=true;this.live=false;this.onState('interrupted')}
 if(gen!==this.generation)return;for(const x of j.incoming||[]){if(x.seq>this.ack){this.ack=x.seq;try{this.onMessage(x.msg)}catch{}}}
 }catch(e){if(gen!==this.generation)return;if(e.status===401||e.status===409){this.close(false);this.onState('disconnected');return}this.failures++;if(this.failures>=2&&!this.interrupted){this.interrupted=true;this.live=false;this.onState('interrupted')}if(this.failures>=10){this.close(false);this.onState('disconnected');return}}
 if(gen===this.generation&&this.session)this.timer=setTimeout(()=>this._tick(gen),this.ever?220:550)
 }
 send(m){if(!this.connected||this.out.length>=200)return false;this.out.push({seq:++this.clientSeq,msg:m});return true}
 close(notify=true){const old=this.session,base=this.base;this.generation++;clearTimeout(this.timer);this.session=null;this.live=false;this.ever=false;this.out=[];this.interrupted=false;if(old)request(base,'close',{token:old},true).catch(()=>{});if(notify)this.onState('disconnected')}
}
window.HavycoProjection=HavycoProjection;window.HavycoRelayDefault=relayDefault;window.HavycoControllerURL=(base,code)=>{const u=new URL(gh);u.hash=new URLSearchParams({relay:norm(base),room:code}).toString();return u.href}
window.HavycoCopy=async(el)=>{const value=el.value;if(!value)return false;try{await navigator.clipboard.writeText(value);return true}catch{el.focus();el.select();try{return document.execCommand('copy')}catch{return false}}};
})();
