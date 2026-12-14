import {TREX_RULES} from '@sirocco/shared';
// Retain the existing audio keys so already-open clients share the same events.
export type TrexSound='trex-roar'|'trex-bite'|'trex-step'|'trex-death';
export function trexDuration(kind:TrexSound){return kind==='trex-roar'?2.3:kind==='trex-death'?2.7:kind==='trex-step'?.45:TREX_RULES.attackMs/1000;}
export function trexSignal(rate:number,kind:TrexSound,variant=0){
 const duration=trexDuration(kind),out=new Float32Array(Math.ceil(rate*duration));let seed=7451+variant*31,low=0,phase=variant*.5;
 for(let i=0;i<out.length;i++){
  const t=i/rate;seed=(Math.imul(seed,1664525)+1013904223)>>>0;const noise=seed/2147483648-1;low+=.14*(noise-low);let sample=0;
  if(kind==='trex-step'){
   const impact=(1-Math.exp(-t/.002))*Math.exp(-t/.075),servo=Math.sin(2*Math.PI*(310*t+90*t*t))*Math.exp(-t/.15);
   sample=impact*(Math.sin(2*Math.PI*48*t)*.75+low*.75+Math.sin(2*Math.PI*133*t)*.21)+servo*.18;
  }else if(kind==='trex-bite'){
   // The event arrives at wind-up. Peak the rush just before contact,
   // then let the low thump ring out over the recovery.
   const contact=TREX_RULES.windup/1000,strike=Math.max(0,t-contact);
   const charge=Math.sin(Math.PI*Math.min(1,t/contact));
   const sweep=Math.exp(-(((t-contact+.026)/.074)**2));
   const thump=(1-Math.exp(-strike/.002))*Math.exp(-strike/.10);
   sample=charge*.12*Math.sin(2*Math.PI*(115*t+240*t*t))
    +sweep*(Math.sin(2*Math.PI*(740*t-670*t*t))*.30+noise*.45)
    +thump*(Math.sin(2*Math.PI*67*strike)*.85+low*.8+Math.sin(2*Math.PI*134*strike)*.24);
  }else{
   const start=kind==='trex-roar',frequency=start?65+420*Math.min(1,t/1.15):60+370*Math.exp(-t*1.5);phase+=2*Math.PI*frequency/rate;
   const env=(1-Math.exp(-t/.035))*Math.exp(-t/(start?.7:.8)),motor=Math.sin(phase)+.24*Math.sin(phase*2.01)+.13*Math.sin(phase*4.02);
   const relay=Math.exp(-Math.max(0,t-.09)/.035)*(t>.09?1:0)*low;
   sample=motor*env*.39+low*env*.22+relay*.4;
   if(!start)sample+=(1-Math.exp(-t/.003))*Math.exp(-t/.13)*(Math.sin(2*Math.PI*39*t)*.65+low*.6);
  }
  out[i]=Math.tanh(sample)*.8*Math.min(1,t/.003,(duration-t)/.025);
 }
 out[0]=out[out.length-1]=0;return out;
}
