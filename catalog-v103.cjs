'use strict';
// Metadata only, from Apple's documented iTunes Search API. Never returns previews or artwork.
const clean=(s,max)=>typeof s==='string'?s.trim().slice(0,max):'';
const countryCode=c=>typeof c==='string'&&/^[A-Za-z]{2}$/.test(c)?c.toLowerCase():'ec';
const digits=x=>typeof x==='string'&&/^\d{1,18}$/.test(x)?x:null;
function validateTrack(t){
 if(!t||typeof t!=='object')return null;
 const id=digits(t.id),albumId=digits(t.albumId),title=clean(t.title,180),artist=clean(t.artist,140),country=countryCode(t.country);
 if(!id||!albumId||!title||!artist)return null;
 return {id,albumId,title,artist,country,album:clean(t.album,180)};
}
function songURL(t,protocol='https'){
 const safe=validateTrack(t);if(!safe)throw Error('Canción no válida.');
 if(!['https','itmss'].includes(protocol))throw Error('Protocolo no permitido.');
 return protocol+'://music.apple.com/'+safe.country+'/album/'+safe.albumId+'?i='+safe.id;
}
function normalizeResults(data,country){
 const seen=new Set();return (Array.isArray(data?.results)?data.results:[]).filter(x=>x?.kind==='song').map(x=>validateTrack({id:String(x.trackId??''),albumId:String(x.collectionId??''),title:x.trackName,artist:x.artistName,album:x.collectionName,country})).filter(x=>x&&!seen.has(x.id)&&seen.add(x.id)).slice(0,15);
}
async function searchCatalog(q,country,fetcher=fetch){
 const query=clean(q,120);if(query.length<2)throw Error('Escribe al menos dos caracteres.');
 const cc=countryCode(country),u=new URL('https://itunes.apple.com/search');
 u.search=new URLSearchParams({term:query,country:cc,media:'music',entity:'song',limit:'15',explicit:'Yes'}).toString();
 const r=await fetcher(u,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(9000),redirect:'error'});
 if(!r.ok)throw Error('El catálogo de Apple no respondió.');
 return normalizeResults(await r.json(),cc);
}
module.exports={validateTrack,songURL,searchCatalog,normalizeResults};
