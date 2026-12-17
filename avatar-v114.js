(function(root){
'use strict';
const names=['Sol','Beat','Soul','Luna','Trópico','Chispa','Diva','Mix','Disco','Flor','Maestro','Rock','Zorro DJ','Ritmo Bot','Michi Pop','Nova'];
const catalog=Object.freeze(names.map((name,i)=>Object.freeze({id:'a'+String(i+1).padStart(2,'0'),name})));
const safe=id=>catalog.some(x=>x.id===id)?id:'a01';
const entry=id=>catalog.find(x=>x.id===safe(id));
const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
let audio=null;const soundControls=new Set();
function enabled(){try{return localStorage.getItem('havyco_avatar_sound')!=='off'}catch{return true}}
function chirp(){if(!enabled())return;try{const AC=root.AudioContext||root.webkitAudioContext;if(!AC)return;audio=audio||new AC();const ctx=audio;const play=()=>{if(ctx.state!=='running')return;[523.25,659.25,783.99,1046.5].forEach((freq,i)=>{const t=ctx.currentTime+.04*i,o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=freq;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.055,t+.016);g.gain.exponentialRampToValueAtTime(.001,t+.22);o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+.23)})};if(ctx.state==='suspended')ctx.resume().then(play).catch(()=>{});else play()}catch{}}
function image(id,cls='avatar-thumb'){const a=entry(id),img=el('img',cls);img.src='./avatar-'+a.id+'.webp';img.alt='Avatar '+a.name;img.width=300;img.height=300;img.decoding='async';return img}
function animate(e){e.classList.remove('avatar-pop');void e.offsetWidth;e.classList.add('avatar-pop')}
function mount(host,id,cls='avatar-thumb',pop=false){if(!host)return;if(!id){host.replaceChildren();delete host.dataset.avatar;host.hidden=true;return}id=safe(id);host.hidden=false;if(host.dataset.avatar!==id||!host.firstChild){host.replaceChildren(image(id,cls));host.dataset.avatar=id;if(pop)animate(host)}}
function picker(host,{value='a01',onSelect=()=>{}}={}){
 let selected=safe(value);
 const preview=el('div','avatar-preview'),portrait=el('div','avatar-preview-portrait'),glow=el('span','avatar-stars','✦  ♪  ✦'),label=el('strong','avatar-preview-name'),sub=el('span','avatar-tiny','Tu personaje en el escenario');
 const info=el('div','avatar-preview-info');info.setAttribute('aria-live','polite');info.append(label,sub);const sparks=el('div','avatar-sparks');sparks.setAttribute('aria-hidden','true');for(let i=0;i<8;i++){const spark=el('i','','✦');spark.style?.setProperty('--angle',(i*45)+'deg');spark.style?.setProperty('--delay',(i%3)*35+'ms');sparks.append(spark)}preview.append(portrait,info,glow,sparks);
 const head=el('div','avatar-picker-head');head.append(el('h3','','Elige tu avatar'));const random=el('button','secondary avatar-random','✦ Sorpréndeme');random.type='button';head.append(random);
 const grid=el('div','avatar-grid');grid.setAttribute('role','group');grid.setAttribute('aria-label','Avatares disponibles');
 const buttons=catalog.map(a=>{const b=el('button','avatar-choice');b.type='button';b.setAttribute('aria-label',a.name);b.append(image(a.id,'avatar-choice-img'),el('span','',a.name));b.onclick=()=>select(a.id,true);grid.append(b);return b});
 const soundLabel=el('label','avatar-sound'),sound=el('input');sound.type='checkbox';sound.checked=enabled();soundControls.add(sound);sound.onchange=()=>{try{localStorage.setItem('havyco_avatar_sound',sound.checked?'on':'off')}catch{}for(const c of soundControls)c.checked=sound.checked;if(sound.checked)chirp()};soundLabel.append(sound,el('span','','Sonido al elegir avatar'));
 host.replaceChildren(head,preview,grid,soundLabel);
 function select(id,user=false){selected=safe(id);mount(portrait,selected,'avatar-preview-img',user);label.textContent=entry(selected).name;buttons.forEach((b,i)=>b.setAttribute('aria-pressed',catalog[i].id===selected?'true':'false'));if(user){animate(preview);chirp();onSelect(selected)}}
 random.onclick=()=>{const others=catalog.filter(a=>a.id!==selected);select(others[Math.floor(Math.random()*others.length)].id,true)};
 select(selected);
 return {get value(){return selected},set(id){select(id)}}
}
root.HavycoAvatar={catalog,safe,image,mount,picker};
})(window);
