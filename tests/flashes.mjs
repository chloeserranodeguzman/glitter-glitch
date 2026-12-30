// General flashes (WCAG 2.3.1): pairs of opposite changes of 10% of full brightness, the darker one below .8, over a quarter of any 341 by 256 px part.
// Run it after a change to what lights the wall: npm run flashes. It takes a minute, and a real picture is needed, so it is not in the check.
import { chromium } from 'playwright-core';
import { serve } from './server.mjs';
let bad=false; const site=await serve(), b=await chromium.launch({channel:'chrome',args:['--mute-audio','--autoplay-policy=no-user-gesture-required']});
for (const [name,pulse,off] of [['the beat',0,[]],['hits, 4 a second',250,[]]]) {
  const c=await b.newContext({viewport:{width:1024,height:768}}), p=await c.newPage(); await c.route(/youtube/,r=>r.abort()); 
  await p.goto(site.address); await p.waitForFunction(()=>document.querySelector('#stage').width>300); await p.waitForTimeout(1500);
  for(const o of off) await p.locator(o).click(); if(!pulse) await p.locator('#beat').click();
  const r=await p.evaluate(async(pulse)=>{ const W=48,H=36,k=Object.assign(document.createElement('canvas'),{width:W,height:H}),g=k.getContext('2d',{willReadFrequently:true}),st=document.querySelector('#stage'),lin=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;
    const T=Array.from({length:256},(_,v)=>lin(v)),Lum=new Float32Array(W*H),bk=Object.assign(document.createElement('canvas'),{width:W*8,height:H*8}),big={g:bk.getContext('2d',{willReadFrequently:true})}; const cells=Array.from({length:W*H},()=>({ext:null,dir:0,at:[],red:0})); let frames=0,worst=0,worstN=0,max=0; const t0=performance.now(); let lastP=0;
    await new Promise(done=>{ const real=requestAnimationFrame; const step=now=>{ if(pulse&&now-lastP>40){lastP=now; const hit=(now%pulse)<60; postMessage({app:'glitter-glitch',bass:hit?1:.05,mid:hit?.8:.1,high:hit?.8:.1},'*')}
      queueMicrotask(()=>{ big.g.drawImage(st,0,0,W*8,H*8); { const e=big.g.getImageData(0,0,W*8,H*8).data; for(let y=0;y<H;y++)for(let x=0;x<W;x++){let R=0;for(let a=0;a<8;a++)for(let c=0;c<8;c++){const o=((y*8+a)*W*8+x*8+c)*4;R+=.2126*T[e[o]]+.7152*T[e[o+1]]+.0722*T[e[o+2]]}Lum[y*W+x]=R/64} } frames++; const over=new Uint8Array(W*H);
        for(let i=0;i<W*H;i++){ const L=Lum[i], q=cells[i]; if(q.ext===null)q.ext=L; if(q.dir>=0&&L>q.ext&&q.dir>0)q.ext=L; else if(q.dir<=0&&L<q.ext&&q.dir<0)q.ext=L; else if(Math.abs(L-q.ext)>=.1&&Math.min(L,q.ext)<.8){ q.dir=Math.sign(L-q.ext); q.ext=L; q.at.push(now) } else if(q.dir===0){ } while(q.at.length&&now-q.at[0]>1000)q.at.shift(); const f=q.at.length/2; if(f>max)max=f; if(f>3)over[i]=1 }
        for(let y=0;y+12<=H;y+=3)for(let x=0;x+16<=W;x+=4){let n=0;for(let a=0;a<12;a++)for(let e=0;e<16;e++)n+=over[(y+a)*W+x+e]; const s=n/192; if(s>worst)worst=s; if(s>=.25)worstN++} });
      if(now-t0<25000)real(step);else done() }; real(step) }); return {fps:Math.round(frames/25),worstShareOfAnyPart:+worst.toFixed(3),timesOver:worstN,mostFlashesInOneSpot:max,passes:worst<.25} },pulse);
  console.log(r.passes?'Passed:':'FAILED:',name,JSON.stringify(r)); bad||=!r.passes; await c.close(); }
await b.close(); site.close(); process.exit(bad?1:0);
