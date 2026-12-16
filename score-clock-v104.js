/* Sampling clock: count only short intervals while the confirmed player is playing. */
(function(root){
 class ScoreClock{
  constructor(){this.reset()}
  reset(){this.last=null}
  tick(now,playing,fresh=true){
   if(!playing||!fresh||!Number.isFinite(now)){this.reset();return 0}
   const before=this.last;this.last=now;
   if(before===null)return 0;
   const dt=(now-before)/1000;
   return dt>0&&dt<=.6?dt:0;
  }
 }
 if(typeof module!=='undefined'&&module.exports)module.exports=ScoreClock;
 root.HavycoScoreClock=ScoreClock;
})(typeof window!=='undefined'?window:globalThis);
