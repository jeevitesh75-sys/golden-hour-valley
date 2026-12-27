'use strict';
var G_COMMON;
var G_SURFACE;
var G_LODV;
var G_LODF;
var lodU;
var setRange;
var renderer;
var noiseTex;
/* sky: one function for the backdrop and for the light it gives */
function skyBase(d){
  const y=clamp(d[1],0,1), hl=Math.hypot(d[0],d[2])||1;
  const s=Math.max(0,(d[0]*SUN.x+d[2]*SUN.z)/hl/Math.hypot(SUN.x,SUN.z));
  const mix=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
  const hor=mix([.42,.40,.52],[1.25,.62,.26],s*s);
  let c=mix(hor,[.23,.37,.62],smooth(0,.30,y));
  c=mix(c,[.055,.125,.34],smooth(.22,.95,y));
  if(d[1]<0) c=mix(c,[.07,.06,.05],smooth(0,.25,-d[1]));
  return c;
}
function skySH(){
  const sh=[...Array(9)].map(()=>new THREE.Vector3()); const N=1500;
  for(let i=0;i<N;i++){
    const y=1-2*(i+.5)/N, r=Math.sqrt(1-y*y), a=i*2.399963, d=[Math.cos(a)*r,y,Math.sin(a)*r];
    const c=skyBase(d), [x,Y,z]=d;
    const b=[.282095,.488603*Y,.488603*z,.488603*x,1.092548*x*Y,1.092548*Y*z,.315392*(3*z*z-1),1.092548*x*z,.546274*(x*x-Y*Y)];
    for(let k=0;k<9;k++){ const w=b[k]*4*Math.PI/N; sh[k].x+=c[0]*w; sh[k].y+=c[1]*w; sh[k].z+=c[2]*w; }
  }
  sh.forEach(v=>v.multiply(new THREE.Vector3(.62,.74,.98)));   // keep the shade cool
  return sh;
}
var depthRT;
var shadowRT;
var knightRT;
var U;
var mat;
var V_GROUND;
var groundMat;
var V_FOL;
var F_FOL;
var V_DEPTH;
var depthPlain;
var depthCut;
function foliageMat(map,{wind=0,boost=0.25,trans=0.3,faceN=1,band=6}={}){
  const m=mat(V_FOL,F_FOL,{uMap:{value:map},uWind:{value:wind},uAlphaBoost:{value:boost},uTrans:{value:trans},uFaceN:{value:faceN},...lodU(band)},{side:THREE.DoubleSide});
  return m;
}
var V_PROP;
var propMat;
var glowMat;
/* ───────────── textures drawn in code ───────────── */
function canvas(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return [c,c.getContext('2d')]; }
/* cut-outs: give empty texels the leaf colour so edges never turn black */
function cutTexture(c,fill){
  const g=c.getContext('2d'), {width:w,height:h}=c, src=g.getImageData(0,0,w,h).data, d=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const s=(y*w+x)*4, t=((h-1-y)*w+x)*4, a=src[s+3];
    for(let k=0;k<3;k++) d[t+k]=a>40?src[s+k]:fill[k];
    d[t+3]=a;
  }
  const tx=new THREE.DataTexture(d,w,h); tx.colorSpace=THREE.SRGBColorSpace; tx.magFilter=THREE.LinearFilter;
  tx.minFilter=THREE.LinearMipmapLinearFilter; tx.generateMipmaps=true; tx.anisotropy=4; tx.needsUpdate=true; return tx;
}
function colorTexture(c,repeat=true){ const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8;
  if(repeat) t.wrapS=t.wrapT=THREE.RepeatWrapping; return t; }
/* one spruce branch: woody axis, side twigs, hundreds of needles */
function spruceBranch(){
  const [c,g]=canvas(512,256); g.lineCap='round';
  const needle=(x,y,ang,len,dark)=>{
    const l=dark?rr(11,19):rr(19,38);
    g.strokeStyle=`hsl(${rr(78,122)},${rr(28,46)}%,${l}%)`; g.lineWidth=rr(1.6,2.7);
    g.beginPath(); g.moveTo(x,y); g.lineTo(x+Math.cos(ang)*len,y+Math.sin(ang)*len); g.stroke();
  };
  const twig=(x0,y0,ang,len,w)=>{
    g.strokeStyle='#3b2a1c'; g.lineWidth=w; g.beginPath(); g.moveTo(x0,y0);
    g.lineTo(x0+Math.cos(ang)*len,y0+Math.sin(ang)*len); g.stroke();
    for(let s=0;s<len;s+=3.1){
      const x=x0+Math.cos(ang)*s, y=y0+Math.sin(ang)*s, nl=rr(9,17)*(1-0.35*s/len);
      needle(x,y,ang+rr(.55,1.15),nl,R()<.35); needle(x,y,ang-rr(.55,1.15),nl,R()<.35);
      if(R()<.5) needle(x,y,ang+rr(-.3,.3),nl*.7,false);
    }
  };
  for(let i=0;i<13;i++){
    const t=i/13, x=18+t*430, len=(1-t*.82)*150*rr(.8,1.12);
    twig(x,128,rr(.55,.85),len,3); twig(x+rr(6,20),128,-rr(.55,.85),len,3);
  }
  twig(4,128,0,500,6);
  return cutTexture(c,[42,62,34]);
}
/* atlas of flower heads: white daisy, yellow cup, blue-violet floret, pink aster */
function flowerAtlas(){
  const [c,g]=canvas(512,128);
  const petals=(cx,n,len,wid,col,col2,core)=>{
    for(let i=0;i<n;i++){
      g.save(); g.translate(cx,64); g.rotate(i/n*Math.PI*2+rr(-.1,.1));
      const gr=g.createLinearGradient(0,0,len,0); gr.addColorStop(0,col2); gr.addColorStop(1,col);
      g.fillStyle=gr; g.beginPath(); g.ellipse(len*.55,0,len*.47,wid,0,0,7); g.fill(); g.restore();
    }
    g.fillStyle=core; g.beginPath(); g.arc(cx,64,len*.24,0,7); g.fill();
    for(let i=0;i<40;i++){ g.fillStyle=R()<.5?'#ffe27a':'#a86a10'; g.fillRect(cx+rr(-len,len)*.17,64+rr(-len,len)*.17,3,3); }
  };
  petals(64,17,58,7.5,'#f2ecdc','#d6c6a4','#e9a416');
  petals(192,6,56,23,'#ffd21c','#f08a00','#c87a08');
  petals(320,5,54,22,'#6248e0','#28127a','#a898f0');
  petals(448,13,58,10,'#ff6fa0','#c22868','#f2b01e');
  return cutTexture(c,[190,160,150]);
}
function woodTexture(base,lines){
  const [c,g]=canvas(256,256); g.fillStyle=base; g.fillRect(0,0,256,256);
  for(let i=0;i<900;i++){ const y=R()*256, x=R()*256;
    g.strokeStyle=R()<.55?`rgba(20,10,4,${rr(.15,.5)})`:`rgba(230,180,120,${rr(.06,.2)})`; g.lineWidth=rr(.6,2.6);
    g.beginPath(); g.moveTo(x,y); g.bezierCurveTo(x+25,y+rr(-3,3),x+55,y+rr(-3,3),x+rr(40,110),y+rr(-2,2)); g.stroke(); }
  for(let y=0;y<256;y+=lines){ g.fillStyle='rgba(10,5,2,.65)'; g.fillRect(0,y,256,3); }
  return colorTexture(c);
}
function shingleTexture(){
  const [c,g]=canvas(256,256); g.fillStyle='#2a1c14'; g.fillRect(0,0,256,256);
  for(let row=0;row<10;row++)for(let x=-20;x<256;){ const w=rr(14,30), l=rr(17,34);
    g.fillStyle=`hsl(${rr(12,28)},${rr(20,40)}%,${l}%)`; g.fillRect(x+1,row*25.6,w-2,24);
    g.fillStyle='rgba(0,0,0,.55)'; g.fillRect(x+1,row*25.6+21,w-2,4.6);
    if(R()<.12){ g.fillStyle='rgba(70,100,30,.55)'; g.fillRect(x+2,row*25.6+rr(8,18),w*rr(.4,.9),6); } x+=w; }
  return colorTexture(c);
}
function windowTexture(){
  const [c,g]=canvas(128,128);
  const gr=g.createRadialGradient(64,82,6,64,70,95); gr.addColorStop(0,'#fff0c4'); gr.addColorStop(.45,'#ffb04a'); gr.addColorStop(1,'#a4430c');
  g.fillStyle=gr; g.fillRect(0,0,128,128);
  g.fillStyle='rgba(120,35,10,.6)'; for(const s of [0,1]){ g.save(); if(s){g.translate(128,0);g.scale(-1,1);} g.beginPath(); g.moveTo(0,0); g.lineTo(46,0); g.quadraticCurveTo(30,60,8,128); g.lineTo(0,128); g.fill(); g.restore(); }
  g.fillStyle='#180b04'; g.fillRect(60,0,8,128); g.fillRect(0,60,128,7); g.lineWidth=12; g.strokeStyle='#180b04'; g.strokeRect(0,0,128,128);
  return colorTexture(c,false);
}
function flatTexture(css){ const [c,g]=canvas(4,4); g.fillStyle=css; g.fillRect(0,0,4,4); return colorTexture(c); }
/* ───────────── geometry builders ───────────── */
var Geo;
var norm;
/* spruce of unit height: rings of branch cards, shorter toward the top */
function spruceGeo(rings,perRing,segs,seed){
  const r=rng(seed), G=new Geo(), base=0.09;
  const sides=6;
  for(let i=0;i<=sides;i++){ const a=i/sides*Math.PI*2, cx=Math.cos(a), cz=Math.sin(a);
    G.v([cx*.020,-.02,cz*.020],[cx,0,cz],[-1,0],[.075,.045,.028],.7); G.v([cx*.002,.95,cz*.002],[cx,0,cz],[-1,0],[.06,.04,.025],.6); }
  for(let i=0;i<sides;i++){ const k=i*2; G.quad(k,k+2,k+3,k+1); }
  const card=(y,ang,len,droop,width,shade)=>{
    const ca=Math.cos(ang), sa=Math.sin(ang), start=G.a.length;
    for(let s=0;s<=segs;s++){
      const t=s/segs, rad=len*t, yy=y - droop*len*Math.sin(t*1.9) + len*.10*t*t, w=width*(1-.25*t);
      for(const side of [-1,1]){
        const x=ca*rad - sa*side*w*.5, z=sa*rad + ca*side*w*.5;
        const yv=yy - Math.abs(side)*w*(segs<2?.46:.28);
        G.v([x,yv,z], norm(ca*.8+(-sa)*side*.35, .65, sa*.8+ca*side*.35), [t, side<0?0:1], [shade,shade,shade], .28+.72*t);
      }
      // middle spine, lifted: makes the card a shallow tent instead of a flat sheet
      G.v([ca*rad,yy,sa*rad], norm(ca*.6,.8,sa*.6), [t,.5], [shade,shade,shade], .28+.72*t);
    }
    for(let s=0;s<segs;s++){ const k=start+s*3, m=k+3; G.quad(k,m,m+2,k+2); G.quad(k+2,m+2,m+1,k+1); }
  };
  for(let i=0;i<rings;i++){
    const t=i/(rings-1), y=base+(0.955-base)*t;
    const len=(0.235*Math.pow(1-t,.85)+0.030)*(0.85+r()*.3);
    const off=r()*6.28+i*2.4;
    for(let k=0;k<perRing;k++){
      const l=len*(.75+r()*.45);
      card(y+(r()-.5)*.022, off+k/perRing*6.283+(r()-.5)*.5, l, .30*(1-t*.7)+(r()-.5)*.12, l*(rings<18?1.05:.74), .72+r()*.38);
    }
  }
  // leader shoot
  for(let k=0;k<3;k++){ const a=k*2.09, ca=Math.cos(a)*.022, sa=Math.sin(a)*.022, s=G.a.length;
    G.v([-ca,.90,-sa],[ca,.5,sa],[0,0],[1,1,1],.9); G.v([-ca*.1,1.02,-sa*.1],[0,1,0],[1,0],[1,1,1],1);
    G.v([ca*.1,1.02,sa*.1],[0,1,0],[1,1],[1,1,1],1); G.v([ca,.90,sa],[ca,.5,sa],[0,1],[1,1,1],.9); G.quad(s,s+1,s+2,s+3); }
  return G.build();
}
/* grass tuft: many curved blades */
function tuftGeo(blades,hgt,spread,seed){
  const r=rng(seed), G=new Geo();
  for(let b=0;b<blades;b++){
    const a=r()*6.283, rad=Math.sqrt(r())*spread, bx=Math.cos(a)*rad, bz=Math.sin(a)*rad;
    const la=a+(r()-.5)*1.6, lean=.12+r()*.55, h=hgt*(.55+r()*.65), w=.0045+r()*.006;
    const lx=Math.cos(la), lz=Math.sin(la), sx=-lz, sz=lx, start=G.a.length, dry=r()<.22;
    const segs=3;
    for(let s=0;s<=segs;s++){
      const t=s/segs, out=lean*h*t*t, y=h*(t-.22*lean*t*t*t), ww=w*(1-t*.92);
      const base=dry?[.11,.07,.022]:[.014,.032,.005], tip=dry?[.46,.29,.07]:[.21,.24,.028];
      const col=base.map((v,i)=>lerp(v,tip[i],Math.pow(t,.9)));
      const n=norm(lx*.6,.55+.3*t,lz*.6);
      G.v([bx+lx*out-sx*ww,y,bz+lz*out-sz*ww],n,[-1,0],col,.25+.75*t);
      G.v([bx+lx*out+sx*ww,y,bz+lz*out+sz*ww],n,[-1,0],col,.25+.75*t);
    }
    for(let s=0;s<segs;s++){ const k=start+s*2; G.quad(k,k+1,k+3,k+2); }
  }
  return G.build();
}
/* flower clumps: thin stems plus petal cards from the atlas */
function flowerGeo(kind,seed){
  const r=rng(seed), G=new Geo();
  const head=(c,size,tiltx,tiltz,rot,col=[1,1,1])=>{
    const u0=kind*.25, n=norm(tiltx,1,tiltz);
    const t1=norm(Math.cos(rot),-(tiltx*Math.cos(rot)+tiltz*Math.sin(rot)),Math.sin(rot));
    const t2=norm(n[1]*t1[2]-n[2]*t1[1], n[2]*t1[0]-n[0]*t1[2], n[0]*t1[1]-n[1]*t1[0]);
    const s=G.a.length;
    for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const cup=size*.22;
      G.v([c[0]+(t1[0]*i+t2[0]*j)*size+n[0]*cup, c[1]+(t1[1]*i+t2[1]*j)*size+n[1]*cup, c[2]+(t1[2]*i+t2[2]*j)*size+n[2]*cup], n, [u0+(i+1)*.125,(j+1)*.5], col, 1);
    }
    const m=G.v(c,n,[u0+.125,.5],col,1);
    for(let k=0;k<4;k++) G.tri(m,s+k,s+(k+1)%4);
  };
  const stem=(x,z,tx,tz,h)=>{
    for(const [ax,az] of [[.004,0],[0,.004]]){
      const s=G.a.length;
      G.v([x-ax,0,z-az],[0,.4,1],[-1,0],[.04,.085,.012],.35); G.v([x+ax,0,z+az],[0,.4,1],[-1,0],[.04,.085,.012],.35);
      G.v([tx+ax*.5,h,tz+az*.5],[0,.4,1],[-1,0],[.12,.19,.025],.9); G.v([tx-ax*.5,h,tz-az*.5],[0,.4,1],[-1,0],[.12,.19,.025],.9);
      G.quad(s,s+1,s+2,s+3);
    }
  };
  const stems=kind===2?4:6;
  for(let i=0;i<stems;i++){
    const x=(r()-.5)*.3, z=(r()-.5)*.3, h=(kind===2?.55:.34)+r()*.24, tx=x+(r()-.5)*.14, tz=z+(r()-.5)*.14;
    stem(x,z,tx,tz,h);
    if(kind===2){ // lupine spike
      for(let k=0;k<14;k++){ const t=k/14, a=k*2.4, rad=.032*(1-t*.75);
        head([tx+Math.cos(a)*rad, h-.20+t*.27, tz+Math.sin(a)*rad], .030*(1-t*.55), Math.cos(a)*1.3, Math.sin(a)*1.3, r()*6, [1,1,1]); }
    } else head([tx,h,tz], (kind===1?.033:.042)*(.8+r()*.5), (r()-.5)*.9, (r()-.3)*.9, r()*6);
  }
  return G.build();
}
var V_PROXY;
var F_PROXY;
var proxyMat;
/* tiered ragged cone standing in for a spruce of unit height */
function treeProxyGeo(sides,tiers,seed){
  const r=rng(seed), G=new Geo();
  for(let k=0;k<tiers;k++){
    const t=k/tiers, y0=.07+t*.80, y1=Math.min(1.0,y0+(k===tiers-1?1.4:1.25)/tiers), rad=.225*Math.pow(1-t,.8)+.035;
    const apex=G.v([0,y1,0],[0,1,0],[-1,0],[.040,.085,.030],.9), s=G.a.length;
    for(let i=0;i<sides*2;i++){
      const a=(i+r()*.4)/(sides*2)*6.283, rr2=rad*(i&1?.55:1)*(.85+r()*.35), ca=Math.cos(a), sa=Math.sin(a);
      G.v([ca*rr2, y0-(i&1?0:.025), sa*rr2], norm(ca,.55,sa), [-1,0], [.026,.058,.022], i&1?.35:.75);
    }
    for(let i=0;i<sides*2;i++) G.tri(apex, s+(i+1)%(sides*2), s+i);
  }
  return G.build();
}
/* a sparse tuft of single-triangle blades */
function grassProxyGeo(blades,hgt,spread,seed){
  const r=rng(seed), G=new Geo();
  for(let b=0;b<blades;b++){
    const a=r()*6.283, rad=Math.sqrt(r())*spread, x=Math.cos(a)*rad, z=Math.sin(a)*rad, la=r()*6.283, lean=.1+r()*.3;
    const h=hgt*(.6+r()*.7), w=.022+r()*.014, lx=Math.cos(la), lz=Math.sin(la), dry=r()<.22;
    const base=dry?[.19,.12,.03]:[.055,.092,.012], tip=dry?[.46,.29,.07]:[.21,.24,.028];
    G.v([x+lz*w,0,z-lx*w],[0,1,0],[-1,0],base,.45); G.v([x-lz*w,0,z+lx*w],[0,1,0],[-1,0],base,.45);
    G.v([x+lx*lean*h,h,z+lz*lean*h],norm(lx*.4,.85,lz*.4),[-1,0],tip,1);
    const s=b*3; G.tri(s,s+1,s+2);
  }
  return G.build();
}
/* a few coloured diamonds where the flower heads are; colour comes per instance */
function flowerProxyGeo(){
  const G=new Geo(), heads=[[0,.44,0],[.11,.36,.07],[-.10,.50,-.05],[.03,.40,-.12]];
  for(const [x,y,z] of heads){ const s=G.a.length, k=.042;
    G.v([x-k,y,z],[0,1,0],[-1,0],[1,1,1],1); G.v([x,y+k*.5,z-k],[0,1,0],[-1,0],[1,1,1],1);
    G.v([x+k,y,z],[0,1,0],[-1,0],[1,1,1],1); G.v([x,y-k*.5,z+k],[0,1,0],[-1,0],[1,1,1],1); G.quad(s,s+1,s+2,s+3); }
  return G.build();
}
var scene;
var shadowScene;
var layer;
var L;
var _M,_q,_e,_s,_p,_c;
function shareGeo(geo){ const g=new THREE.BufferGeometry(); g.index=geo.index; for(const n in geo.attributes) g.setAttribute(n,geo.attributes[n]); return g; }
function makeInst(geo,material,capacity){
  const g=shareGeo(geo), m=new THREE.InstancedMesh(g,material,capacity);
  g.setAttribute('aSunI',new THREE.InstancedBufferAttribute(new Float32Array(capacity),1));
  m.setColorAt(0,_c.setRGB(1,1,1)); m.matrixAutoUpdate=false; m.boundingSphere=new THREE.Sphere();
  return m;
}
function fillInst(mesh,list){
  const sun=mesh.geometry.getAttribute('aSunI');
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9,z0=1e9,z1=-1e9, top=1;
  list.forEach((it,i)=>{
    _e.set(it.rx||0,it.ry||0,it.rz||0); _q.setFromEuler(_e); _s.set(it.sx??it.s,it.sy??it.s,it.sz??it.s); _p.set(it.x,it.y,it.z);
    mesh.setMatrixAt(i,_M.compose(_p,_q,_s)); const c=it.c||[1,1,1]; mesh.setColorAt(i,_c.setRGB(c[0],c[1],c[2]));
    sun.array[i]=it.sun??(it.sun=sunAt(it.x,it.z));
    x0=Math.min(x0,it.x); x1=Math.max(x1,it.x); y0=Math.min(y0,it.y); y1=Math.max(y1,it.y); z0=Math.min(z0,it.z); z1=Math.max(z1,it.z); top=Math.max(top,_s.y,_s.x);
  });
  mesh.count=list.length; mesh.instanceMatrix.needsUpdate=true; mesh.instanceColor.needsUpdate=true; sun.needsUpdate=true;
  mesh.boundingSphere.center.set((x0+x1)/2,(y0+y1)/2+top*.5,(z0+z1)/2);
  mesh.boundingSphere.radius=Math.hypot(x1-x0,y1-y0,z1-z0)/2+top*1.2;
}

GHV.push(async()=>{
/* ───────────── shared GLSL ───────────── */
G_COMMON=`
#ifndef SCREEN
#define SCREEN gl_FragCoord.xy
#endif
precision highp sampler2DShadow;
uniform sampler2D uNoise;
uniform sampler2DShadow uShadow;
uniform mat4 uShadowMat;
uniform vec3 uSun, uSunCol;
uniform vec3 uSH[9];
uniform float uTime, uClip;
uniform int uTaps;
uniform float uNight;
uniform sampler2DShadow uKShadow;
uniform mat4 uKMat;
uniform vec3 uLamp[4];

vec3 skyIrr(vec3 n){
  return max(vec3(0.), uSH[0]*0.886227 + uSH[1]*1.023328*n.y + uSH[2]*1.023328*n.z + uSH[3]*1.023328*n.x
    + uSH[4]*0.858086*n.x*n.y + uSH[5]*0.858086*n.y*n.z + uSH[6]*0.247708*(3.*n.z*n.z-1.)
    + uSH[7]*0.858086*n.x*n.z + uSH[8]*0.429043*(n.x*n.x-n.y*n.y));
}
/* the knight's own small, sharp shadow map, redrawn every frame */
float knightShadow(vec3 P, vec3 N){
  vec4 s = uKMat*vec4(P + N*0.025 + uSun*0.03, 1.);
  vec3 c = s.xyz/s.w;
  if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z<0.||c.z>1.) return 1.;
  float e=1.4/1024., r=0.;
  r+=texture(uKShadow,vec3(c.xy+vec2(e,e*.4),c.z-.001)); r+=texture(uKShadow,vec3(c.xy+vec2(-e,-e*.4),c.z-.001));
  if(uTaps<3) return r*.5;
  r+=texture(uKShadow,vec3(c.xy+vec2(-e*.4,e),c.z-.001)); r+=texture(uKShadow,vec3(c.xy+vec2(e*.4,-e),c.z-.001));
  return r*.25;
}
float shadowAt(vec3 P, vec3 N){
  vec4 s = uShadowMat*vec4(P + N*0.20 + uSun*0.28, 1.);
  vec3 c = s.xyz/s.w;
  if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return knightShadow(P,N);
  float a = fract(52.9829*fract(dot(SCREEN, vec2(.06711,.00584))))*6.2831;
  float r = 0.;
  int n = uTaps<3 ? 2 : 4;
  for(int i=0;i<4;i++){
    if(i>=n) break;
    float fi=float(i); float rad=sqrt((fi+.5)/float(n))*(n==2?2.6:4.2)/4096.;
    float t=a+fi*2.39996;
    r += texture(uShadow, vec3(c.xy+vec2(cos(t),sin(t))*rad, c.z-0.0006));
  }
  return min(r/float(n), knightShadow(P,N));
}
/* the warm lamps of the dock and windows spilling on what is near */
vec3 lampLight(vec3 P, vec3 N){
  vec3 s=vec3(0.);
  for(int i=0;i<4;i++){ vec3 d=uLamp[i]-P; float q=dot(d,d);
    if(q<90.) s += vec3(1.0,.42,.10)*max(dot(N,d*inversesqrt(q))*.8+.2,0.)*(1.6/(1.+q*.9))*(1.-q/90.); }
  return s*(1.+uNight*1.8);
}
/* aerial haze: nothing up close, warm toward the sun, blue far away */
vec3 haze(vec3 col, vec3 P, vec3 cam){
  vec3 d=P-cam; float dist=length(d); vec3 v=d/dist;
  float far=max(dist-95.,0.);
  float hf=mix(1., .42, smoothstep(0.,260.,P.y));
  float a=(1.-exp(-far*0.0015*hf))*0.86;
  float toSun=pow(max(dot(normalize(v.xz),normalize(uSun.xz)),0.),2.);
  vec3 blue=vec3(.245,.325,.50), warm=vec3(.92,.50,.27);
  vec3 hc=mix(blue, warm, clamp(toSun*.85 + .24*(1.-smoothstep(150.,600.,dist)),0.,1.));
  hc=mix(hc, vec3(.010,.018,.045), uNight);
  return mix(col,hc,a);
}
`;
G_SURFACE=`
/* rock, moss, grass, snow and wet stone, by height and steepness */
vec4 NZ(vec2 p){ return texture(uNoise,p); }
/* explicit gradients, so lookups stay correct inside branches; planes with no weight are not sampled */
vec3 dPx, dPy;
vec4 NG(vec2 p, vec2 dx, vec2 dy){ return textureGrad(uNoise,p,dx,dy); }
vec3 triBump(vec3 p, vec3 w, float s, out float h){
  vec3 g=vec3(0.); h=0.;
  if(w.x>0.){ vec4 a=NG(p.zy*s,dPx.zy*s,dPy.zy*s); h+=a.r*w.x; g+=vec3(0.,a.b-.5,a.g-.5)*w.x; }
  if(w.y>0.){ vec4 b=NG(p.xz*s,dPx.xz*s,dPy.xz*s); h+=b.r*w.y; g+=vec3(b.g-.5,0.,b.b-.5)*w.y; }
  if(w.z>0.){ vec4 c=NG(p.xy*s,dPx.xy*s,dPy.xy*s); h+=c.r*w.z; g+=vec3(c.g-.5,c.b-.5,0.)*w.z; }
  return g;
}
void surface(vec3 P, vec3 Ng, float isCliff, out vec3 alb, out vec3 N, out float gloss){
  dPx=dFdx(P); dPy=dFdy(P);
  vec3 w=pow(abs(Ng),vec3(4.)); w/=w.x+w.y+w.z;
  w=max(w-.03,0.); w/=w.x+w.y+w.z;
  float dist=length(P-cameraPosition);
  float fineK=1.-smoothstep(16.,26.,dist);   // third scale: only right around the knight
  float far=smoothstep(150.,260.,dist);      // the ~3 m scale hands over to the ~100 m one
  float h0=NG(P.xz*.0095,dPx.xz*.0095,dPy.xz*.0095).r, h1, h2=.5, h3=.5, hx;
  vec3 g0=vec3(0.), g2=vec3(0.), g3=vec3(0.);
  vec3 g1=triBump(P,w,0.061,h1);             // ~16 m, always
  if(far>0.) g0=triBump(P,w,0.0095,hx);
  if(far<1.) g2=triBump(P,w,0.33,h2);
  if(fineK>0.){ g3=triBump(P,w,1.9,h3); h3=mix(.5,h3,fineK); }
  h2=mix(h2,h1,far);
  float steep=1.-Ng.y + (h2-.5)*.22 + (h1-.5)*.20;
  float rk=smoothstep(.22,.36,steep);
  rk=max(rk, smoothstep(75.,120.,P.y+(h1-.5)*45.));
  rk=max(rk,isCliff);

  // rock with strata
  vec3 rock=vec3(0.);
  if(rk>0.){
    float strata=NG(vec2(P.y*0.045+h1*.35, P.x*0.004+h0*.3), vec2(dPx.y*.045,dPx.x*.004), vec2(dPy.y*.045,dPy.x*.004)).r;
    rock=mix(vec3(.060,.052,.048), vec3(.25,.195,.15), smoothstep(.30,.72,strata*.6+h2*.4));
    rock=mix(rock, vec3(.14,.14,.145), smoothstep(.45,.7,h1));
    rock*=.55+.9*h2; rock*=.65+.7*h3;
    float crack=smoothstep(.30,.42,NG(vec2((P.x+P.z)*.12+h2*.25, P.y*.035), vec2((dPx.x+dPx.z)*.12,dPx.y*.035), vec2((dPy.x+dPy.z)*.12,dPy.y*.035)).r);
    rock*=mix(.45,1.,crack);
  }

  // living ground
  vec3 grass=vec3(0.);
  if(rk<1.){
    grass=mix(vec3(.030,.052,.012), vec3(.150,.125,.028), smoothstep(.35,.68,h2*.55+h1*.45));
    grass*=.6+.8*h3;
    vec3 soil=vec3(.055,.036,.022)*(.6+.8*h3);
    grass=mix(grass,soil,smoothstep(.60,.72,h1*.5+h2*.5)*.8);
    // distant forest floor reads dark
    float woods=smoothstep(.40,.56,h0*.6+h1*.4)*(1.-smoothstep(62.,100.,P.y+h1*30.))*smoothstep(130.,240.,-P.z);
    grass=mix(grass, vec3(.014,.028,.018)*(.5+h2), woods);
  }
  alb=mix(grass,rock,rk);
  // moss on cliff ledges and damp feet of rocks
  vec3 moss=mix(vec3(.020,.042,.012), vec3(.085,.100,.022), h3);
  if(rk>0. && P.y<90.){
    float ledge=smoothstep(.34,.75,Ng.y+(h2-.5)*.5);
    alb=mix(alb,moss, ledge*rk*(1.-smoothstep(55.,90.,P.y))*smoothstep(.40,.58,h1+ (h3-.5)*.3));
  }
  if(isCliff>.5) alb=mix(alb,moss*.8,smoothstep(.55,.66,h1*.6+h2*.4)*.75);

  vec3 bump=g0*(2.2*far) + g1*(1.5*rk+.25) + g2*((1.2*rk+.45)*(1.-far)) + g3*((.55+.4*rk)*fineK);
  N=normalize(Ng - (bump-Ng*dot(bump,Ng)));
  gloss=0.;

  // snow: only high, and only where it can lie
  if(P.y>35.){
    float hi=smoothstep(82.,112.,P.y+(h0-.5)*60.+(h1-.5)*30.);
    float flatK=smoothstep(.54,.70, Ng.y+(h1-.5)*.34+(h2-.5)*.22 + smoothstep(150.,240.,P.y)*.07);
    float snow=hi*flatK*(1.-isCliff);
    alb=mix(alb, vec3(.80,.81,.84), snow);
    N=normalize(mix(N, normalize(Ng-(g1*.5+g2*.3)), snow));
  }

  // waterline: wet dark stones, pebbles
  if(P.y<1.3){
    float wl=1.-smoothstep(.15,.75+(h2-.5)*.9,P.y);
    if(wl>0.){
      vec4 pb=NG(P.xz*.55,dPx.xz*.55,dPy.xz*.55);
      vec3 stone=mix(vec3(.018,.017,.016), vec3(.11,.095,.078), smoothstep(.3,.8,pb.a))*(.6+.8*h3);
      alb=mix(alb,stone,wl); gloss=wl*(1.-smoothstep(.0,.6,P.y));
      N=normalize(mix(N, normalize(Ng-(vec3(pb.g-.5,0.,pb.b-.5)*3.)), wl*.8));
    }
  }
}
`;
/* ───────────── distance LOD in the shaders ─────────────
   Every instanced layer is visible between uIn and uOut metres from the knight. Neighbouring layers
   share one screen-space dither, so one dissolves into the next with no pop and no sorting. */
G_LODV=`
uniform vec3 uFocus; uniform float uIn, uOut, uBand;
varying vec2 vLod;
bool lodCull(vec3 root){
  float d=length(root.xz-uFocus.xz);
  vLod=vec2(smoothstep(uIn-uBand,uIn,d), smoothstep(uOut-uBand,uOut,d));
  return vLod.x<=0. || vLod.y>=1.;
}`;
G_LODF=`
varying vec2 vLod;
void lodClip(){
  float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  if(n>=vLod.x || n<vLod.y) discard;
}`;
lodU=(bandv=6)=>({uIn:{value:-1e5},uOut:{value:1e6},uBand:{value:bandv}});
setRange=(m,a,b)=>{ m.uniforms.uIn.value=a; m.uniforms.uOut.value=b; };
/* ───────────── renderer and shared uniforms ───────────── */
renderer=new THREE.WebGLRenderer({antialias:false, powerPreference:'high-performance'});
;renderer.domElement.id='view';
;document.body.appendChild(renderer.domElement);
;renderer.outputColorSpace=THREE.LinearSRGBColorSpace;
// the last pass does ACES + sRGB itself
noiseTex=makeNoiseTexture();
depthRT=(n)=>{ const rt=new THREE.WebGLRenderTarget(n,n); const d=new THREE.DepthTexture(n,n,THREE.UnsignedIntType);
  d.compareFunction=THREE.LessEqualCompare; d.minFilter=d.magFilter=THREE.LinearFilter; rt.depthTexture=d; return rt; };
shadowRT=depthRT(2048);
knightRT=depthRT(1024);
U={
  uNoise:{value:noiseTex}, uShadow:{value:shadowRT.depthTexture}, uShadowMat:{value:new THREE.Matrix4()},
  uSun:{value:SUN}, uSunCol:{value:new THREE.Vector3(5.6,3.25,1.55)}, uSH:{value:skySH()},
  uTime:{value:0}, uClip:{value:0}, uTaps:{value:4}, uNight:{value:0}, uFocus:{value:new THREE.Vector3()},
  uKShadow:{value:knightRT.depthTexture}, uKMat:{value:new THREE.Matrix4()},
  uLamp:{value:[0,1,2,3].map(()=>new THREE.Vector3(0,-100,0))}
};
mat=(vertexShader,fragmentShader,extra={},opts={})=>new THREE.ShaderMaterial({uniforms:{...U,...extra},vertexShader,fragmentShader,...opts});
/* ground + cliff */
V_GROUND=`
attribute float aSun; varying vec3 vP,vN; varying float vSun;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vSun=aSun;
  gl_Position=projectionMatrix*viewMatrix*w; }`;
groundMat=(isCliff)=>mat(V_GROUND, G_COMMON+G_SURFACE+`
varying vec3 vP,vN; varying float vSun;
void main(){
  if(uClip>.5 && vP.y<-.05) discard;
  vec3 alb,N; float gloss; vec3 Ng=normalize(vN);
  surface(vP,Ng,${isCliff?'1.':'0.'},alb,N,gloss);
  float sh=min(shadowAt(vP,Ng), vSun);
  float ndl=max(dot(N,uSun),0.);
  float ao=${isCliff?'mix(.45,1.,smoothstep(-.5,7.,vP.y))*(.8+.2*NZ(vP.xy*.11).r)':'.85+.15*Ng.y'};
  vec3 c=alb*(uSunCol*ndl*sh + skyIrr(N)*ao + lampLight(vP,N));
  if(gloss>0.){ vec3 V=normalize(cameraPosition-vP); c+=gloss*(uSunCol*sh*pow(max(dot(N,normalize(V+uSun)),0.),60.)*.35 + skyIrr(reflect(-V,N))*.035); }
  gl_FragColor=vec4(haze(c,vP,cameraPosition),0.);
}`,{}, {side:isCliff?THREE.DoubleSide:THREE.FrontSide});
/* foliage: needles, grass blades, leaves and petals, lit from behind */
V_FOL=G_LODV+`
attribute vec3 color; attribute float aAO;
#ifdef USE_INSTANCING
attribute float aSunI;
#endif
uniform float uTime, uWind;
centroid varying vec3 vP,vN,vC; centroid varying vec2 vUv; centroid varying float vAO,vSun;
void main(){
  vec4 p=vec4(position,1.); vec3 n=normal; vC=color; vSun=1.; vec3 root=vec3(0.);
  #ifdef USE_INSTANCING
    root=instanceMatrix[3].xyz; p=instanceMatrix*p; n=normalize(mat3(instanceMatrix)*n); vSun=aSunI;
    #ifdef USE_INSTANCING_COLOR
      vC*=instanceColor;
    #endif
  #endif
  if(lodCull(root)){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec4 w=modelMatrix*p;
  float k=uWind*position.y*position.y;
  float gust=sin(uTime*1.7+w.x*.45+w.z*.3)+.5*sin(uTime*3.1+w.x*1.3-w.z*.9);
  w.x+=gust*k; w.z+=gust*k*.45;
  vP=w.xyz; vN=n; vUv=uv; vAO=aAO;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
F_FOL=G_COMMON+G_LODF+`
uniform sampler2D uMap; uniform float uAlphaBoost, uTrans, uFaceN;
centroid varying vec3 vP,vN,vC; centroid varying vec2 vUv; centroid varying float vAO,vSun;
void main(){
  if(uClip>.5 && vP.y<-.05) discard;
  lodClip();
  vec3 alb=vC;
  if(vUv.x>=0.){
    vec4 t=texture(uMap,vUv);
    vec2 px=vUv*vec2(textureSize(uMap,0));
    float lod=max(0.,.5*log2(max(dot(dFdx(px),dFdx(px)),dot(dFdy(px),dFdy(px)))));
    if(t.a*(1.+lod*uAlphaBoost)<.42) discard;
    alb*=t.rgb;
  }
  vec3 N=normalize(vN);
  vec3 V=normalize(cameraPosition-vP);
  if(uFaceN>.5 && !gl_FrontFacing) N=-N;
  float sh=min(shadowAt(vP,uSun),vSun);
  float ndl=max((dot(N,uSun)+.25)/1.25,0.);
  vec3 c=alb*(uSunCol*ndl*sh*mix(.55,1.,vAO) + skyIrr(normalize(N+vec3(0.,.5,0.)))*vAO + lampLight(vP,N));
  // light coming through from the back side, a little yellower than the leaf
  float back=max(dot(-N,uSun),0.)*.65+.35;
  float thru=.20+1.6*pow(max(dot(-V,uSun),0.),3.)+.5*max(dot(-V,uSun)*.5+.5,0.);
  c+=alb*vec3(1.55,1.20,.38)*uSunCol*uTrans*back*thru*sh*vAO;
  gl_FragColor=vec4(haze(c,vP,cameraPosition),0.);
}`;
V_DEPTH=`
#ifdef USE_INSTANCING
#endif
varying vec2 vUv;
void main(){ vec4 p=vec4(position,1.);
  #ifdef USE_INSTANCING
  p=instanceMatrix*p;
  #endif
  vUv=uv; gl_Position=projectionMatrix*viewMatrix*modelMatrix*p; }`;
depthPlain=new THREE.ShaderMaterial({vertexShader:V_DEPTH, fragmentShader:`void main(){ gl_FragColor=vec4(1.); }`, side:THREE.DoubleSide});
depthCut=(map)=>new THREE.ShaderMaterial({uniforms:{uMap:{value:map}},vertexShader:V_DEPTH,
  fragmentShader:`uniform sampler2D uMap; varying vec2 vUv; void main(){ if(vUv.x>=0. && texture(uMap,vUv).a<.3) discard; gl_FragColor=vec4(1.); }`, side:THREE.DoubleSide});
/* solid props: stones, logs, planks, shingles */
V_PROP=G_LODV+`
varying vec3 vP,vN,vC; varying vec2 vUv; varying float vSun;
#ifdef USE_INSTANCING
attribute float aSunI;
#endif
void main(){ vec4 p=vec4(position,1.); vec3 n=normal; vC=vec3(1.); vSun=1.; vLod=vec2(1.,0.);
  #ifdef USE_INSTANCING
  if(lodCull(instanceMatrix[3].xyz)){ gl_Position=vec4(2.,2.,2.,1.); return; }
  p=instanceMatrix*p; n=mat3(instanceMatrix)*n; vSun=aSunI;
    #ifdef USE_INSTANCING_COLOR
    vC=instanceColor;
    #endif
  #endif
  vec4 w=modelMatrix*p; vP=w.xyz; vN=normalize(mat3(modelMatrix)*n); vUv=uv; gl_Position=projectionMatrix*viewMatrix*w; }`;
propMat=(map,color=0xffffff,stone=false,band=6)=>mat(V_PROP,G_COMMON+G_LODF+`
uniform sampler2D uMap; uniform vec3 uColor;
varying vec3 vP,vN,vC; varying vec2 vUv; varying float vSun;
void main(){
  if(uClip>.5 && vP.y<-.05) discard;
  lodClip();
  vec3 N=normalize(vN);
  ${stone?`
  vec3 w=pow(abs(N),vec3(3.)); w/=w.x+w.y+w.z;
  vec4 a=texture(uNoise,vP.zy*.7), b=texture(uNoise,vP.xz*.7), c0=texture(uNoise,vP.xy*.7);
  float h=a.r*w.x+b.r*w.y+c0.r*w.z, g=texture(uNoise,vP.xz*2.3+vP.y).a;
  vec3 alb=mix(vec3(.035,.032,.03),vec3(.23,.195,.155),smoothstep(.3,.75,h*.7+g*.3))*vC;
  alb=mix(alb,vec3(.035,.055,.014),smoothstep(.55,.66,b.r)*smoothstep(.4,.9,N.y));
  float wet=1.-smoothstep(.02,.22,vP.y); alb*=1.-.65*wet;
  N=normalize(N-vec3(b.g-.5,0.,b.b-.5)*2.2);
  `:`vec3 alb=texture(uMap,vUv).rgb*uColor*vC;`}
  float sh=min(shadowAt(vP,N),vSun);
  vec3 c=alb*(uSunCol*max(dot(N,uSun),0.)*sh + skyIrr(N) + lampLight(vP,N));
  ${stone?`vec3 V=normalize(cameraPosition-vP); c+=wet*uSunCol*sh*pow(max(dot(N,normalize(V+uSun)),0.),50.)*.2;`:''}
  gl_FragColor=vec4(haze(c,vP,cameraPosition),0.);
}`,{uMap:{value:map},uColor:{value:new THREE.Color(color)},...lodU(band)});
/* glowing things: alpha = 1 marks them for bloom */
glowMat=(map,color,power)=>mat(V_PROP,`
uniform sampler2D uMap; uniform vec3 uColor; uniform float uPow, uClip;
varying vec3 vP,vN,vC; varying vec2 vUv; varying float vSun;
void main(){ if(uClip>.5 && vP.y<-.05) discard;
  vec3 t=texture(uMap,vUv).rgb; gl_FragColor=vec4(t*uColor*uPow, smoothstep(.15,.5,t.r)); }`,
  {uMap:{value:map},uColor:{value:new THREE.Color(color)},uPow:{value:power},...lodU()});
Geo=class Geo{
  constructor(){ this.p=[];this.n=[];this.u=[];this.c=[];this.a=[];this.i=[]; }
  v(p,n,u,c,a){ this.p.push(...p); this.n.push(...n); this.u.push(...u); this.c.push(...c); this.a.push(a); return this.a.length-1; }
  tri(a,b,c){ this.i.push(a,b,c); }
  quad(a,b,c,d){ this.i.push(a,b,c, a,c,d); }
  build(){ const g=new THREE.BufferGeometry(), f=(n,d,s)=>g.setAttribute(n,new THREE.Float32BufferAttribute(d,s));
    f('position',this.p,3); f('normal',this.n,3); f('uv',this.u,2); f('color',this.c,3); f('aAO',this.a,1); g.setIndex(this.i); return g; }
};
norm=(x,y,z)=>{const l=Math.hypot(x,y,z)||1;return [x/l,y/l,z/l];};
/* cheap far shapes: a handful of triangles, lit once per vertex, no wind, no texture, no backlight maths */
V_PROXY='#define SCREEN vec2(0.)\n'+G_COMMON+G_LODV+`
attribute vec3 color; attribute float aAO;
#ifdef USE_INSTANCING
attribute float aSunI;
#endif
uniform float uBoost;
varying vec3 vCol; varying float vY;
float tap(vec3 P){ vec4 s=uShadowMat*vec4(P+uSun*.5,1.); vec3 c=s.xyz/s.w;
  if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.; return texture(uShadow,vec3(c.xy,c.z-.001)); }
void main(){
  vec4 p=vec4(position,1.); vec3 n=normal; vec3 col=color; float sun=1.; vec3 root=vec3(0.);
  #ifdef USE_INSTANCING
    root=instanceMatrix[3].xyz; p=instanceMatrix*p; n=normalize(mat3(instanceMatrix)*n); sun=aSunI;
    #ifdef USE_INSTANCING_COLOR
      col*=instanceColor;
    #endif
  #endif
  vec4 w=modelMatrix*p;
  if(lodCull(root)){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float sh=min(tap(w.xyz),sun);
  float ndl=max((dot(n,uSun)+.3)/1.3,0.);
  vec3 c=col*(uSunCol*ndl*sh*mix(.55,1.,aAO) + skyIrr(normalize(n+vec3(0.,.5,0.)))*aAO)*uBoost;
  vCol=haze(c,w.xyz,cameraPosition); vY=w.y;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
F_PROXY=`uniform float uClip; varying vec3 vCol; varying float vY;`+G_LODF+`
void main(){ if(uClip>.5 && vY<-.05) discard; lodClip(); gl_FragColor=vec4(vCol,0.); }`;
proxyMat=(boost=1,bandv=6)=>mat(V_PROXY,F_PROXY,{uBoost:{value:boost},...lodU(bandv)},{side:THREE.DoubleSide});
/* ───────────── scene and its layers ───────────── */
scene=new THREE.Scene();
shadowScene=new THREE.Scene();
// only what casts the baked shadow
layer=()=>{ const g=new THREE.Group(); scene.add(g); return g; };
L={tree0:layer(),tree1:layer(),tree2:layer(),grass0:layer(),grass1:layer(),fl0:layer(),fl1:layer(),st0:layer(),st1:layer(),st2:layer()};
;scene.add(terrainGroup);
;for(const [o,n] of [['grass0',-5],['fl0',-5],['st0',-4],['tree0',-4],['tree1',-3],['st1',-3],['grass1',-2],['fl1',-2],['tree2',-1],['st2',-1]]) L[o].renderOrder=n;
_M=new THREE.Matrix4();
_q=new THREE.Quaternion();
_e=new THREE.Euler();
_s=new THREE.Vector3();
_p=new THREE.Vector3();
_c=new THREE.Color();
});
