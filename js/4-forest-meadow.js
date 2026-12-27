'use strict';
/* fixed placements (trees, stones): grouped in cells, a mesh per cell and per level, made when first needed */
var StaticLayer;
/* endless ground cover: cells are grown around the knight and recycled when left behind */
var ScatterLayer;
var hash2;
var segDist;
var sunH;
function treeAllowed(x,z){
  const y=rawHeight(x,z);
  if(y<0.45 || lakeSDF(x,z)<2.2) return false;                                    // never in the water
  if(x>CL0-2&&x<CL1+2){ const dc=z-cliffZ(x); if(cliffTop(x)>2.0 && dc>-11 && dc<8) return false; }   // never on the wall
  if(Math.hypot(x-CABIN.x,z-CABIN.z)<8.5) return false;
  if(segDist(x,z,CABIN.x,CABIN.z, CABIN.x+SUN.x/sunH*34, CABIN.z+SUN.z/sunH*34)<6) return false; // sun reaches the cabin
  if(segDist(x,z,0,7,CABIN.x+1,CABIN.z)<5.5 || segDist(x,z,0,7,-12,-42)<5) return false;          // clear view
  if(z>-24 && Math.abs(x)<30) return false;
  if(z>-4 && Math.abs(x)<48) return false;
  if(z>-46 && x<-20 && x>-62 && z<-14 && R()<.7) return false;
  return slopeFn(rawHeight,x,z,1.5)<0.85;
}
var allTrees;
function plant(x,z,h){
  const y=Math.min(rawHeight(x,z),rawHeight(x+.5,z),rawHeight(x-.5,z),rawHeight(x,z+.5),rawHeight(x,z-.5))-0.2;
  const w=h*rr(.82,1.14), tint=rr(.55,1.2), warm=rr(-.08,.34);
  allTrees.push({x,y,z,sx:w,sy:h,sz:w,ry:rr(0,6.28),rx:rr(-.025,.025),rz:rr(-.025,.025),c:[tint*(1+warm),tint,tint*(1-warm*.6)],v:R()*6|0});
}
function scatter(x0,x1,z0,z1,step,fn){
  for(let z=z0;z<z1;z+=step) for(let x=x0;x<x1;x+=step) fn(x+rr(-.45,.45)*step, z+rr(-.45,.45)*step);
}
async function growForest(){
  scatter(-95,100,-185,-4,3.9,(x,z)=>{                      // shores
    if(!treeAllowed(x,z)) return;
    const d=lakeSDF(x,z), clump=fbm(x*.045+5,z*.045);
    if(clump<-.02 && d>4) return;
    plant(x,z, (R()<.12?rr(13,18):rr(4.5,12))*(1+clump*.9)*(d<6?.72:1)*(z>-40?.8:1));
  });
  await tick();
  const slopes=(x,z)=>{                                     // wooded slopes further off
    if(!treeAllowed(x,z)) return;
    const y=rawHeight(x,z); if(y>70+fbm(x*.03,z*.03)*45) return;
    if(fbm(x*.022,z*.022)<-.04) return;
    plant(x,z,rr(7,13));
  };
  scatter(-330,340,-430,-20,6.6,(x,z)=>{ if(!(x>-95&&x<100&&z>-185)) slopes(x,z); });
  await tick();
  scatter(-260,260,-20,230,8.5,(x,z)=>{ if(Math.abs(x)>48||z>90) slopes(x,z); });   // behind us too, now that one can turn round
}
var branchTex;
var treeMat0;
var treeMat1;
var treeMat2;
var treeDepth;
var geoTree0,geoTree1,geoTree2;
var grassMat;
var grassFarMat;
var tufts;
var atlas;
var flowerMat;
var flowerFarMat;
var FLOWER_COL;
var fgeos;
var inCabin;
function coverAt(x,z){          // may anything grow here, and how thickly
  if(x>CL0-1&&x<CL1+1){ const dc=z-cliffZ(x); if(cliffTop(x)>2&&dc>-11&&dc<4) return 0; }
  if(inCabin(x,z)) return 0;
  const meadow=(1-smooth(26,44,Math.abs(x)))*smooth(-20,-10,z);
  return lerp(.45,1,meadow);
}
function genGrass(spacing,far){
  return (x0,z0,size,seed)=>{
    const r=rng(seed), lists=far?[[]]:[[],[],[],[]], n=Math.round(size/spacing), st=size/n;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const x=x0+(i+.1+r()*.8)*st, z=z0+(j+.1+r()*.8)*st, keep=r(), a=r(), b=r(), c=r(), d=r();
      const dens=coverAt(x,z); if(keep>dens) continue;
      if(lakeSDF(x,z)<.15) continue;
      const y=groundH(x,z); if(y<0.16||y>26||slopeFn(groundH,x,z,.6)>.8) continue;
      const patch=fbm(x*.16,z*.16), v=.72+a*.56, dry=smooth(-.12,.25,patch), s=(.86+b*.5)*(dens<.9?1.2:1);
      const p2=fbm(x*.21+9,z*.21), k=far?0:(p2>.12?2: p2<-.1?3: (c<.55?0:1));
      lists[k].push({x,y:y-.02,z,ry:d*6.28,rx:(a-.5)*.16,rz:(b-.5)*.16,sx:s,sy:s*(.8+c*.45),sz:s,
        c:[v*lerp(.8,1.45,dry),v*lerp(.95,1.08,dry),v*lerp(1,.75,dry)]});
    }
    return lists;
  };
}
function genFlowers(far){
  return (x0,z0,size,seed)=>{
    const r=rng(seed^0x5bd1e995), lists=far?[[]]:[[],[],[],[]], n=Math.round(size*size*2.6);
    for(let i=0;i<n;i++){
      const x=x0+r()*size, z=z0+r()*size, a0=r(), a1=r(), a2=r(), a3=r();
      const meadow=(1-smooth(20,30,Math.abs(x)))*smooth(-14,-8,z)*(1-smooth(26,44,z));
      if(a0>lerp(.06,1,meadow) || coverAt(x,z)===0) continue;
      if(!(fbm(x*.24,z*.24+3)>-.02 || a1<.12)) continue;
      if(lakeSDF(x,z)<.8) continue; const y=groundH(x,z); if(y<.3||y>22) continue;
      const a=fbm(x*.13+31,z*.13), b=fbm(x*.13,z*.13+57);
      let k = a>.08?1 : b>.10?2 : a<-.10?3 : 0;
      if(a2<.18) k=a3*4|0;
      const s=.7+a2*.38, v=.85+a3*.3, col=FLOWER_COL[k];
      if(far) lists[0].push({x,y:y-.01,z,ry:a3*6.28,s,sx:s,sy:s*(k===2?1.4:1),sz:s,c:[col[0]*v,col[1]*v,col[2]*v]});
      else lists[k].push({x,y:y-.01,z,ry:a3*6.28,s,c:[v,v*(.92+a1*.14),v]});
    }
    return lists;
  };
}
var grassNear,grassFar,flowersNear,flowersFar;
function makeCover(){
  for(const l of [grassNear,grassFar,flowersNear,flowersFar]) l?.reset();
  const s=Q.grassStep;
  grassNear=new ScatterLayer({geos:tufts,material:grassMat,cell:8,capacity:Math.ceil((8/s)**2),group:L.grass0,gen:genGrass(s,false)});
  grassFar=new ScatterLayer({geos:[grassProxyGeo(9,.40,.30,5)],material:grassFarMat,cell:16,capacity:Math.ceil((16/.66)**2),group:L.grass1,gen:genGrass(.66,true)});
  flowersNear=new ScatterLayer({geos:fgeos,material:flowerMat,cell:10,capacity:230,group:L.fl0,gen:genFlowers(false)});
  flowersFar=new ScatterLayer({geos:[flowerProxyGeo()],material:flowerFarMat,cell:16,capacity:520,group:L.fl1,gen:genFlowers(true)});
}
var stones;
function placeStones(){
  let n=0;
  const stone=(x,z,s,sink=.28)=>{
    const y=rawHeight(x,z); const v=rr(.7,1.25);
    stones.push({x,y:y+s*(.12-sink*.3),z,ry:rr(0,6.28),rx:rr(-.3,.3),rz:rr(-.3,.3),sx:s*rr(.8,1.3),sy:s*rr(.7,1.1),sz:s*rr(.8,1.2),s,c:[v*1.05,v,v*.95],v:R()*3|0}); n++;
  };
  for(let i=0;i<14000&&n<1700;i++){
    const x=rr(-55,60), z=rr(-132,4), d=lakeSDF(x,z);
    if(d>-1.2&&d<1.1) stone(x,z, Math.pow(R(),2.2)*.55+.07);
  }
  for(let i=0;i<260;i++){ const x=rr(-18,18), z=rr(-10,8); if(lakeSDF(x,z)>0&&Math.hypot(x,z-7)>2.5) stone(x,z,Math.pow(R(),3)*.34+.05,.6); }
  for(let i=0;i<170;i++){ const x=rr(CL0+2,CL1-6), z=cliffZ(x)+rr(1.5,6); const s=Math.pow(R(),2)*1.7+.25;
    const v=rr(.6,1); stones.push({x,y:Math.max(rawHeight(x,z)+s*.3,-s*.18),z,ry:rr(0,6),rx:rr(-.4,.4),s,c:[v,v,v],v:R()*3|0}); }
}
function stoneGeoD(seed,detail){
  const g=new THREE.IcosahedronGeometry(1,detail), p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const k=1+fbm(x*1.4+seed,y*1.4+z*.9)*.75 + noise(z*3+seed,x*3+y*2)*.14;
    p.setXYZ(i,x*k*1.15,y*k*.62,z*k);
  }
  g.computeVertexNormals(); return g;
}
var rockMat0,rockMat1,rockMat2;
var staticLayers;
function makeStatic(){
  const add=(items,o)=>staticLayers.push(new StaticLayer(items,o));
  add(allTrees,{geos:geoTree0,material:treeMat0,cell:24,group:L.tree0});
  add(allTrees,{geos:geoTree1,material:treeMat1,cell:40,group:L.tree1});
  add(allTrees,{geos:geoTree2,material:treeMat2,cell:128,group:L.tree2});
  add(stones,{geos:[0,1,2].map(i=>stoneGeoD(i*7.1+1,3)),material:rockMat0,cell:20,group:L.st0});
  add(stones,{geos:[0,1,2].map(i=>stoneGeoD(i*7.1+1,1)),material:rockMat1,cell:40,group:L.st1});
  add(stones.filter(s=>s.s>.3),{geos:[stoneGeoD(1,0)],material:rockMat2,cell:96,group:L.st2});
}
function applyRanges(){
  setRange(treeMat0,-1e5,Q.tree0); setRange(treeMat1,Q.tree0,Q.tree1); setRange(treeMat2,Q.tree1,1e5);
  setRange(grassMat,-1e5,Q.grass0); setRange(grassFarMat,Q.grass0,Q.grass1);
  setRange(flowerMat,-1e5,Q.fl0); setRange(flowerFarMat,Q.fl0,Q.fl1);
  setRange(rockMat0,-1e5,Q.st0); setRange(rockMat1,Q.st0,Q.st1); setRange(rockMat2,Q.st1,420);
}
var wildTiles,wildSolid,WT;
function wildForest(fx,fz){
  if(!staticLayers.length) return false;
  const R0=520, n=Math.ceil(R0/WT), ci=Math.floor(fx/WT), cj=Math.floor(fz/WT);
  let best=null, bd=1e9;
  for(let j=cj-n;j<=cj+n;j++)for(let i=ci-n;i<=ci+n;i++){
    if(i*WT>-330&&(i+1)*WT<340&&j*WT>-430&&(j+1)*WT<230) continue;       // the valley keeps its own forest
    const d=Math.hypot((i+.5)*WT-fx,(j+.5)*WT-fz), k=i+','+j;
    if(d<R0&&d<bd&&!wildTiles.has(k)){ best=[i,j,k]; bd=d; }
  }
  for(const k of wildTiles.keys()){ const [i,j]=k.split(',').map(Number);
    if(Math.hypot((i+.5)*WT-fx,(j+.5)*WT-fz)>R0+220){ for(const s of staticLayers) s.dropTag(k); wildTiles.delete(k); } }
  if(!best) return false;
  const [i,j,key]=best, r=rng(hash2(i,j)), rnd=(a,b)=>a+r()*(b-a), trees=[], rocks=[], solid=!wildSolid.has(key);
  for(let z=j*WT;z<(j+1)*WT;z+=9) for(let x=i*WT;x<(i+1)*WT;x+=9){
    const px=x+rnd(-4,4), pz=z+rnd(-4,4);
    if(px>-330&&px<340&&pz>-430&&pz<230) continue;
    if(fbm(px*.018,pz*.018)<.02||pz<-430||!treeAllowed(px,pz)) continue;
    const y=rawHeight(px,pz); if(y>70) continue;
    const h=rnd(6,14), w=h*rnd(.82,1.14), tint=rnd(.55,1.2), warm=rnd(-.08,.34);
    trees.push({x:px,y:y-.35,z:pz,sx:w,sy:h,sz:w,ry:rnd(0,6.28),rx:rnd(-.025,.025),rz:rnd(-.025,.025),c:[tint*(1+warm),tint,tint*(1-warm*.6)],v:r()*6|0});
    if(solid) addSolid(px,pz,.10+h*.018);
  }
  for(let q=0;q<14;q++){ const x=(i+r())*WT, z=(j+r())*WT; if(lakeSDF(x,z)<1||z<-215) continue;
    const s=r()*r()*1.4+.15, v=rnd(.7,1.2), y=rawHeight(x,z)-s*.05;
    rocks.push({x,y,z,ry:rnd(0,6.28),rx:rnd(-.3,.3),rz:rnd(-.3,.3),sx:s,sy:s*.85,sz:s,s,c:[v*1.05,v,v*.95],v:r()*3|0});
    if(solid&&s>.6) addSolid(x,z,s*.8,y+s*.55); }
  wildSolid.add(key); wildTiles.set(key,1);
  [trees,trees,trees,rocks,rocks,rocks.filter(o=>o.s>.3)].forEach((list,k)=>staticLayers[k].addTag(list,key));
  return true;
}
function updateLayers(fx,fz,builds){
  const a={n:builds}, b={n:builds};
  if(wildForest(fx,fz)) a.n--;
  for(const s of staticLayers) s.update(fx,fz,a);
  for(const s of [grassNear,flowersNear,grassFar,flowersFar]) s.update(fx,fz,b);
  return a.n<=0||b.n<=0;                    // true: there is more to build
}
var stream;
function streamWorld(x,z,builds,budget){
  stream.tAge++; stream.lAge++;
  let ran=false;
  if(queue.length||stream.tAge>=30||(x-stream.tx)**2+(z-stream.tz)**2>2.25){
    updateTerrain(x,z,budget); stream.tx=x; stream.tz=z; stream.tAge=0; ran=true;
  }
  // never both a full terrain pass and a full layer pass in one frame, unless layers are overdue
  if((!ran||stream.lAge>8) && (stream.pending||stream.lAge>=33||(x-stream.lx)**2+(z-stream.lz)**2>2.25)){
    stream.pending=updateLayers(x,z,stream.rebuild>0?4:builds); stream.lx=x; stream.lz=z; stream.lAge=0;
    if(stream.rebuild>0) stream.rebuild--;
  }
}
/* the cliff: a light mesh from afar, the detailed one up close */
function buildCliff(U=260, V=120, C=14){
  const pos=[], idx=[];
  for(let j=0;j<=V+C;j++)for(let i=0;i<=U;i++){
    const x=CL0+(CL1-CL0)*i/U, top=Math.max(cliffTop(x),-1);
    if(j<=V){ const y=-2.5+(top+2.5)*j/V; pos.push(x,y,cliffFace(x,y)); }
    else{
      const t=(j-V)/C, z0=cliffFace(x,top), z1=cliffZ(x)-10.5, z=lerp(z0,z1,t);
      const back=rawHeight(x,z1)-0.6;
      const y=lerp(top,back,smooth(0,1,t)) + (fbm(x*0.4,z*0.4)*1.4+0.5)*Math.sin(t*Math.PI)*cliffEnv(x);
      pos.push(x,y,z);
    }
  }
  for(let j=0;j<V+C;j++)for(let i=0;i<U;i++){ const a=j*(U+1)+i,b=a+1,c=a+U+1,d=c+1; idx.push(a,b,c,b,d,c); }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('aSun',new THREE.BufferAttribute(new Float32Array(pos.length/3).fill(1),1));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
var cliffMat;
var cliffHi,cliffLo;
var logTex,plankTex,shingles,winTex;
var logMat,endMat,plankMat,roofMat;
var darkMat,trimMat,stoneWall;
var winMat,lampGlass;
function mesh(parent,geo,m,x,y,z,rx=0,ry=0,rz=0){
  const o=new THREE.Mesh(geo,m); o.position.set(x,y,z); o.rotation.set(rx,ry,rz); parent.add(o); return o; }
var cabin;
var dock,lamps;
/* weld the cabin and the dock into one mesh per material: a few draw calls instead of a couple of hundred */
function weld(grp){
  const bins=new Map();
  grp.traverse(o=>{ if(!o.isMesh) return;
    const src=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone(); src.applyMatrix4(o.matrixWorld);
    const groups=Array.isArray(o.material)?src.groups:[{start:0,count:src.attributes.position.count,materialIndex:0}];
    for(const g of groups){ const m=Array.isArray(o.material)?o.material[g.materialIndex]:o.material;
      const bin=bins.get(m)||bins.set(m,{position:[],normal:[],uv:[]}).get(m);
      for(const [name,size] of [['position',3],['normal',3],['uv',2]]){ const a=src.attributes[name].array; for(let i=g.start*size;i<(g.start+g.count)*size;i++) bin[name].push(a[i]); } } });
  const out=new THREE.Group();
  for(const [m,b] of bins){ const g=new THREE.BufferGeometry();
    for(const [name,size] of [['position',3],['normal',3],['uv',2]]) g.setAttribute(name,new THREE.Float32BufferAttribute(b[name],size));
    const mesh=new THREE.Mesh(g,m); mesh.matrixAutoUpdate=false; out.add(mesh); }
  grp.clear(); scene.add(out); out.updateMatrixWorld(true); return out;
}
var welded;
var sky;
var BED;
var bedTex;
var reflRT;
var fallBase;
var waterU;
var water;
var mirrorCam,mirrorDir,mirrorWas;
var mirrorHide;
function renderMirror(cam){
  const p=cam.position, d=mirrorDir; cam.getWorldDirection(d);
  mirrorCam.position.set(p.x,-p.y,p.z);
  mirrorCam.up.set(0,-1,0);
  mirrorCam.lookAt(p.x+d.x, -(p.y+d.y), p.z+d.z);
  mirrorCam.updateMatrixWorld();
  mirrorCam.projectionMatrix.copy(cam.projectionMatrix); mirrorCam.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
  waterU.uTex.value.set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);
  // the mirror only needs the cheap layers
  const hide=mirrorHide||(mirrorHide=[water,spray,L.grass0,L.grass1,L.fl0,L.fl1,L.tree0,L.st0,L.st1,L.st2,ripples.points]);
  for(let i=0;i<hide.length;i++){ mirrorWas[i]=hide[i].visible; hide[i].visible=false; }
  const in1=treeMat1.uniforms.uIn.value, in2=rockMat1.uniforms.uIn.value;
  treeMat1.uniforms.uIn.value=-1e5; rockMat1.uniforms.uIn.value=-1e5; U.uClip.value=1;
  renderer.setRenderTarget(reflRT); renderer.clear(); renderer.render(scene,mirrorCam);
  U.uClip.value=0; treeMat1.uniforms.uIn.value=in1; rockMat1.uniforms.uIn.value=in2;
  for(let i=0;i<hide.length;i++) hide[i].visible=mirrorWas[i];
}
var keepBloomMask;
function fallRibbon(xc,w0,w1,y1,lift,seed){
  const NU=14, NV=90, pos=[], uv=[], idx=[];
  const top=cliffTop(xc)+.35; let zPrev=-1e9;
  const rows=[];
  for(let j=NV;j>=0;j--){                       // walk down from the lip
    const v=j/NV, y=lerp(-.15,Math.min(top,y1),v), t=1-v, w=lerp(w0,w1,Math.pow(t,.8));
    const x0=xc+Math.sin(t*5+seed)*.35*t;
    let z=-1e9; for(let k=-3;k<=3;k++) z=Math.max(z,cliffFace(x0+k/3*w*.5,y));
    z=Math.max(z+lift, zPrev+0.012);              // water falls forward, never back in
    zPrev=z; rows[j]={v,y,x0,z,w,t};
  }
  for(let j=0;j<=NV;j++){ const r=rows[j];
    for(let i=0;i<=NU;i++){ const u=i/NU, s=u*2-1;
      pos.push(r.x0+s*r.w*.5, r.y, r.z+(1-s*s)*.35+Math.sin(s*7+j*.4)*.05); uv.push(u,r.t); } }
  for(let j=0;j<NV;j++)for(let i=0;i<NU;i++){ const a=j*(NU+1)+i,b=a+1,c=a+NU+1,d=c+1; idx.push(a,b,c,b,d,c); }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); g.setIndex(idx);
  const m=new THREE.Mesh(g, mat(`varying vec3 vP; varying vec2 vUv; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  G_COMMON+`
  varying vec3 vP; varying vec2 vUv;
  void main(){
    if(uClip>.5 && vP.y<-.05) discard;
    float t=uTime, v=vUv.y, fall=sqrt(v+.02)*2.2;      // water speeds up as it drops
    float a=texture(uNoise,vec2(vUv.x*.55+${seed.toFixed(2)}, fall*.33-t*.55)).r;
    float b=texture(uNoise,vec2(vUv.x*1.7, fall*.8-t*1.25)).r;
    float c=texture(uNoise,vec2(vUv.x*4.1, fall*2.1-t*2.4)).a;
    float s=a*.5+b*.35+c*.15;
    float edge=smoothstep(0.,.28,vUv.x+(b-.5)*.5)*smoothstep(0.,.28,1.-vUv.x+(a-.5)*.5);
    float al=edge*clamp(smoothstep(.30,.62,s)+.28,0.,1.)*mix(1.,.82,smoothstep(.5,1.,v));
    float sh=mix(.4,1.,shadowAt(vP,vec3(0.,0.,1.)));
    vec3 col=vec3(.80,.87,.95)*(skyIrr(vec3(0.,.6,.8))*.9 + uSunCol*.17*sh)*(.55+.95*smoothstep(.35,.7,s));
    gl_FragColor=vec4(haze(col,vP,cameraPosition),al);
  }`,{}, {...keepBloomMask, side:THREE.DoubleSide}));
  m.renderOrder=11; scene.add(m); return m;
}
var lip;
var spray;
var quad;
var quadScene,quadCam;
var V_Q;
function pass(m,target){ quad.material=m; renderer.setRenderTarget(target); renderer.render(quadScene,quadCam); }
var sceneRT;
var hdr;
var mistRT,bloomA,bloomB,bloomC,bloomD;
var mistMat;
var q2;
var brightMat;
var blurMat;
var finalMat;
var HEAD;
var BIN;
var arr;

GHV.push(async()=>{
StaticLayer=class StaticLayer{
  constructor(items,{geos,material,cell,group}){
    Object.assign(this,{geos,material,group});
    const map=new Map();
    for(const it of items){ const i=Math.floor(it.x/cell), j=Math.floor(it.z/cell), v=(it.v||0)%geos.length, k=i+','+j+','+v;
      let c=map.get(k); if(!c){ c={x0:i*cell,z0:j*cell,x1:(i+1)*cell,z1:(j+1)*cell,v,items:[],mesh:null}; map.set(k,c); } c.items.push(it); }
    this.cells=[...map.values()]; this.size=cell;
  }
  addTag(items,tag){
    const map=new Map(), cell=this.size;
    for(const it of items){ const i=Math.floor(it.x/cell), j=Math.floor(it.z/cell), v=(it.v||0)%this.geos.length, k=i+','+j+','+v;
      let c=map.get(k); if(!c){ c={x0:i*cell,z0:j*cell,x1:(i+1)*cell,z1:(j+1)*cell,v,items:[],mesh:null,tag}; map.set(k,c); } c.items.push(it); }
    this.cells.push(...map.values());
  }
  dropTag(tag){
    this.cells=this.cells.filter(c=>{ if(c.tag!==tag) return true; if(c.mesh){ this.group.remove(c.mesh); c.mesh.dispose(); } return false; });
  }
  update(fx,fz,limit){
    const a=this.material.uniforms.uIn.value-this.material.uniforms.uBand.value, b=this.material.uniforms.uOut.value;
    for(const c of this.cells){
      const near=hyp(Math.max(c.x0-fx,0,fx-c.x1),Math.max(c.z0-fz,0,fz-c.z1));
      const far=hyp(Math.max(Math.abs(fx-c.x0),Math.abs(fx-c.x1)),Math.max(Math.abs(fz-c.z0),Math.abs(fz-c.z1)));
      const on=near<b+2 && far>a-2;       // margin: updates are throttled
      if(on&&!c.mesh){ if(limit.n<=0) continue; limit.n--; c.mesh=makeInst(this.geos[c.v],this.material,c.items.length); fillInst(c.mesh,c.items); this.group.add(c.mesh); }
      if(c.mesh) c.mesh.visible=on;
    }
  }
};
ScatterLayer=class ScatterLayer{
  constructor({geos,material,cell,capacity,group,gen}){
    Object.assign(this,{geos,material,cell,capacity,group,gen}); this.cells=new Map(); this.pool=geos.map(()=>[]);
  }
  update(fx,fz,limit){
    const R=this.material.uniforms.uOut.value, c=this.cell, n=Math.ceil(R/c)+1, ci=Math.floor(fx/c), cj=Math.floor(fz/c), want=[];
    for(let j=cj-n;j<=cj+n;j++)for(let i=ci-n;i<=ci+n;i++){
      const d=hyp(Math.max(i*c-fx,0,fx-(i+1)*c),Math.max(j*c-fz,0,fz-(j+1)*c));
      if(d<R+2 && !this.cells.has((i+4096)*8192+j+4096)) want.push([d,i,j]);
    }
    want.sort((a,b)=>a[0]-b[0]);
    for(const [,i,j] of want){
      if(limit.n<=0) break; limit.n--;
      const lists=this.gen(i*c,j*c,c,hash2(i,j));
      const meshes=lists.map((list,k)=>{ if(!list.length) return null;
        const m=this.pool[k].pop()||makeInst(this.geos[k],this.material,this.capacity);
        if(list.length>this.capacity) list.length=this.capacity;
        fillInst(m,list); m.visible=true; this.group.add(m); return m; });
      this.cells.set((i+4096)*8192+j+4096,{i,j,meshes});
    }
    for(const [key,cl] of this.cells){
      const d=hyp(Math.max(cl.i*c-fx,0,fx-(cl.i+1)*c),Math.max(cl.j*c-fz,0,fz-(cl.j+1)*c));
      if(d>R+c) this.drop(key,cl);
      else for(const m of cl.meshes) if(m) m.visible=d<R+2;
    }
  }
  drop(key,cl){ cl.meshes.forEach((m,k)=>{ if(m){ this.group.remove(m); this.pool[k].push(m); } }); this.cells.delete(key); }
  reset(){ for(const [key,cl] of this.cells) this.drop(key,cl); }
};
hash2=(i,j)=>(Math.imul(i+9173,73856093)^Math.imul(j+4211,19349663))>>>0;
/* ── forest ── placed exactly as before, heights from the land function itself */
segDist=(px,pz,ax,az,bx,bz)=>{ const dx=bx-ax,dz=bz-az, t=clamp(((px-ax)*dx+(pz-az)*dz)/(dx*dx+dz*dz),0,1); return Math.hypot(px-ax-dx*t,pz-az-dz*t); };
sunH=Math.hypot(SUN.x,SUN.z);
allTrees=[];
branchTex=spruceBranch();
treeMat0=foliageMat(branchTex,{boost:.34,trans:.13,faceN:0,band:7});
treeMat1=foliageMat(branchTex,{boost:.34,trans:.13,faceN:0,band:10});
treeMat2=proxyMat(.92,12);
treeDepth=depthCut(branchTex);
geoTree0=[0,1,2].map(i=>spruceGeo(25,6,2,101+i));
geoTree1=[spruceGeo(13,5,1,201),spruceGeo(13,5,1,202)];
geoTree2=[treeProxyGeo(6,7,7)];
/* ── meadow ── */
grassMat=foliageMat(flatTexture('#fff'),{wind:.09,trans:.55,faceN:0,band:3.5});
grassFarMat=proxyMat(1.3,6);
tufts=[tuftGeo(23,.32,.18,11),tuftGeo(19,.43,.15,12),tuftGeo(13,.55,.12,13),tuftGeo(25,.23,.21,14)];
atlas=flowerAtlas();
flowerMat=foliageMat(atlas,{wind:.07,boost:.2,trans:.38,band:3.5});
flowerFarMat=proxyMat(1.25,6);
FLOWER_COL=[[.78,.74,.62],[1.0,.62,.02],[.20,.10,.80],[.95,.18,.36]];
fgeos=[0,1,2,3].map(k=>flowerGeo(k,300+k));
inCabin=(x,z,pad=0)=>{ const dx=x-CABIN.x, dz=z-CABIN.z, c=Math.cos(.62), s=Math.sin(.62), lx=dx*c-dz*s, lz=dx*s+dz*c;
  return Math.abs(lx)<3.5+pad && lz>-2.7-pad && lz<4.6+pad; };
/* ── stones ── */
stones=[];
rockMat0=propMat(flatTexture('#fff'),0xffffff,true,4);
rockMat1=propMat(flatTexture('#fff'),0xffffff,true,8);
rockMat2=propMat(flatTexture('#fff'),0xffffff,true,8);
staticLayers=[];
wildTiles=new Map();
wildSolid=new Set();
WT=128;
/* re-evaluate only after 1.5 m of travel, on a slow heartbeat, or while work is waiting */
stream={tx:1e9,tz:1e9,lx:1e9,lz:1e9,tAge:0,lAge:0,pending:true,rebuild:0};
/* ───────────── build the world ───────────── */
;msg.textContent='Raising the mountains…';
;await tick();
;await buildSunField();
;groundMaterial=groundMat(false);
;msg.textContent='Planting the forest…';
;await tick();
;await growForest();
;await tick();
;placeStones();
;await tick();
;makeStatic();
cliffMat=groundMat(true);
cliffHi=new THREE.Mesh(buildCliff(),cliffMat);
cliffLo=new THREE.Mesh(buildCliff(96,44,8),cliffMat);
;scene.add(cliffHi,cliffLo);
;cliffHi.updateMatrixWorld();
;await tick();
/* ───────────── cabin, dock, lamps ───────────── */
logTex=woodTexture('#7a4a28',256);
plankTex=woodTexture('#8a6a4a',48);
shingles=shingleTexture();
winTex=windowTexture();
logMat=propMat(logTex);
endMat=propMat(woodTexture('#b0824e',22));
plankMat=propMat(plankTex,0xd8d0c4);
roofMat=propMat(shingles,0xc8b0a0);
darkMat=propMat(logTex,0x6a5548);
trimMat=propMat(plankTex,0xf0c890);
stoneWall=propMat(flatTexture('#fff'),0xffffff,true);
winMat=glowMat(winTex,0xffa040,4.6);
lampGlass=glowMat(flatTexture('#ffd08a'),0xff8a2a,9);
cabin=new THREE.Group();
;{
  const W=6.4, D=4.8, H=2.7, r=.17;
  // foundation reaches below the lowest corner so the house never floats
  let lo=1e9, hi=-1e9; for(const dx of [-3.4,0,3.4]) for(const dz of [-2.6,0,2.6]){ const h=groundH(CABIN.x+dx,CABIN.z+dz); lo=Math.min(lo,h); hi=Math.max(hi,h); }
  const floor=hi+.12;
  cabin.position.set(CABIN.x,floor,CABIN.z); cabin.rotation.y=0.62;
  const fh=floor-lo+.8;
  mesh(cabin,new THREE.BoxGeometry(W+.2,fh,D+.2),stoneWall,0,-fh/2+.05,0);
  const logX=new THREE.CylinderGeometry(r,r,W+.5,10), logZ=new THREE.CylinderGeometry(r,r,D+.5,10);
  for(let i=0;i<9;i++){
    const y=.14+i*r*1.82;
    for(const s of [-1,1]){
      mesh(cabin,logX,[logMat,endMat,endMat],0,y,s*D/2,0,0,Math.PI/2);
      mesh(cabin,logZ,[logMat,endMat,endMat],s*W/2,y+r*.9,0,Math.PI/2,0,0);
    }
  }
  mesh(cabin,new THREE.BoxGeometry(W-.1,H,D-.1),darkMat,0,H/2,0);
  // gables of stacked logs, then the roof
  const rise=1.9;
  for(let i=0;i<6;i++){ const t=(i+.5)/6, len=(D)*(1-t)+.1;
    for(const s of [-1,1]) mesh(cabin,new THREE.CylinderGeometry(.165,.165,len,8),logMat,s*(W/2-.02),H+.12+i*.3,0,Math.PI/2); }
  const slope=Math.atan2(rise,D/2), rl=Math.hypot(rise,D/2)+.6;
  for(const s of [-1,1]){
    const g=new THREE.BoxGeometry(W+1.1,.14,rl); const uv=g.attributes.uv; for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*3,uv.getY(i)*1.6);
    mesh(cabin,g,roofMat,0,H+rise/2+.14,s*(D/4+.14*Math.cos(slope)),s*slope);
    mesh(cabin,new THREE.BoxGeometry(W+1.15,.16,.1),trimMat,0,H-.22,s*(D/2+.46),s*slope);
  }
  mesh(cabin,new THREE.CylinderGeometry(.11,.11,W+1.1,8),darkMat,0,H+rise+.2,0,0,0,Math.PI/2);
  mesh(cabin,new THREE.BoxGeometry(.7,2.1,.7),stoneWall,-1.7,H+1.55,-.7);
  mesh(cabin,new THREE.BoxGeometry(.85,.14,.85),darkMat,-1.7,H+2.65,-.7);
  // windows and door on the lake-facing sides
  const win=(x,y,z,ry,w,h)=>{
    const g=new THREE.Group(); g.position.set(x,y,z); g.rotation.y=ry; cabin.add(g);
    mesh(g,new THREE.PlaneGeometry(w,h),winMat,0,0,.03);
    for(const s of [-1,1]){ mesh(g,new THREE.BoxGeometry(w+.24,.11,.14),trimMat,0,s*(h/2+.04),0); mesh(g,new THREE.BoxGeometry(.11,h+.18,.14),trimMat,s*(w/2+.05),0,0); }
  };
  win(-1.75,1.45,D/2+r,0,1.15,1.0); win(1.85,1.45,D/2+r,0,1.15,1.0);
  win(W/2+r,1.45,.9,Math.PI/2,1.0,.95); win(W/2+r,1.45,-1.0,Math.PI/2,1.0,.95);
  win(W/2+r*1.3,3.25,0,Math.PI/2,.62,.55);
  mesh(cabin,new THREE.BoxGeometry(1.0,2.05,.12),plankMat,.1,1.03,D/2+r);
  mesh(cabin,new THREE.BoxGeometry(2.0,.12,1.1),plankMat,.1,.02,D/2+.7);
  // stone steps from the porch down to the ground, each one founded in the soil
  for(let i=0;i<3;i++) mesh(cabin,new THREE.BoxGeometry(1.7-i*.12,fh,.34),stoneWall,.1,-fh/2-.1-i*.17,D/2+1.3+i*.3);
}
;scene.add(cabin);
dock=new THREE.Group();
lamps=[];
;{
  // walk from the headland until the water, then build out over it
  const dir=new THREE.Vector2(1,0.22).normalize();
  let sx=CABIN.x+3.5, sz=CABIN.z+2.6;
  for(let i=0;i<200 && groundH(sx,sz)>0.42;i++){ sx+=dir.x*.2; sz+=dir.y*.2; }
  const len=8.2, deck=0.46;
  dock.position.set(sx,0,sz); dock.rotation.y=-Math.atan2(dir.y,dir.x);
  for(let x=-.6;x<len;x+=.34) mesh(dock,new THREE.BoxGeometry(.31,.08,1.9+rr(-.06,.06)),plankMat,x,deck+rr(-.008,.008),0,0,rr(-.015,.015));
  for(const s of [-1,1]) mesh(dock,new THREE.BoxGeometry(len+.5,.14,.12),darkMat,len/2-.35,deck-.1,s*.82);
  const post=(x,z,top)=>{
    const c=Math.cos(dock.rotation.y), s=Math.sin(dock.rotation.y);
    const bed=groundH(sx+x*c+z*s, sz-x*s+z*c)-.3, h=top-bed;
    mesh(dock,new THREE.CylinderGeometry(.09,.11,h,8),darkMat,x,bed+h/2,z);
  };
  for(let x=.4;x<=len;x+=2.5) for(const s of [-1,1]) post(x,s*.9,deck+.25);
  post(len-.1,0,deck+.1);
  const lamp=(x,z)=>{
    post(x,z,deck+1.45);
    mesh(dock,new THREE.BoxGeometry(.2,.27,.2),lampGlass,x,deck+1.62,z);
    mesh(dock,new THREE.ConeGeometry(.22,.16,4),darkMat,x,deck+1.85,z,0,Math.PI/4);
    mesh(dock,new THREE.BoxGeometry(.26,.04,.26),darkMat,x,deck+1.47,z);
    for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) mesh(dock,new THREE.BoxGeometry(.028,.29,.028),darkMat,x+a*.11,deck+1.62,z+b*.11);
    lamps.push(new THREE.Vector3(x,deck+1.62,z));
  };
  lamp(len-.15,.92); lamp(len-.15,-.92); lamp(1.2,.92);
}
;scene.add(dock);
;scene.updateMatrixWorld(true);
;lamps.forEach((l,i)=>U.uLamp.value[i].copy(dock.localToWorld(l.clone())));
;U.uLamp.value[3].copy(cabin.localToWorld(new THREE.Vector3(.3,1.5,3.7)));
welded=[weld(cabin),weld(dock)];
/* ───────────── sky ───────────── */
sky=new THREE.Mesh(new THREE.SphereGeometry(1800,48,24), mat(`
varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position=p.xyww; }`,
G_COMMON+`
varying vec3 vD;
float cl(vec2 p){ return texture(uNoise,p).r*.6 + texture(uNoise,p*3.1+.3).r*.28 + texture(uNoise,p*9.7+.7).r*.12; }
void main(){
  vec3 d=normalize(vD); float y=clamp(d.y,0.,1.);
  float s=max(dot(normalize(d.xz),normalize(uSun.xz)),0.);
  vec3 hor=mix(vec3(.42,.40,.52),vec3(1.25,.62,.26),s*s);
  vec3 c=mix(hor,vec3(.23,.37,.62),smoothstep(0.,.30,y));
  c=mix(c,vec3(.055,.125,.34),smoothstep(.22,.95,y));
  float sd=max(dot(d,uSun),0.);
  c+=vec3(1.3,.62,.22)*pow(sd,7.)*.75 + vec3(3.,1.8,.8)*pow(sd,180.) + vec3(30.,20.,10.)*smoothstep(.99985,.99993,sd);
  // drawn clouds: streaked banks and small puffs on a high flat layer
  vec2 q=d.xz/(d.y+.16)*.16 + vec2(uTime*.0006,0.);
  vec2 sq=q*vec2(.55,1.35);
  float n=cl(sq), m=cl(q*2.3+4.);
  float cov=smoothstep(.51,.70,n)+smoothstep(.60,.74,m)*.6;
  cov=clamp(cov,0.,1.)*smoothstep(.02,.14,d.y);
  float lit=clamp((n-cl(sq+normalize(uSun.xz)*.035))*7.+.45,0.,1.);
  vec3 cc=mix(vec3(.24,.23,.37), mix(vec3(.95,.62,.55),vec3(2.0,1.05,.42),s), lit);
  c=mix(c,cc,cov*.9);
  if(uNight>0.){
    vec3 nc=mix(vec3(.018,.030,.070),vec3(.002,.005,.018),smoothstep(0.,.7,y));
    vec2 sp=d.xz/(d.y+.35)*170.; vec2 id=floor(sp);
    float rnd=fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5453);
    float star=step(.985,rnd)*smoothstep(.45,.05,length(fract(sp)-.5))*smoothstep(.03,.2,d.y);
    nc+=vec3(.8,.85,1.)*star*(.6+.4*sin(uTime*2.+rnd*90.));
    nc+=vec3(.10,.14,.25)*pow(sd,60.) + vec3(2.2,2.4,2.8)*smoothstep(.9993,.9996,sd);   // moon and halo
    nc=mix(nc,vec3(.035,.050,.095),cov*.6);
    c=mix(c,nc,uNight);
  }
  gl_FragColor=vec4(c,0.);
}`,{},{side:THREE.BackSide,depthWrite:false}));
;sky.frustumCulled=false;
;sky.renderOrder=10;
;scene.add(sky);
/* ───────────── lake ───────────── */
/* lake-bed depth as a texture, so the water knows how deep it is */
BED={x0:-60,x1:66,z0:-140,z1:2};
bedTex=(()=>{ const W=256,H=288,d=new Uint8Array(W*H);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){ const x=lerp(BED.x0,BED.x1,(i+.5)/W), z=lerp(BED.z0,BED.z1,(j+.5)/H);
    d[j*W+i]=clamp(-rawHeight(x,z)/6,0,1)*255; }
  const t=new THREE.DataTexture(d,W,H,THREE.RedFormat); t.magFilter=t.minFilter=THREE.LinearFilter; t.needsUpdate=true; return t; })();
reflRT=new THREE.WebGLRenderTarget(16,16,{type:THREE.HalfFloatType});
fallBase=new THREE.Vector2(FALL_X, cliffFace(FALL_X,0.3)+1.2);
waterU={uRip:{value:[...Array(12)].map(()=>new THREE.Vector4(0,0,99,0))}, uReflOn:{value:1},uRefl:{value:reflRT.texture}, uTex:{value:new THREE.Matrix4()}, uBed:{value:bedTex}, uFall:{value:fallBase}};
water=new THREE.Mesh(new THREE.PlaneGeometry(BED.x1-BED.x0,BED.z1-BED.z0,1,1).rotateX(-Math.PI/2), mat(`
uniform mat4 uTex; varying vec3 vP; varying vec4 vR;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vR=uTex*w; gl_Position=projectionMatrix*viewMatrix*w; }`,
G_COMMON+`
uniform sampler2D uRefl,uBed; uniform vec2 uFall; uniform vec4 uRip[12]; uniform float uReflOn;
varying vec3 vP; varying vec4 vR;
vec2 slope(vec2 p){ return texture(uNoise,p).gb-.5; }
void main(){
  vec2 buv=(vP.xz-vec2(${BED.x0}.,${BED.z0}.))/vec2(${BED.x1-BED.x0}.,${BED.z1-BED.z0}.);
  float depth=texture(uBed,buv).r*6.;
  vec2 p=vP.xz; float t=uTime;
  vec2 toF=p-uFall; float rf=length(toF*vec2(1.,.8));
  float near=exp(-rf/13.);
  float gust=smoothstep(.35,.7,texture(uNoise,p*.008+t*.003).r);
  // three layers of moving noise
  vec2 n = slope(p*vec2(.021,.055)+vec2(t*.008,t*.014))*.9
         + slope(p*vec2(.075,.16)+vec2(-t*.022,t*.03))*.8
         + slope(p*.41+vec2(t*.05,-t*.06))*.45;
  n*=.55+.75*gust;
  // churn and rings spreading from the waterfall
  n+=slope(p*.33+vec2(t*.13,t*.09))*near*2.4;
  n+=normalize(toF+.001)*sin(rf*2.6-t*5.5+texture(uNoise,p*.09).r*7.)*exp(-rf/10.)*.28;
  float shallow=smoothstep(0.,.6,depth);
  n*=.35+.65*shallow;
  // rings spreading around the knight
  vec2 kn=vec2(0.); float crest=0.;
  for(int i=0;i<12;i++){
    vec4 rp=uRip[i]; if(rp.z>3.) continue;
    vec2 d=p-rp.xy; float r=length(d), x=r-(.25+rp.z*1.15);
    float e=exp(-x*x*22.)*rp.w*(1.-rp.z/3.);
    kn+=d/(r+.001)*sin(x*17.)*e; crest+=max(cos(x*17.),0.)*e;
  }
  vec3 N=normalize(vec3(-n.x*.34-kn.x*.34,1.,-n.y*.34-kn.y*.34));
  vec3 V=normalize(cameraPosition-vP);
  float dist=length(cameraPosition-vP);
  vec2 uv=vR.xy/vR.w;
  vec2 off=vec2(n.x*.030+kn.x*.03, n.y*.12+kn.y*.05)*clamp(34./dist,.22,1.3);
  off.y=abs(off.y)*sign(off.y)*.9;
  vec3 rd=reflect(-V,N); float ry=clamp(rd.y,0.,1.), rs=max(dot(normalize(rd.xz+.0001),normalize(uSun.xz)),0.);
  vec3 skyR=mix(mix(mix(vec3(.42,.40,.52),vec3(1.25,.62,.26),rs*rs),vec3(.23,.37,.62),smoothstep(0.,.30,ry)),vec3(.055,.125,.34),smoothstep(.22,.95,ry));
  skyR=mix(skyR,vec3(.006,.012,.032),uNight);
  skyR=mix(vec3(.03,.045,.04)*(1.-.8*uNight),skyR,smoothstep(.02,.28,ry));      // far shore shows as a dark band
  vec3 refl=uReflOn>0.?mix(skyR,texture(uRefl,clamp(uv+off,.002,.998)).rgb,uReflOn):skyR;
  float cosv=clamp(dot(V,N),0.,1.);
  float F=clamp(.035+.965*pow(1.-cosv,3.6),0.,.97);
  // the dark bed: stones seen through clear water
  vec2 bp=p - V.xz/max(V.y,.12)*depth + n*.3;
  vec4 st=texture(uNoise,bp*.37), st2=texture(uNoise,bp*.093);
  vec3 bed=mix(vec3(.012,.012,.008),vec3(.13,.095,.045),smoothstep(.3,.85,st.a*.6+st2.r*.4));
  float sh=shadowAt(vec3(vP.x,0.,vP.z),vec3(0.,1.,0.));
  bed*=uSunCol*.20*sh+skyIrr(vec3(0.,1.,0.))*.8;
  vec3 deep=vec3(.004,.016,.018);
  vec3 under=mix(deep,bed,exp(-depth*1.05));
  vec3 c=mix(under,refl*vec3(.90,.93,.96),F);
  c+=uSunCol*sh*pow(max(dot(N,normalize(V+uSun)),0.),260.)*.9;
  c+=lampLight(vP,N)*.02;
  c+=vec3(.55,.50,.45)*crest*.11*(.4+sh);
  float foam=smoothstep(.48,.72,texture(uNoise,p*.42+vec2(0.,t*.21)).r + exp(-rf/3.2)*.55-.22)*exp(-rf/4.5);
  c=mix(c, vec3(.55,.62,.72)*(.6+sh), clamp(foam*1.3,0.,.9));
  gl_FragColor=vec4(c,0.);
}`,waterU));
;water.position.set((BED.x0+BED.x1)/2,0,(BED.z0+BED.z1)/2);
;scene.add(water);
/* mirrored camera at the water line */
mirrorCam=new THREE.PerspectiveCamera();
mirrorDir=new THREE.Vector3();
mirrorWas=[];
mirrorHide=null;
/* ───────────── waterfall ───────────── */
keepBloomMask={transparent:true,depthWrite:false,blending:THREE.CustomBlending,
  blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor};
lip=cliffTop(FALL_X)+.35;
;fallRibbon(FALL_X,1.9,4.6,lip,.45,0.13);
;fallRibbon(FALL_X+2.7,.35,1.1,lip*.93,.25,0.61);
;fallRibbon(FALL_X-2.2,.2,.9,lip*.55,.3,0.37);
/* spray where it lands */
spray=(()=>{
  const N=70, g=new THREE.InstancedBufferGeometry(), q=new THREE.PlaneGeometry(1,1);
  g.index=q.index; g.setAttribute('position',q.attributes.position); g.setAttribute('uv',q.attributes.uv);
  const s=new Float32Array(N*4); for(let i=0;i<N;i++) s.set([R(),R(),R(),R()],i*4);
  g.setAttribute('aS',new THREE.InstancedBufferAttribute(s,4)); g.instanceCount=N;
  const m=new THREE.Mesh(g,mat(`
  attribute vec4 aS; uniform float uTime; uniform vec2 uFall; varying vec2 vUv; varying float vA; varying vec3 vP;
  void main(){
    float life=fract(uTime*(.16+aS.w*.16)+aS.x);
    vec3 c=vec3(uFall.x+(aS.y-.5)*(3.+life*5.), .15+sin(life*3.14)*(.5+aS.z*2.6), uFall.y+(aS.z-.4)*2.+life*2.2);
    vec4 mv=viewMatrix*vec4(c,1.); mv.xy+=position.xy*(1.1+life*3.+aS.w);
    vUv=uv; vP=c; vA=sin(life*3.14159)*.30; gl_Position=projectionMatrix*mv;
  }`,G_COMMON+`
  varying vec2 vUv; varying float vA; varying vec3 vP;
  void main(){ float r=length(vUv-.5)*2.; float n=texture(uNoise,vUv*.6+vP.xz*.1).r;
    float al=vA*smoothstep(1.,.1,r)*smoothstep(.3,.65,n)*1.8;
    gl_FragColor=vec4(vec3(.62,.68,.78)*(.75+skyIrr(vec3(0,1,0))*.4),al); }`,{uFall:{value:fallBase}},keepBloomMask));
  m.frustumCulled=false; m.renderOrder=12; scene.add(m); return m;
})();
/* ───────────── post: lake mist, small bloom, ACES, sRGB ───────────── */
quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));
;quad.frustumCulled=false;
quadScene=new THREE.Scene().add(quad);
quadCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
V_Q=`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
sceneRT=new THREE.WebGLRenderTarget(16,16,{type:THREE.HalfFloatType});
;sceneRT.depthTexture=new THREE.DepthTexture(16,16,THREE.UnsignedIntType);
hdr=()=>new THREE.WebGLRenderTarget(16,16,{type:THREE.HalfFloatType,depthBuffer:false});
mistRT=hdr();
bloomA=hdr();
bloomB=hdr();
bloomC=hdr();
bloomD=hdr();
/* mist lying on the water: marched through a thin slab, thicker in patches */
mistMat=mat(V_Q, G_COMMON+`
uniform sampler2D uDepth; uniform mat4 uInvVP; uniform vec3 uCam; uniform float uSteps; varying vec2 vUv;
void main(){
  float z=texture(uDepth,vUv).r;
  vec4 h=uInvVP*vec4(vUv*2.-1., z*2.-1., 1.); vec3 P=h.xyz/h.w;
  vec3 d=P-uCam; float len=min(length(d),420.); vec3 v=normalize(d);
  float top=7.0, t0=0., t1=len;
  if(abs(v.y)>1e-4){ float a=(-.3-uCam.y)/v.y, b=(top-uCam.y)/v.y; t0=max(0.,min(a,b)); t1=min(len,max(a,b)); }
  t0=max(t0,30.); t1=min(t1,230.);
  float trans=1.; vec3 acc=vec3(0.);
  if(t1>t0 && uNight>0.){                                  // lake mist is for the night only
    float jit=fract(52.9829*fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
    float dt=(t1-t0)/uSteps;
    float toSun=pow(max(dot(v,uSun)*.5+.5,0.),2.);
    for(int i=0;i<8;i++){
      if(float(i)>=uSteps) break;
      vec3 p=uCam+v*(t0+(float(i)+jit)*dt);
      vec2 q=p.xz*vec2(.011,.026)+vec2(uTime*.0035,0.);
      float patchy=smoothstep(.40,.72,texture(uNoise,q).r*.65+texture(uNoise,q*3.3-vec2(uTime*.006,0.)).r*.35);
      float wisp=texture(uNoise,vec2(p.x*.06+uTime*.012, p.y*.18+p.z*.02)).r;
      float inLake=(1.-smoothstep(36.,62.,abs(p.x-3.)))*(1.-smoothstep(-70.,-32.,p.z));
      float dens=exp(-max(p.y,0.)/(0.9+patchy*1.6))*(.0012+patchy*patchy*.125)*(.45+1.1*wisp)*inLake*uNight;
      float a=1.-exp(-dens*dt);
      float sh=mix(.55,.92,smoothstep(0.,4.,p.y));   // low mist sits in shade, its top catches the sun
      vec3 col=mix(vec3(.20,.27,.40) + vec3(.85,.52,.28)*(.25+1.0*toSun)*sh, vec3(.022,.035,.075), uNight);
      acc+=trans*a*col; trans*=1.-a;
    }
  }
  gl_FragColor=vec4(acc,trans);
}`,{uDepth:{value:sceneRT.depthTexture},uInvVP:{value:new THREE.Matrix4()},uCam:{value:new THREE.Vector3()},uSteps:{value:7}},{depthTest:false,depthWrite:false});
q2=(fs,u)=>new THREE.ShaderMaterial({uniforms:u,vertexShader:V_Q,fragmentShader:fs,depthTest:false,depthWrite:false});
brightMat=q2(`uniform sampler2D tex; uniform vec2 px; varying vec2 vUv;
void main(){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ vec2 o=(vec2(i&1,i>>1)-.5)*px*2.; vec4 c=texture(tex,vUv+o); s+=min(c.rgb,vec3(14.))*clamp(c.a,0.,1.); } gl_FragColor=vec4(s*.25,1.); }`,{tex:{value:null},px:{value:new THREE.Vector2()}});
blurMat=q2(`uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
void main(){ vec3 s=texture(tex,vUv).rgb*.227;
 s+=(texture(tex,vUv+dir*1.385).rgb+texture(tex,vUv-dir*1.385).rgb)*.316; s+=(texture(tex,vUv+dir*3.231).rgb+texture(tex,vUv-dir*3.231).rgb)*.0703; gl_FragColor=vec4(s,1.); }`,{tex:{value:null},dir:{value:new THREE.Vector2()}});
finalMat=q2(`uniform sampler2D tex, mist, b1, b2; uniform vec2 px; varying vec2 vUv;
vec3 fit(vec3 v){ vec3 a=v*(v+.0245786)-.000090537; vec3 b=v*(.983729*v+.4329510)+.238081; return a/b; }
vec3 aces(vec3 c){
  const mat3 I=mat3(vec3(.59719,.07600,.02840),vec3(.35458,.90834,.13383),vec3(.04823,.01566,.83777));
  const mat3 O=mat3(vec3(1.60475,-.10208,-.00327),vec3(-.53108,1.10813,-.07276),vec3(-.07367,-.00605,1.07602));
  return clamp(O*fit(I*(c/.6)),0.,1.); }
uniform vec2 fx;
float lum(vec3 c){ float l=dot(c,vec3(.299,.587,.114)); return l/(1.+l); }
vec3 fxaa(){
  vec3 m=texture(tex,vUv).rgb;
  vec3 A=texture(tex,vUv+vec2(-fx.x,-fx.y)*.5).rgb, B=texture(tex,vUv+vec2(fx.x,-fx.y)*.5).rgb;
  float a=lum(A), b=lum(B);
  vec3 C=texture(tex,vUv+vec2(-fx.x,fx.y)*.5).rgb, D=texture(tex,vUv+vec2(fx.x,fx.y)*.5).rgb;
  float c=lum(C), d=lum(D), e=lum(m);
  float lo=min(e,min(min(a,b),min(c,d))), hi=max(e,max(max(a,b),max(c,d)));
  if(hi-lo<max(.04,hi*.14)) return clamp(m+(m-(A+B+C+D)*.25)*.9, min(m,min(min(A,B),min(C,D))), max(m,max(max(A,B),max(C,D))));
  vec2 dir=vec2(-((a+b)-(c+d)), (a+c)-(b+d));
  dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+max((a+b+c+d)*.03,.008)),-6.,6.)*fx;
  return (texture(tex,vUv-dir*.17).rgb+texture(tex,vUv+dir*.17).rgb)*.35+m*.3;
}
void main(){
  vec3 c=fxaa();
  vec4 m=(texture(mist,vUv+px*vec2(.8,.4))+texture(mist,vUv-px*vec2(.8,.4))+texture(mist,vUv+px*vec2(-.4,.8))+texture(mist,vUv-px*vec2(-.4,.8)))*.25;
  c=c*m.a+m.rgb;
  c+=texture(b1,vUv).rgb*.22 + texture(b2,vUv).rgb*.20;
  c=aces(c*.82);
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,1.08);
  c*=mix(vec3(.93,.98,1.08),vec3(1.04,1.0,.95),smoothstep(.03,.55,l));   // cool shade, warm light
  vec2 v=vUv-.5; c*=1.-dot(v,v)*.28;
  c=mix(c*12.92, 1.055*pow(max(c,0.),vec3(1./2.4))-.055, step(.0031308,c));
  c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
  gl_FragColor=vec4(c,1.);
}`,{tex:{value:sceneRT.texture},mist:{value:mistRT.texture},b1:{value:bloomA.texture},b2:{value:bloomC.texture},px:{value:new THREE.Vector2()},fx:{value:new THREE.Vector2()}});
/* ═════════════ THE KNIGHT ═════════════
   Your GLB model, slimmed to ~56k triangles and rigged here. Faces +z, his left is +x, feet at y=0, about 2 m to the crown. */
HEAD=JSON.parse(document.getElementById('khead').textContent);
BIN=Uint8Array.from(atob(document.getElementById('kbin').textContent.trim()),c=>c.charCodeAt(0)).buffer;
arr=(T,[o,n])=>new T(BIN,o,n);
});
