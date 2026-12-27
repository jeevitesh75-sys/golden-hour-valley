'use strict';
var msg;
var clamp;
var lerp;
var smooth;
function rng(seed){ return ()=>{ seed=(seed+0x6D2B79F5)|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
var R;
var rr;
var PERM;
var GX,GY;
function noise(x,y,per=256){
  const xi=Math.floor(x), yi=Math.floor(y), xf=x-xi, yf=y-yi;
  const x0=((xi%per)+per)%per, x1=(x0+1)%per, y0=((yi%per)+per)%per, y1=(y0+1)%per;
  const g=(ix,iy,dx,dy)=>{ const h=PERM[PERM[ix]+iy]&7; return GX[h]*dx+GY[h]*dy; };
  const u=xf*xf*xf*(xf*(xf*6-15)+10), v=yf*yf*yf*(yf*(yf*6-15)+10);
  return lerp(lerp(g(x0,y0,xf,yf),g(x1,y0,xf-1,yf),u), lerp(g(x0,y1,xf,yf-1),g(x1,y1,xf-1,yf-1),u), v)*0.75;
}
function fbm(x,y,oct=4){ let s=0,a=0.5,f=1; for(let i=0;i<oct;i++){ s+=a*noise(x*f+i*17.3,y*f+i*9.1); f*=2.03; a*=0.5; } return s; }
/* ridged multifractal: sharp crests, gullies between */
function ridged(x,y,oct=7){
  let s=0,a=0.5,f=1,w=1;
  for(let i=0;i<oct;i++){
    let n=1-Math.abs(noise(x*f+i*5.2,y*f+i*13.7)*1.5); n=Math.max(n,0); n*=n;
    s+=n*a*w; w=clamp(n*1.8,0,1); f*=2.07; a*=0.52;
  }
  return s;
}
/* ───────────── procedural noise texture ─────────────
   R = fbm height, G,B = its slope (for bumps), A = a second, grainier noise */
function makeNoiseTexture(){
  const N=512, hA=new Float32Array(N*N), hB=new Float32Array(N*N);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    let s=0,a=0.5,f=6,t=0,b=0.5,g=12;
    for(let o=0;o<6;o++){ s+=a*noise(x/N*f,y/N*f,f); f*=2; a*=0.55; }
    for(let o=0;o<4;o++){ t+=b*(1-Math.abs(noise(x/N*g+3.7,y/N*g+1.3,g))*2); g*=2; b*=0.5; }
    hA[y*N+x]=s; hB[y*N+x]=t;
  }
  const d=new Uint8Array(N*N*4);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const i=y*N+x;
    const dx=hA[y*N+(x+1)%N]-hA[y*N+(x+N-1)%N], dy=hA[((y+1)%N)*N+x]-hA[((y+N-1)%N)*N+x];
    d[i*4]=clamp((hA[i]*1.15+0.5)*255,0,255);
    d[i*4+1]=clamp((dx*5+0.5)*255,0,255);
    d[i*4+2]=clamp((dy*5+0.5)*255,0,255);
    d[i*4+3]=clamp((hB[i]-0.2)*1.5*255,0,255);
  }
  const t=new THREE.DataTexture(d,N,N);
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.magFilter=THREE.LinearFilter; t.minFilter=THREE.LinearMipmapLinearFilter;
  t.generateMipmaps=true; t.anisotropy=8; t.needsUpdate=true; return t;
}
var SUN;
var CABIN;
var FALL_X;
var CL0,CL1;
var cliffZ;
var cliffEnv;
var cliffTop;

GHV.push(async()=>{
/* ───────────── basics ───────────── */
msg=document.getElementById('msg');
;addEventListener('error', e => { msg.textContent = 'Could not start: ' + (e.message || e); msg.style.display = 'flex'; });
;addEventListener('unhandledrejection', e => { msg.textContent = 'Could not start: ' + (e.reason?.message || e.reason); msg.style.display = 'flex'; });
clamp=(v,a,b)=>v<a?a:v>b?b:v;
lerp=(a,b,t)=>a+(b-a)*t;
smooth=(a,b,x)=>{ const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
R=rng(20261226);
rr=(a,b)=>a+(b-a)*R();
/* gradient noise */
PERM=new Uint8Array(512);
;{ const r=rng(7), p=[...Array(256).keys()]; for(let i=255;i>0;i--){const j=r()*(i+1)|0;[p[i],p[j]]=[p[j],p[i]];} for(let i=0;i<512;i++)PERM[i]=p[i&255]; }
GX=[1,-1,1,-1,1.41,-1.41,0,0];
GY=[1,1,-1,-1,0,0,1.41,-1.41];
/* ───────────── the land ───────────── */
SUN=new THREE.Vector3(-0.90,0.29,-0.31).normalize();
CABIN={x:-16, z:-46};
FALL_X=13.0;
CL0=-20;
CL1=62;
// cliff span in x
cliffZ=x => -117 + 0.34*(x-16) + noise(x*0.07,3.3)*3.5;
cliffEnv=x => smooth(CL0+4,0,x)*(1-smooth(30,CL1,x));
cliffTop=x => (27 + fbm(x*0.09,7.7)*9 + noise(x*0.31,1.1)*2.2)*cliffEnv(x) - 3.2*Math.exp(-((x-FALL_X)**2)/7);
});
