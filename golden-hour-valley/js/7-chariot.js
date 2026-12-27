'use strict';
async function loadCart(){
  const bytes=await unb64($('glb-cart').textContent.trim());
  const draco=new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
  const gltf=await new GLTFLoader().setDRACOLoader(draco).parseAsync(bytes.buffer,''); draco.dispose();
  const root=gltf.scene, group=new THREE.Group(); group.rotation.order='YXZ';
  root.position.set(-CART_AT.px,0,-CART_AT.pz); group.add(root); scene.add(group);
  const meshes=[], byName=n=>root.getObjectByName(n);
  root.traverse(o=>{ if(!o.isMesh) return; o.layers.enable(1);
    const soft=/MainMaterial/i.test(o.name+o.material.name)?1:0, u={uMap:{value:o.material.map},uSoft:{value:soft}};
    o.material=mat(V_CART,F_CART,{...u,uMetal:{value:0},uRough:{value:.8},uWet:{value:0}},{side:THREE.DoubleSide});
    meshes.push(o); knightMeshes.push(o); depthMats.push(new THREE.ShaderMaterial({uniforms:u,vertexShader:V_CART,fragmentShader:D_CART,side:THREE.DoubleSide})); });

  /* the one clip in the model is a gallop; sample it by hand so it can be faded into a standing pose */
  const clip=gltf.animations[0], tracks=[];
  for(const tr of clip.tracks){ const [n,prop]=tr.name.split('.'), o=byName(n); if(o) tracks.push({o,prop,it:tr.createInterpolant()}); }
  const sample=t=>{ for(const k of tracks) k.o[k.prop].fromArray(k.it.evaluate(t)); };
  sample(0); group.updateMatrixWorld(true);

  /* standing horses: straighten each leg of the first gallop frame, carrying the hoof with it */
  const bones=[]; root.traverse(o=>{ if(o.isBone) bones.push(o); });
  const rootJoints=bones.filter(b=>/^_rootJoint/.test(b.name)), legBones=new Set(), heads=[];
  const V=()=>new THREE.Vector3(), Qt=()=>new THREE.Quaternion();
  for(const rj of rootJoints){
    const find=id=>{ let r=null; rj.traverse(o=>{ if(!r&&new RegExp('^Bone'+id+'_').test(o.name)) r=o; }); return r; };
    rj.traverse(o=>{ if(/^Neck02/.test(o.name)) heads.push(o); });
    for(const [ids,hoofId,dirs] of [[['075','076','077'],'078',[[0,-1,-.05],[0,-1,0],[0,-1,.10]]],[['018','019','020'],'021',[[0,-1,-.05],[0,-1,0],[0,-1,.10]]],
        [['023','025'],'026',[[0,-1,-.22],[0,-1,.08]]],[['084','085'],'086',[[0,-1,-.22],[0,-1,.08]]]]){
      const chain=ids.map(find), hoof=find(hoofId); if(chain.some(b=>!b)||!hoof) continue;
      const last=chain[chain.length-1], rel=last.matrixWorld.clone().invert().multiply(hoof.matrixWorld);
      chain.forEach((b,i)=>{ const at=b.getWorldPosition(V()), to=i<chain.length-1?chain[i+1].getWorldPosition(V()):b.localToWorld(V().set(0,1,0));
        const delta=Qt().setFromUnitVectors(to.sub(at).normalize(), V().fromArray(dirs[i]).normalize().applyQuaternion(group.quaternion));
        const world=delta.multiply(b.getWorldQuaternion(Qt()));
        b.quaternion.copy(b.parent.getWorldQuaternion(Qt()).invert().multiply(world)); b.updateMatrixWorld(true); legBones.add(b); });
      const m=hoof.parent.matrixWorld.clone().invert().multiply(last.matrixWorld.clone().multiply(rel));
      m.decompose(hoof.position,hoof.quaternion,hoof.scale); hoof.updateMatrixWorld(true); legBones.add(hoof);
    }
  }
  // stand the hooves on the ground
  group.updateMatrixWorld(true);
  const lowest=m=>{ let y=1e9; const v=V(); for(let i=0;i<m.geometry.attributes.position.count;i+=2){ m.getVertexPosition(i,v); v.applyMatrix4(m.matrixWorld); y=Math.min(y,v.y); } return y; };
  const horses=meshes.filter(m=>!/MainMaterial/i.test(m.name)&&m.material.uniforms.uSoft.value===0);
  const lift=horses.length?clamp(-Math.min(...horses.map(lowest)),-.3,.3):0;
  const nodes=new Set([...tracks.map(k=>k.o),...legBones,...rootJoints]);
  const stand=[...nodes].map(o=>({o,p:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()}));
  const rjs=rootJoints.map(o=>{ const s=stand.find(k=>k.o===o); const p=o.parent.localToWorld(s.p.clone()); p.y+=lift; return {o,s,base:s.p.clone(),up:o.parent.worldToLocal(p).sub(s.p)}; });
  const wheels=bones.find(b=>/^Wheels/.test(b.name)), body=bones.find(b=>/^ChariotBa/.test(b.name));
  const dust=bones.filter(b=>/^(Dust|Dirt)/.test(b.name)), reinL=bones.find(b=>/^Bone005_/.test(b.name)), reinR=bones.find(b=>/^Bone104_/.test(b.name));
  const wheelQ=wheels&&stand.find(k=>k.o===wheels).q.clone(), bodyY=body?body.getWorldPosition(V()).y:0;

  // where the deck is, found by looking down into the car
  group.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(V().set(0,1.6,.1),V().set(0,-1,0));
  for(const m of meshes){ m.computeBoundingSphere?.(); if(m.boundingSphere) m.boundingSphere.radius=30; }
  const cullFit=()=>{ for(const m of meshes){ const sc=m.matrixWorld.getMaxScaleOnAxis(), c=m.worldToLocal(group.position.clone().setY(group.position.y+1.3));
    if(!m.boundingSphere) m.boundingSphere=new THREE.Sphere(); m.boundingSphere.center.copy(c); m.boundingSphere.radius=6.5/sc; } };
  const hit=ray.intersectObjects(meshes,false).find(h=>h.point.y>.4&&h.point.y<1.3);
  const C={cullFit,group,meshes,floor:hit?hit.point.y:.85,x:0,z:0,y:0,heading:0,v:0,pitch:0,roll:0,anim:0,w:0,dustK:0,bob:0};

  C.pose=(dt,t)=>{
    const sp=Math.abs(C.v);
    C.w=damp(C.w,clamp(sp/5,0,1),5,dt); C.anim=(C.anim+dt*(C.v<0?-1:1)*(sp>.05?.45+sp*.085:0))%clip.duration; if(C.anim<0) C.anim+=clip.duration;
    const w=C.w*C.w*(3-2*C.w);
    sample(C.anim);
    for(const k of stand){ const o=k.o; o.position.lerpVectors(k.p,o.position,w); o.quaternion.slerp(k.q,1-w); o.scale.lerpVectors(k.s,o.scale,w); }
    for(const r of rjs) r.o.position.addScaledVector(r.up,1-w);
    heads.forEach((h,i)=>h.rotateX((Math.sin(t*(.9+i*.23)+i*2)*.05+Math.sin(t*2.1+i)*.012)*(1-w)));
    if(wheels){ C.roll+=C.v*dt/.62; wheels.quaternion.copy(wheelQ).multiply(Q1.setFromAxisAngle(UP,C.roll)); }
    C.dustK=damp(C.dustK,clamp((sp-2.5)/5,0,1),4,dt); for(const d of dust) d.scale.multiplyScalar(C.dustK);
    group.position.set(C.x,C.y,C.z); group.rotation.set(C.pitch,C.heading,0);
    group.updateMatrixWorld(true);
    C.bob=body?(body.getWorldPosition(_v).y-C.y-bodyY):0; if(Math.abs(C.bob)>.3) C.bob=0;
  };
  /* run the ends of the reins into the rider's fists */
  C.reins=k=>{ if(k<.01) return; [[reinL,K.arm[0].hand],[reinR,K.arm[1].hand]].forEach(([r,h])=>{ if(!r) return;
    h.localToWorld(_v.set(0,-.08,.01)); r.getWorldPosition(_w).lerp(_v,k); r.position.copy(r.parent.worldToLocal(_w)); r.updateMatrixWorld(true); }); };
  C.at=(lx,lz)=>{ const s=Math.sin(C.heading), c=Math.cos(C.heading); return [C.x+lx*c+lz*s, C.z-lx*s+lz*c]; };
  C.local=(x,z)=>{ const dx=x-C.x, dz=z-C.z, s=Math.sin(C.heading), c=Math.cos(C.heading); return [dx*c-dz*s, dx*s+dz*c]; };
  return C;
}
var FOOT;
function cartFits(x,z,h){
  const s=Math.sin(h), c=Math.cos(h), g0=walkH(x,z,30);
  for(const [lx,lz,r] of FOOT){
    const px=x+lx*c+lz*s, pz=z-lx*s+lz*c, g=groundH(px,pz);
    if(blocked(px,pz)||g<-.05||onDock(px,pz,1)||inCabin(px,pz)||Math.abs(g-g0)>.25+Math.abs(lz)*.28) return false;
    const i=Math.floor(px/8), j=Math.floor(pz/8);
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++) for(const [sx,sz,sr,top] of solidsHash.get((i+a)+','+(j+b))||[]) if(top>g+.35 && Math.hypot(px-sx,pz-sz)<sr+r) return false;
  }
  return true;
}
function cartSettle(dt){
  const C=cart, [fx,fz]=C.at(0,3), g0=groundH(C.x,C.z), g1=groundH(fx,fz), k=dt?1-Math.exp(-dt*10):1;
  C.y=lerp(C.y,g0,k); C.pitch=lerp(C.pitch,-Math.atan2(g1-g0,3),k);
}
function parkCart(x,z,heading){
  for(const r of [0,2,4,6,9,12]) for(let a=0;a<12;a++){ const ang=a/12*6.283, px=x+Math.sin(ang)*r, pz=z+Math.cos(ang)*r;
    for(const dh of [0,1.57,-1.57,3.14]) if(cartFits(px,pz,heading+dh) && Math.hypot(px-hero.x,pz-hero.z)>3.2){ cart.x=px; cart.z=pz; cart.heading=heading+dh; cart.v=0; cartSettle(0); return true; }
    if(!r) break; }
  return false;
}
var toastT;
function toast(s){ const d=$('toast'); d.textContent=s; d.style.opacity=1; toastT=2.6; }
var ENTRY;
// where he stands behind the open tail of the car
function useCart(){
  if(!cart) return;
  if(ride.state==='on'){ if(Math.abs(cart.v)>.8){ toast('Slow down first'); return; }
    const [x,z]=cart.at(0,ENTRY); if(blocked(x,z)||groundH(x,z)<-.3){ toast('No room to step down here'); return; }
    cart.v=0; ride.state='dismount'; ride.t=0; return; }
  if(ride.state!=='off'||hero.swimming||hero.air) return;
  const d=Math.hypot(hero.x-cart.x,hero.z-cart.z);
  if(d>7){ if(!parkCart(hero.x+Math.sin(hero.heading)*5,hero.z+Math.cos(hero.heading)*5,hero.heading)) toast('No room for the chariot here'); else toast('Your chariot is here'); return; }
  // walk round to the open tail, never through the horses
  const [lx,lz]=cart.local(hero.x,hero.z); ride.way=[];
  if(lz>-1.3){ const side=lx<0?-1:1; if(lz>.9) ride.way.push([side*2.1,lz]); ride.way.push([side*1.9,-1.9]); }
  ride.way.push([0,ENTRY]); ride.state='walk'; ride.wait=0; hero.kneel=false;
}
/* ── driving: weight, a turning circle, and nothing driven through ── */
function driveCart(dt,ix,iy,mag,run){
  const C=cart; let want=0, turn=0;
  if(mag){
    const fx=-Math.sin(cam3.yaw), fz=-Math.cos(cam3.yaw), wx=fx*iy-fz*ix, wz=fz*iy+fx*ix, d=angleDiff(Math.atan2(wx,wz),C.heading);
    if(Math.abs(d)>2.5 && C.v<.6){ want=-1.4*mag; turn=-clamp(angleDiff(d,Math.PI),-1,1)*.5; }       // back up
    else { want=(run?10.5:5.2)*mag*(1-Math.min(.55,Math.abs(d)*.28)); turn=clamp(d*1.6,-1,1); }
  }
  C.v=damp(C.v,want,Math.abs(want)>Math.abs(C.v)?.9:1.8,dt); if(!mag&&Math.abs(C.v)<.08) C.v=0;
  const rate=turn*Math.min(1.25,Math.abs(C.v)*.3);
  C.turn=turn;
  const n=Math.max(1,Math.ceil(Math.abs(C.v)*dt/.15)), h=dt/n;
  for(let i=0;i<n&&C.v;i++){
    const hd=C.heading+rate*h, x=C.x+Math.sin(hd)*C.v*h, z=C.z+Math.cos(hd)*C.v*h;
    if(cartFits(x,z,hd)){ C.heading=hd; C.x=x; C.z=z; }
    else if(cartFits(x,z,hd+rate*h*3+.02)){ C.heading=hd+rate*h*3+.02; C.x=x; C.z=z; C.v*=.985; }        // glance off
    else if(cartFits(x,z,hd-.02)){ C.heading=hd-.02; C.x=x; C.z=z; C.v*=.985; }
    else { if(Math.abs(C.v)>1.5) toast('Blocked: steer back to reverse'); C.v=0; }
  }
}
/* returns true when the chariot is driving the knight's position instead of his own legs */
function moveRide(dt){
  if(!cart) return false;
  if(toastT>0 && (toastT-=dt)<=0) $('toast').style.opacity=0;
  cart.turn=cart.turn||0;
  if(ride.state==='off'){ cart.v=0; cartSettle(dt); ride.active=false; return false; }
  let ix=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+stick.x;
  let iy=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-stick.y;
  let mag=Math.hypot(ix,iy); if(mag>1){ ix/=mag; iy/=mag; mag=1; } if(mag<.12) mag=0;
  jumpQueued=false;
  if(ride.state==='walk'){
    if(mag>.5){ ride.state='off'; return false; }                          // the player changed their mind
    const [x,z]=cart.at(...ride.way[0]), dx=x-hero.x, dz=z-hero.z, d=Math.hypot(dx,dz), v=Math.min(2.15,d*5+.4);
    ride.wait+=dt;
    if(d<.1 || ride.wait>6){ ride.way.shift(); if(!ride.way.length){ ride.state='climb'; ride.t=0; ride.from=[hero.x,hero.y,hero.z,hero.heading]; hero.speed=hero.vx=hero.vz=0; return true; } }
    else { const s=Math.min(d,v*dt); hero.x+=dx/d*s; hero.z+=dz/d*s; hero.speed=v; hero.heading+=angleDiff(Math.atan2(dx,dz),hero.heading)*Math.min(1,dt*9); hero.y=walkH(hero.x,hero.z,hero.y); }
    hero.turn=0; return true;
  }
  ride.active=true; hero.swimming=false; hero.air=false; hero.speed=hero.vx=hero.vz=0; hero.turn=0; hero.wet=Math.max(0,hero.wet-dt*.07); KU.uWet.value=hero.wet;
  if(ride.state==='on') driveCart(dt,ix,iy,mag,keys.has('ShiftLeft')||keys.has('ShiftRight')||touchRun); else cart.v=0;
  cartSettle(dt);
  return true;
}
var CLIMB;
function ridePose(dt,t){
  if(!cart||(ride.state!=='climb'&&ride.state!=='on'&&ride.state!=='dismount')) return false;
  let s=1;
  if(ride.state!=='on'){
    const before=ride.t; ride.t+=dt; const u=clamp(ride.t/ride.T,0,1); s=ride.state==='climb'?u:1-u;
    for(const at of [.3,.62,.88]) if(before/ride.T<at&&u>=at) ride.steps++;          // boot on wood, plate on rail
    if(u>=1){ if(ride.state==='climb'){ ride.state='on'; toast('Push the stick to drive · RUN to gallop'); s=1; } else s=0; }
  }
  let i=0; while(i<CLIMB.length-2&&CLIMB[i+1][0]<s) i++;
  const a=CLIMB[i], b=CLIMB[i+1], f=ease((s-a[0])/(b[0]-a[0])), P=a.map((v,n)=>lerp(v,b[n],f));
  const [,lt,lk,la,rt,rk,ra,spine,sh,elb,rise,fwd]=P;
  const speed=Math.abs(cart.v), jolt=Math.abs(Math.sin(cart.anim/.5417*Math.PI*2))*clamp(speed/9,0,1)*(ride.state==='on'?1:0), lean=(cart.turn||0)*clamp(speed/8,0,1);
  const set=(bn,x,y=0,z=0)=>bn.rotation.set(x,y,z);
  [[lt,lk,la],[rt,rk,ra]].forEach(([th,kn,ft],n)=>{ const l=K.leg[n]; set(l.th,th-jolt*.16,0,l.sx*(.02+.09*fwd)); set(l.kn,kn+jolt*.32); set(l.ft,ft-jolt*.16,l.sx*.10); });
  set(K.hips,0,0,lean*.07); set(K.spine,spine*.65+jolt*.05,0,lean*.09); set(K.chest,spine*.35+Math.sin(t*1.6)*.006,-lean*.10,0);
  set(K.neck,-spine*.45,-lean*.18,0); set(K.head,-spine*.4-jolt*.04+Math.sin(t*.4)*.02,-lean*.25+(1-Math.min(1,speed))*Math.sin(t*.33)*.18*(s>.99?1:0),0);
  const snap=clamp((speed-5)/5,0,1)*Math.max(0,Math.sin(t*3.1))**6;           // a flick of the reins at the gallop
  K.arm.forEach((arm,n)=>{ set(arm.up,sh-snap*.22-jolt*.06+arm.sx*lean*.12,0,arm.sx*.05); set(arm.el,elb+snap*.3+jolt*.08); set(arm.hand,0,-arm.sx*1.1*fwd,0); });

  // tail of the car -> up onto the deck -> forward to the reins
  const lz=lerp(ENTRY,.27,fwd), [x,z]=cart.at(0,lz), ground=walkH(x,z,cart.y+.3), deck=cart.y+cart.floor+cart.bob+Math.sin(-cart.pitch)*lz;
  let px=x, pz=z, py=lerp(walkH(...cart.at(0,ENTRY),cart.y+.3),deck,rise), head=cart.heading;
  if(ride.state==='climb' && ride.from){ const k=ease(s/.16); px=lerp(ride.from[0],x,k); pz=lerp(ride.from[2],z,k); py=lerp(ride.from[1],py,k); head=ride.from[3]+angleDiff(cart.heading,ride.from[3])*k; }
  hero.x=px; hero.y=py; hero.z=pz; hero.heading=head;
  K.root.position.set(px,py,pz); K.root.rotation.y=head;
  K.hips.position.set(0,K.hipY,0); K.root.updateMatrixWorld(true);
  let low=1e9; for(const l of K.leg) for(const o of [l.heel,l.toe]){ o.getWorldPosition(sole); low=Math.min(low,sole.y-py); }
  K.hips.position.y-=low; hero.off=0;
  if(ride.state==='dismount' && ride.t>=ride.T){ ride.state='off'; ride.active=false; hero.y=ground; }
  return true;
}
var cast;
var WHITE_TEX;

GHV.push(async()=>{
/* can the whole rig stand here? wheels, pole and both horses */
FOOT=[[0,-1,.5],[0,0,1.0],[0,1.6,.3],[-.67,3,.6],[.67,3,.6],[0,4,.6]];
toastT=0;
ENTRY=-1.65;
/* ── how he climbs in, stands to drive, and steps back down ── */
// s, left thigh/knee/ankle, right thigh/knee/ankle, spine, shoulder, elbow, rise (0 ground, 1 deck), forward (0 tail, 1 reins)
CLIMB=[
  [0.00, 0,.05,0,          0,.05,0,          .02, -.05,-.10, 0,   0],
  [0.16, -.35,.55,-.2,     -.2,.45,-.25,     .28, -.95,-.55, 0,   0],
  [0.34, -1.55,1.80,-.20,  .06,.14,-.18,     .34, -1.15,-.45,0,   .03],
  [0.55, -1.15,1.45,-.25,  .30,.85,.35,      .50, -.80,-1.00,.55, .34],
  [0.72, -.25,.45,-.18,    -.95,1.65,-.15,   .30, -.65,-1.05,1,   .55],
  [0.87, .16,.25,-.30,     -.45,.45,-.05,    .14, -.55,-1.00,1,   .82],
  [1.00, -.20,.34,-.14,    .04,.24,-.24,     .12, -.58,-.92, 1,   1]];
/* ═════════════ Chapter 1 cast: tiger, sworn brother, queen, villagers and bandits ═════════════ */
cast={list:[],ready:false,said:0,roarT:0};
WHITE_TEX=null;
});
