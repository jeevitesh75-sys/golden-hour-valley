'use strict';
function lakeSDF(x,z){
  const ex=(x-3)/36, ez=(z+66)/57;
  let d=(Math.hypot(ex,ez)-1)*38;
  d += fbm(x*0.055,z*0.055)*7;
  const pr = 13.5 - Math.hypot(x+21.5,z+46);     // cabin headland
  const k=3, h=clamp(0.5+0.5*(d-pr)/k,0,1);
  return lerp(pr,d,h)+k*h*(1-h);              // >0 land, <0 water
}
var PEAKS;
function rawHeight(x,z){
  const d=lakeSDF(x,z);
  let h;
  if(d<0){ h=-Math.min(7,-d*0.3)-0.12 + fbm(x*0.3,z*0.3)*0.25*smooth(0,4,-d); }
  else{
    h = Math.min(d,14)*0.105 + smooth(0,2,d)*0.12;
    const meadow = smooth(-48,-12,z)*(1-smooth(35,70,Math.abs(x)));
    const away = smooth(9,110,d)*(1-meadow*0.92);
    h += smooth(-105,-135,z)*Math.min(Math.max(d,0),110)*0.17;
    h += away*(7 + fbm(x*0.016,z*0.016,5)*40 + Math.max(0,d-40)*0.035);
    h += fbm(x*0.11,z*0.11,3)*0.9*smooth(2,12,d);
    h += fbm(x*0.6,z*0.6,3)*0.16*smooth(0.5,3,d);
    // side slopes of the valley
    h += smooth(70,330,Math.abs(x-10))*smooth(10,-130,z)*(22+ridged(x*0.006,z*0.006,5)*34)*(x<0?0.55:1);
  }
  // mountain wall
  const m = smooth(-210,-420,z);
  if(m>0){
    const wx=x+fbm(x*0.006,z*0.006)*90, wz=z+fbm(x*0.006+40,z*0.006)*90;
    let env=55;
    for(const [px,pz,ph,pr] of PEAKS){ const r=Math.hypot(wx-px,wz-pz)/pr; if(r<1) env=Math.max(env, ph*Math.pow(1-r,1.15)+50*(1-r)); }
    const rd=ridged(wx*0.0068,wz*0.0068,7);
    const mh = env*(0.50+0.62*rd) + ridged(wx*0.022,wz*0.022,4)*16 - 12;
    h = lerp(h, Math.max(h,mh), m);
  }
  // cliff: water in front, plateau hidden behind the wall
  const e=cliffEnv(x);
  if(x>CL0-1&&x<CL1+1&&z<-70&&z>-190){
    const dc=z-cliffZ(x);
    if(dc>-3.0) h=lerp(h, Math.min(h,-1.6), e*(1-smooth(20,32,dc))*(1-smooth(3,11,lakeSDF(x,z))));
    else{
      const w=smooth(-3.0,-5.2,dc);
      const plat=cliffTop(x)-0.5 + Math.max(0,-dc-9)*0.16 + fbm(x*0.13,z*0.13)*2*smooth(6,14,-dc);
      const base=lerp(Math.min(h,-1.6),h,1-e);
      h=lerp(base, lerp(Math.max(h,plat),h,smooth(30,75,-dc)), w);
    }
  }
  // beyond the valley: open rolling country, for ever
  const wild=smooth(270,520,Math.max(Math.abs(x-10),z))*smooth(-420,-200,z);
  if(wild>0){ const hill=smooth(.08,.45,fbm(x*.0024+7,z*.0024,4));
    h=lerp(h, Math.max(1.4, 7+fbm(x*.006,z*.006,5)*13+fbm(x*.04,z*.04,3)*1.2+hill*48), wild); }
  return h;
}
var tick;
/* the cliff is its own mesh: a height map cannot hold a vertical wall */
function cliffFace(x,y){
  const top=Math.max(cliffTop(x),0.5), v=clamp((y+2)/(top+2),0,1);
  const col=ridged(x*0.16+noise(y*0.07,x*0.05)*0.8, y*0.022,4);       // vertical buttresses
  const ledgeY=(y+noise(x*0.12,y*0.1)*3)/4.2, ledge=(ledgeY-Math.floor(ledgeY));
  let d=(col-0.55)*6.2 + smooth(0.0,0.85,1-ledge)*1.15-0.5 + fbm(x*0.55,y*0.55,3)*1.1 + ridged(x*0.5,y*0.34,3)*0.7-0.35;
  d += (1-v)*1.2 - smooth(0.88,1,v)*1.5;
  d -= 1.8*Math.exp(-((x-FALL_X)**2)/5);                                // water-worn notch
  return cliffZ(x)+clamp(d,-2.6,4.0) - (1-cliffEnv(x))*5;
}
var LS,TN,latTiles;
function lat(i,j){
  const ti=Math.floor(i/TN), tj=Math.floor(j/TN), key=(ti+4096)*8192+(tj+4096);
  let t=latTiles.get(key);
  if(!t){ t=new Float32Array(TN*TN).fill(NaN); latTiles.set(key,t); }
  const k=(j-tj*TN)*TN+(i-ti*TN);
  let h=t[k];
  if(h!==h) h=t[k]=rawHeight(i*LS,j*LS);
  return h;
}
function groundH(x,z){
  const u=x/LS, v=z/LS, i=Math.floor(u), j=Math.floor(v), fx=u-i, fz=v-j;
  if(fx+fz<=1){ const a=lat(i,j); return a+(lat(i+1,j)-a)*fx+(lat(i,j+1)-a)*fz; }
  const d=lat(i+1,j+1); return d+(lat(i,j+1)-d)*(1-fx)+(lat(i+1,j)-d)*(1-fz);
}
function slopeFn(H,x,z,e=1){ return Math.hypot(H(x+e,z)-H(x-e,z), H(x,z+e)-H(x,z-e))/(2*e); }
var DOM,CS;
var CW,CH;
var coarseH,coarseSun;
function bil(A,x,z){
  const u=clamp((x-DOM.x0)/CS,0,CW-1.001), v=clamp((z-DOM.z0)/CS,0,CH-1.001), i=u|0, j=v|0, fx=u-i, fz=v-j, k=j*CW+i;
  return lerp(lerp(A[k],A[k+1],fx), lerp(A[k+CW],A[k+CW+1],fx), fz);
}
var sunAt;
async function buildSunField(){
  for(let j=0;j<CH;j++){ for(let i=0;i<CW;i++) coarseH[j*CW+i]=rawHeight(DOM.x0+i*CS,DOM.z0+j*CS); if(j%24===0) await tick(); }
  const hl=Math.hypot(SUN.x,SUN.z), dx=SUN.x/hl, dz=SUN.z/hl, rise=SUN.y/hl;
  for(let j=0;j<CH;j++){ for(let i=0;i<CW;i++){
    const x=DOM.x0+i*CS, z=DOM.z0+j*CS, y=coarseH[j*CW+i]; let lit=1, t=7;
    for(let s=0;s<30&&lit>0;s++){
      const px=x+dx*t, pz=z+dz*t;
      if(px<DOM.x0||pz<DOM.z0) break;
      const over=bil(coarseH,px,pz)-(y+1.5+rise*t);
      if(over>0) lit=Math.min(lit, 1-clamp(over/(t*0.05+1),0,1));
      t=t*1.13+3;
    }
    coarseSun[j*CW+i]=lit;
  } if(j%40===0) await tick(); }
}
/* one chunk = 32x32 quads plus a skirt that hides cracks between levels */
function chunkGeo(x0,z0,size){
  const N=TN, step=size/N, M=N+3, H=new Float32Array(M*M), fine=step===LS;
  for(let j=0;j<M;j++)for(let i=0;i<M;i++){
    const x=x0+(i-1)*step, z=z0+(j-1)*step;
    H[j*M+i]=fine?lat(Math.round(x/LS),Math.round(z/LS)):rawHeight(x,z);
  }
  const V=(N+1)*(N+1), total=V+4*(N+1);
  const pos=new Float32Array(total*3), nor=new Float32Array(total*3), sun=new Float32Array(total);
  for(let j=0,k=0;j<=N;j++)for(let i=0;i<=N;i++,k++){
    const x=x0+i*step, z=z0+j*step, c=(j+1)*M+i+1;
    pos[k*3]=x; pos[k*3+1]=H[c]; pos[k*3+2]=z;
    const nx=H[c-1]-H[c+1], nz=H[c-M]-H[c+M], ny=2*step, l=Math.hypot(nx,ny,nz);
    nor[k*3]=nx/l; nor[k*3+1]=ny/l; nor[k*3+2]=nz/l;
    sun[k]=sunAt(x,z);
  }
  const idx=[];
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){ const a=j*(N+1)+i,b=a+1,c=a+N+1,d=c+1; idx.push(a,c,b, b,c,d); }
  const edges=[i=>i, i=>N*(N+1)+i, i=>i*(N+1), i=>i*(N+1)+N], drop=step*1.2+0.4;
  edges.forEach((e,s)=>{
    const base=V+s*(N+1);
    for(let i=0;i<=N;i++){ const a=e(i), k=base+i;
      pos[k*3]=pos[a*3]; pos[k*3+1]=pos[a*3+1]-drop; pos[k*3+2]=pos[a*3+2];
      nor[k*3]=nor[a*3]; nor[k*3+1]=nor[a*3+1]; nor[k*3+2]=nor[a*3+2]; sun[k]=sun[a]; }
    for(let i=0;i<N;i++){ const a=e(i), b=e(i+1), c=base+i, d=c+1;
      if(s===0||s===3) idx.push(a,b,c, b,d,c); else idx.push(a,c,b, b,c,d); }
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  g.setAttribute('normal',new THREE.BufferAttribute(nor,3));
  g.setAttribute('aSun',new THREE.BufferAttribute(sun,1));
  g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
var terrainGroup;
var groundMaterial,chunkStamp;
var roots,queue,live;
var mkNode;
function buildNode(n){
  n.mesh=new THREE.Mesh(chunkGeo(n.x,n.z,n.size), groundMaterial);
  n.mesh.matrixAutoUpdate=false; n.mesh.visible=false; terrainGroup.add(n.mesh); live.add(n);
}
var overlaps;
function hyp(a,b,c=0){ return Math.sqrt(a*a+b*b+c*c); }
function selectNode(n,fx,fz){
  n.used=chunkStamp;
  const d=hyp(Math.max(n.x-fx,0,fx-n.x-n.size), Math.max(n.z-fz,0,fz-n.z-n.size));
  n.d=d;
  let want=n.size>16 && d<n.size*Q.terrainK*(n.split?1.12:1);
  if(n.size>32 && overlaps(n,-24,66,-142,-92)) want=true;                              // the cliff foot needs tight ground
  if(n.size>Q.farChunk && overlaps(n,-640,640,-820,-200)) want=true;                   // keep the peaks sharp
  n.split=want;
  if(want){
    if(!n.kids){ const h=n.size/2; n.kids=[mkNode(n.x,n.z,h),mkNode(n.x+h,n.z,h),mkNode(n.x,n.z+h,h),mkNode(n.x+h,n.z+h,h)]; }
    let ready=true;
    for(const k of n.kids){ k.used=chunkStamp; if(!k.mesh){ ready=false; if(!k.queued){ k.queued=true; queue.push(k); } k.d=d; } }
    if(ready){ for(const k of n.kids) selectNode(k,fx,fz); return; }
  }
  if(n.mesh) n.mesh.visible=true;
}
var rootAt;
function dropNode(n){ if(n.kids) n.kids.forEach(dropNode); if(n.mesh){ terrainGroup.remove(n.mesh); n.mesh.geometry.dispose(); n.mesh=null; live.delete(n); } }
function growRoots(fx,fz){          // new ground ahead, old ground far behind is forgotten
  if(!rootAt.size) for(const r of roots) rootAt.set(r.x+','+r.z,r);
  const ci=Math.floor(fx/256), cj=Math.floor((fz-DOM.z0)/256);
  for(let j=cj-4;j<=cj+4;j++)for(let i=ci-4;i<=ci+4;i++){ const x=i*256, z=DOM.z0+j*256, k=x+','+z; if(!rootAt.has(k)){ const r=mkNode(x,z,256); rootAt.set(k,r); roots.push(r); } }
  for(let n=roots.length-1;n>=0;n--){ const r=roots[n], d=Math.hypot(r.x+128-fx,r.z+128-fz);
    const home=r.x>=DOM.x0&&r.x<DOM.x1&&r.z>=DOM.z0&&r.z<DOM.z1;
    if(!home&&d>2000){ dropNode(r); r.queued=false; rootAt.delete(r.x+','+r.z); roots.splice(n,1); }
    else if(!r.mesh&&!r.queued){ r.queued=true; r.used=chunkStamp; r.d=d; queue.push(r); } }
  if(latTiles.size>6000) latTiles.clear();
}
function updateTerrain(fx,fz,budgetMs){
  chunkStamp++;
  growRoots(fx,fz);
  for(const n of live) n.mesh.visible=false;
  for(const r of roots) selectNode(r,fx,fz);
  if(queue.length){
    queue.sort((a,b)=>a.d-b.d||a.size-b.size);
    const t=performance.now();
    do{ const n=queue.shift(); n.queued=false; if(!n.mesh && n.used>=chunkStamp-1) buildNode(n); }
    while(queue.length && performance.now()-t<budgetMs);
  }
  if(live.size>330){                      // forget chunks far behind us
    for(const n of live){ if(n.size<256 && chunkStamp-n.used>120){ terrainGroup.remove(n.mesh); n.mesh.geometry.dispose(); n.mesh=null; live.delete(n); } if(live.size<=300) break; }
  }
}

GHV.push(async()=>{
PEAKS=[[-330,-650,178,330],[-120,-760,205,300],[85,-640,226,330],[300,-600,182,300],[520,-520,150,300],[-560,-480,135,280],[190,-900,255,400],[-300,-950,255,420]];
tick=()=>new Promise(res=>setTimeout(res,0));
/* ───────────── streamed terrain: quadtree chunks, fine near the knight, coarse far away ─────────────
   Finest chunks use a 0.5 m lattice, and groundH() reads that very lattice with the same
   triangle split, so anything standing near the player touches the rendered ground exactly. */
LS=0.5;
TN=32;
latTiles=new Map();
/* long shadows of hills and mountains, marched once over a coarse height field */
DOM={x0:-1024,z0:-1152,x1:1024,z1:384};
CS=6;
CW=Math.ceil((DOM.x1-DOM.x0)/CS)+1;
CH=Math.ceil((DOM.z1-DOM.z0)/CS)+1;
coarseH=new Float32Array(CW*CH);
coarseSun=new Float32Array(CW*CH).fill(1);
sunAt=(x,z)=>bil(coarseSun,x,z);
terrainGroup=new THREE.Group();
groundMaterial=null;
chunkStamp=0;
roots=[];
queue=[];
live=new Set();
mkNode=(x,z,size)=>({x,z,size,mesh:null,kids:null,split:false,used:0,queued:false,d:0});
;for(let z=DOM.z0;z<DOM.z1;z+=256) for(let x=DOM.x0;x<DOM.x1;x+=256) roots.push(mkNode(x,z,256));
overlaps=(n,x0,x1,z0,z1)=>n.x<x1&&n.x+n.size>x0&&n.z<z1&&n.z+n.size>z0;
rootAt=new Map();
});
