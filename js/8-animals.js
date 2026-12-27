'use strict';
async function loadGlb(name){
  const bin=atob($('glb-'+name).textContent.trim()), a=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) a[i]=bin.charCodeAt(i);
  return new GLTFLoader().parseAsync(a.buffer,'');
}
function dress(root,metal,rough){
  if(!WHITE_TEX){ WHITE_TEX=new THREE.DataTexture(new Uint8Array([128,128,128,255]),1,1); WHITE_TEX.needsUpdate=true; }
  const made=new Map();
  root.traverse(o=>{ if(!o.isMesh) return; o.frustumCulled=false; o.layers.enable(1);
    const u={uMap:{value:o.material.map||o.material.emissiveMap||WHITE_TEX},uSoft:{value:0}};
    if(!made.has(o.material)) made.set(o.material,[mat(V_CART,F_CART,{...u,uMetal:{value:metal},uRough:{value:rough},uWet:{value:0}},{side:THREE.DoubleSide}),
      new THREE.ShaderMaterial({uniforms:u,vertexShader:V_CART,fragmentShader:D_CART,side:THREE.DoubleSide})]);
    const [m,d]=made.get(o.material); o.material=m; knightMeshes.push(o); depthMats.push(d); });
}
function measure(obj){
  const b=new THREE.Box3(), v=new THREE.Vector3(); obj.updateMatrixWorld(true);
  obj.traverse(o=>{ if(o.isMesh&&o.visible){ const n=o.geometry.attributes.position.count; for(let i=0;i<n;i+=3){ o.getVertexPosition(i,v); b.expandByPoint(v.applyMatrix4(o.matrixWorld)); } } });
  return b;
}
/* scale to a real height, feet on the ground, centred on the spot */
function actor(model,height,mixer){
  const inner=new THREE.Group(), group=new THREE.Group(); inner.add(model); group.add(inner); group.rotation.order='YXZ';
  if(mixer) mixer.update(0);
  const b=measure(inner), k=height/(b.max.y-b.min.y), c=b.getCenter(new THREE.Vector3());
  inner.scale.setScalar(k); inner.position.set(-c.x*k,-b.min.y*k,-c.z*k); scene.add(group);
  const a={group,mixer,acts:{},cur:null,x:0,y:0,z:0,heading:0,v:0,pitch:0,t:Math.random()*9};
  a.play=(name,fade=.3,rate=1)=>{ const n=a.acts[name]; if(!n) return; n.timeScale=rate; if(a.cur===n) return; n.reset().setEffectiveWeight(1).fadeIn(fade).play(); if(a.cur) a.cur.fadeOut(fade); a.cur=n; };
  cast.list.push(a); return a;
}
/* take out any drift a clip has, so the body moves only when the game moves it */
function inPlace(clip){
  for(const tr of clip.tracks){ if(!tr.name.endsWith('.position')) continue; const v=tr.values, n=tr.times.length; if(n<2) continue;
    for(let c=0;c<3;c++){ const d=v[(n-1)*3+c]-v[c]; if(Math.abs(d)<1e-3) continue; for(let i=0;i<n;i++) v[i*3+c]-=d*(tr.times[i]-tr.times[0])/(tr.times[n-1]-tr.times[0]); } }
  return clip;
}
var BONES;
var clean;
function findBone(root,...names){
  let hit=null; const want=names.map(clean);
  root.traverse(o=>{ if(hit) return; const n=clean(o.name); for(const w of want) if(n===w||n.replace(/\d+$/,'')===w||n==='mixamorig'+w||n.replace(/\d+$/,'')==='mixamorig'+w){ hit=o; return; } });
  return hit;
}
function bindPose(root){
  const inv=new Map(); root.traverse(o=>{ if(o.isSkinnedMesh) o.skeleton.bones.forEach((b,i)=>{ if(!inv.has(b)) inv.set(b,o.skeleton.boneInverses[i]); }); });
  root.updateMatrixWorld(true);
  root.traverse(o=>{ if(!inv.has(o)) return; const w=inv.get(o).clone().invert(); o.matrix.copy(o.parent.matrixWorld).invert().multiply(w); o.matrix.decompose(o.position,o.quaternion,o.scale); o.updateMatrixWorld(true); });
  root.updateMatrixWorld(true);
}
function retarget(moves,model,names){
  const src=moves.scene, mix=new THREE.AnimationMixer(src), V=()=>new THREE.Vector3(), Qt=()=>new THREE.Quaternion();
  const clip=n=>moves.animations.find(c=>c.name===n);
  mix.clipAction(clip('A_TPose')).play(); mix.update(0); src.updateMatrixWorld(true);
  bindPose(model);
  const rows=[];
  for(const [s,mx,hu,next] of BONES){ const S=findBone(src,'DEF-'+s), T=findBone(model,mx,hu); if(S&&T) rows.push({s,next,S,T,S0:S.getWorldQuaternion(Qt()),T0:T.getWorldQuaternion(Qt()),L0:T.quaternion.clone()}); }
  const row=s=>rows.find(r=>r.s===s), pos=o=>o.getWorldPosition(V());
  const sl=pos(row('upper_armL').S).sub(pos(row('upper_armR').S)).setY(0).normalize(), tl=pos(row('upper_armL').T).sub(pos(row('upper_armR').T)).setY(0).normalize();
  const Y=Qt().setFromUnitVectors(sl,tl), Yi=Y.clone().invert();
  for(const r of rows){ const n=r.next&&row(r.next); r.A=Qt(); if(n) r.A.setFromUnitVectors(pos(n.T).sub(pos(r.T)).normalize(), pos(n.S).sub(pos(r.S)).normalize().applyQuaternion(Y)); }
  const hips=row('hips'), sh0=pos(hips.S), th0=pos(hips.T), ratio=th0.y/sh0.y, hipsBind=hips.T.position.clone();
  // parents before children
  const depth=o=>{ let d=0; while(o.parent){ o=o.parent; d++; } return d; }; rows.sort((a,b)=>depth(a.T)-depth(b.T));
  const out={};
  for(const name of names){
    const c=clip(name); if(!c) continue;
    mix.stopAllAction(); mix.clipAction(c).reset().play();
    const n=Math.max(2,Math.ceil(c.duration*30)+1), times=new Float32Array(n), q=rows.map(()=>new Float32Array(n*4)), hp=new Float32Array(n*3);
    for(let f=0;f<n;f++){
      const t=c.duration*f/(n-1); times[f]=t; mix.setTime(Math.min(t,c.duration-1e-4)); src.updateMatrixWorld(true);
      const p=pos(hips.S).sub(sh0).applyQuaternion(Y).multiplyScalar(ratio); p.x*=.3; p.z*=.3; p.add(th0);
      hips.T.position.copy(hips.T.parent.worldToLocal(p)); hips.T.updateMatrixWorld(true); hips.T.position.toArray(hp,f*3);
      rows.forEach((r,i)=>{ const delta=Y.clone().multiply(r.S.getWorldQuaternion(Qt()).multiply(r.S0.clone().invert())).multiply(Yi);
        const w=delta.multiply(r.A).multiply(r.T0);
        r.T.quaternion.copy(r.T.parent.getWorldQuaternion(Qt()).invert().multiply(w)); r.T.updateMatrixWorld(true); r.T.quaternion.toArray(q[i],f*4); });
    }
    const tracks=rows.map((r,i)=>new THREE.QuaternionKeyframeTrack(r.T.uuid+'.quaternion',times,q[i]));
    tracks.push(new THREE.VectorKeyframeTrack(hips.T.uuid+'.position',times,hp));
    out[name]=new THREE.AnimationClip(name,c.duration,tracks);
    for(const r of rows){ r.T.quaternion.copy(r.L0); } hips.T.position.copy(hipsBind); model.updateMatrixWorld(true);
  }
  return out;
}
function library(model,moves,list,height){
  const clips=retarget(moves,model,list), mixer=new THREE.AnimationMixer(model);
  const acts={}; for(const k in clips) acts[k]=mixer.clipAction(clips[k]);
  if(acts.Idle_Loop) acts.Idle_Loop.play();
  const a=actor(model,height,mixer); a.acts=acts; a.cur=acts.Idle_Loop||null; return a;
}
var UE;
function renameBones(root){ root.traverse(o=>{ const n=UE[o.name.replace(/_\d+$/,'').toLowerCase()]; if(n) o.name=n; }); }
/* sword in the right fist, shield on the left arm */
function arm(a,pack){
  const parts=[]; pack.updateMatrixWorld(true);
  pack.traverse(o=>{ if(!o.isMesh) return; const g=o.geometry.clone().applyMatrix4(o.matrixWorld); g.computeBoundingBox();
    const d=g.boundingBox.getSize(new THREE.Vector3()).toArray(), sorted=[...d].sort((x,y)=>y-x); parts.push({g,d,m:o.material,thin:sorted[0]/Math.max(sorted[1],1e-6)}); });
  if(parts.length<2) return;
  parts.sort((x,y)=>y.thin-x.thin); const [sw,sh]=parts, V=(i)=>new THREE.Vector3().setComponent(i,1);
  // sword: long axis, with the cross-guard end as the grip
  const long=sw.d.indexOf(Math.max(...sw.d)), p=sw.g.attributes.position, bb=sw.g.boundingBox, lo=bb.min.getComponent(long), len=sw.d[long];
  const c=bb.getCenter(new THREE.Vector3()); let wide=0, at=0;
  for(let i=0;i<p.count;i++){ const v=new THREE.Vector3().fromBufferAttribute(p,i), t=(v.getComponent(long)-lo)/len; v.sub(c).setComponent(long,0); if(v.length()>wide){ wide=v.length(); at=t; } }
  const flip=at>.5, grip=c.clone().setComponent(long,flip?lo+len*.9:lo+len*.1); sw.g.translate(-grip.x,-grip.y,-grip.z);
  const sword=new THREE.Mesh(sw.g,sw.m); sword.scale.setScalar(1.05/len);
  const axis=V(long).multiplyScalar(flip?-1:1), aim=new THREE.Vector3(0,-.45,.9).normalize(); sword.quaternion.setFromUnitVectors(axis,aim);
  // shield: its thinnest axis faces out from the left arm
  const flat=sh.d.indexOf(Math.min(...sh.d)), sc=sh.g.boundingBox.getCenter(new THREE.Vector3()); sh.g.translate(-sc.x,-sc.y,-sc.z);
  const shield=new THREE.Mesh(sh.g,sh.m); shield.scale.setScalar(.75/Math.max(...sh.d)); shield.quaternion.setFromUnitVectors(V(flat),new THREE.Vector3(.95,0,.3).normalize());
  const g=new THREE.Group(); g.add(sword,shield); dress(g,.5,.5); a.group.add(sword,shield);
  const hand=findBone(a.group,'RightHand'), fore=findBone(a.group,'LeftForeArm'), v=new THREE.Vector3();
  a.gear=()=>{ a.group.updateMatrixWorld(true);
    if(hand) sword.position.copy(a.group.worldToLocal(hand.getWorldPosition(v)));
    if(fore){ shield.position.copy(a.group.worldToLocal(fore.getWorldPosition(v))); shield.position.x+=.09; } };
}
/* the fire: shape-key flames that glow */
function flames(root){
  const made=new Map();
  root.traverse(o=>{ if(!o.isMesh) return; const m=o.material, glow=m.emissive&&(m.emissive.r+m.emissive.g+m.emissive.b)>.05;
    if(!glow) return; o.userData.glow=true; o.frustumCulled=false;
    if(!made.has(m)) made.set(m,new THREE.ShaderMaterial({uniforms:{uCol:{value:m.emissive.clone()}},side:THREE.DoubleSide,
      vertexShader:`#include <morphtarget_pars_vertex>
      void main(){ vec3 transformed=position;
        #include <morphtarget_vertex>
        gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.); }`,
      fragmentShader:`uniform vec3 uCol; void main(){ gl_FragColor=vec4(uCol*3.5,1.); }`}));
    o.material=made.get(m); });
}
/* open ground near a wished-for point */
function spot(x,z){
  for(let r=0;r<=30;r+=2) for(let i=0;i<16;i++){ const an=i/16*6.283, px=x+Math.sin(an)*r, pz=z+Math.cos(an)*r, g=groundH(px,pz);
    if(g>.15&&!blocked(px,pz)&&!inCabin(px,pz,1.5)&&!onDock(px,pz,1)&&Math.abs(groundH(px+1,pz)-g)<.35&&Math.abs(groundH(px,pz+1)-g)<.35) return [px,pz]; if(!r) break; }
  return [x,z];
}
/* a level patch a long walk away */
function farSpot(cx,cz){
  for(let r=0;r<=120;r+=8) for(let i=0;i<24;i++){ const an=i/24*6.283, x=cx+Math.sin(an)*r, z=cz+Math.cos(an)*r, g=groundH(x,z);
    if(g>.15&&!blocked(x,z)&&[[10,0],[-10,0],[0,10],[0,-10]].every(([a,b])=>Math.abs(groundH(x+a,z+b)-g)<1.2&&groundH(x+a,z+b)>.15)) return [x,z]; if(!r) break; }
  return [cx,cz];
}
function place(a,x,z,heading){ a.x=x; a.z=z; a.y=walkH(x,z,30); a.heading=heading; a.group.position.set(x,a.y,z); a.group.rotation.set(0,heading,0); }
async function loadCast(){
  const step=async(label,fn)=>{ try{ say(label); await tick(); await fn(); }catch(e){ console.error(label,e); } };
  let moves=null;
  await step('Waking the tiger…',async()=>{ const g=await loadGlb('tiger'); dress(g.scene,0,.8);
    const mixer=new THREE.AnimationMixer(g.scene), acts={}; for(const c of g.animations) acts[c.name]=mixer.clipAction(inPlace(c));
    acts['01_Idle'].play(); const a=actor(g.scene,1.22,mixer); a.acts=acts; a.cur=acts['01_Idle']; acts['05_Roar'].setLoop(THREE.LoopOnce,1);
    a.kind='tiger'; cast.tiger=a; const [x,z]=spot(hero.x-1.8,hero.z+.6); place(a,x,z,hero.heading); });
  const post=farSpot(20,250);
  await step('Raising the watchtower…',async()=>{ const g=await loadGlb('tower'); dress(g.scene,0,.9); const a=actor(g.scene,12,null); a.kind='prop'; cast.tower=a;
    const [x,z]=spot(post[0]+9,post[1]-7); place(a,x,z,0); const w=new THREE.Box3().setFromObject(a.group).getSize(new THREE.Vector3()); addSolid(x,z,Math.min(3,Math.max(w.x,w.z)*.4)); });
  await step('Lighting the campfire…',async()=>{ const g=await loadGlb('camp'); flames(g.scene);
    const hot=[]; g.scene.traverse(o=>{ if(o.userData.glow) hot.push(o); }); const rest=hot.map(o=>o.parent); hot.forEach(o=>o.userData.keep=o.material);
    dress(g.scene,0,.9); for(const o of hot){ o.material=o.userData.keep; const k=knightMeshes.indexOf(o); if(k>=0){ knightMeshes.splice(k,1); depthMats.splice(k,1); } }
    const mixer=new THREE.AnimationMixer(g.scene); for(const c of g.animations) mixer.clipAction(c).play();
    const a=actor(g.scene,.9,mixer); a.kind='prop'; cast.camp=a; const [x,z]=spot(CABIN.x+7,CABIN.z+9); place(a,x,z,0); addSolid(x,z,.6); });
  await step('Saddling the horse…',async()=>{ const g=await loadGlb('horse'); dress(g.scene,.05,.75);
    const mixer=new THREE.AnimationMixer(g.scene), acts={}; for(const c of g.animations) acts[c.name.split('|')[1]]=mixer.clipAction(inPlace(c));
    acts['1 Ilde'].play(); const a=actor(g.scene,2.2,mixer); a.acts=acts; a.cur=acts['1 Ilde']; a.kind='horse'; a.wait=6; cast.horse=a;
    const [x,z]=spot(CABIN.x+11,CABIN.z+10); place(a,x,z,.8); addSolid(x,z,.8); });
  cast.ready=true;
  setTimeout(()=>toast('Your tiger is with you. Press T to call him. The land now goes on for ever.'),2500);
}
/* walk toward a point, around whatever stops him; returns the speed actually made */
function go(a,tx,tz,speed,dt){
  const dx=tx-a.x, dz=tz-a.z, d=Math.hypot(dx,dz); if(d<.05||speed<=0) return 0;
  const want=Math.atan2(dx,dz), step=Math.min(speed*dt,d);
  for(const off of [0,.6,-.6,1.3,-1.3]){ const h=want+off, x=a.x+Math.sin(h)*step, z=a.z+Math.cos(h)*step;
    if(blocked(x,z)||groundH(x,z)<-.45||inCabin(x,z,.2)) continue;
    a.x=x; a.z=z; a.heading+=angleDiff(h,a.heading)*Math.min(1,dt*7); return step/dt; }
  return 0;
}
function follow(a,side,back,max,dt){
  const riding=ride.active&&cart, hx=riding?cart.x:hero.x, hz=riding?cart.z:hero.z, hd=riding?cart.heading:hero.heading;
  const k=riding?2.3:1, tx=hx+Math.cos(hd)*side*k-Math.sin(hd)*back*k, tz=hz-Math.sin(hd)*side*k-Math.cos(hd)*back*k, d=Math.hypot(tx-a.x,tz-a.z);
  if(d>28 && groundH(tx,tz)>.1 && !blocked(tx,tz)){ a.x=tx; a.z=tz; a.v=0; return; }
  const moving=(riding?Math.abs(cart.v):hero.speed)>.4;
  let want=d<(moving?.25:.9)?0:Math.min(max,d*1.5+(moving?(riding?Math.abs(cart.v):hero.speed)*.55:0));
  a.v=damp(a.v,want,5,dt); if(a.v<.12) a.v=0;
  a.v=go(a,tx,tz,a.v,dt);
  if(!a.v) a.heading+=angleDiff(hd,a.heading)*Math.min(1,dt*1.5);
}
function settle(a,dt,half){
  a.y=lerp(a.y,walkH(a.x,a.z,a.y+.6),Math.min(1,dt*12));
  if(half){ const s=Math.sin(a.heading), c=Math.cos(a.heading), f=groundH(a.x+s*half,a.z+c*half), b=groundH(a.x-s*half,a.z-c*half); a.pitch=damp(a.pitch,clamp(-Math.atan2(f-b,half*2),-.4,.4),6,dt); }
  a.group.position.set(a.x,a.y,a.z); a.group.rotation.set(a.pitch,a.heading,0);
}
function roar(){
  const t=cast.tiger; if(!t||cast.roarT>0) return;
  cast.roarT=t.acts['05_Roar'].getClip().duration; t.v=0; t.play('05_Roar',.2);
}
function tigerButton(){
  const t=cast.tiger; if(!t) return;
  cast.roarT=0;
  const d=Math.hypot(t.x-hero.x,t.z-hero.z);
  if(d<3.5){ roar(); toast('Your tiger roars'); return; }
  if(d>30){ const [x,z]=spot(hero.x-Math.sin(hero.heading)*14,hero.z-Math.cos(hero.heading)*14); place(t,x,z,hero.heading); }
  cast.call=7; toast('Your tiger is coming');
}
function gait(a){ if(a.v<.15) a.play('01_Idle'); else if(a.v<2.3) a.play('02_Walk',.3,clamp(a.v/1.25,.6,1.8)); else if(a.v<5.2) a.play('03_Trot',.3,clamp(a.v/3.2,.8,1.5)); else a.play('04_Gallop',.25,clamp(a.v/7,.8,1.5)); }
function stepCast(dt,t){
  if(!cast.ready) return;
  cast.roarT-=dt;
  for(const a of cast.list){
    const far=Math.hypot(a.x-hero.x,a.z-hero.z);
    if(a.kind==='tiger'){
      if(cast.call>0){
        cast.call-=dt;
        a.v=far>2.4?go(a,hero.x,hero.z,Math.min(9,2+far),dt):0; gait(a);
        if(far<=2.4){ cast.call=0; a.heading=Math.atan2(hero.x-a.x,hero.z-a.z); roar(); }
        else if(!a.v||cast.call<=0){ const [x,z]=spot(hero.x-Math.sin(hero.heading)*2.2,hero.z-Math.cos(hero.heading)*2.2); place(a,x,z,hero.heading); cast.call=0; roar(); }
      } else if(cast.roarT<=0){ follow(a,-1.7,.5,ride.active?11:8,dt); gait(a); }
      settle(a,dt,.8);
    } else if(a.kind==='horse'){
      a.wait-=dt; if(a.wait<=0){ const eat=a.cur!==a.acts['6 Eat']; a.play(eat?'6 Eat':'1 Ilde',.6); a.wait=eat?7:9; }
    }
    a.group.visible=far<(a===cast.tower?450:85);
    // distant animations tick less often
    a.t+=dt; if(a.mixer && far<70 && (far<25||a.t>.066)){ a.mixer.update(a.t); a.t=0; if(a.gear) a.gear(); } else if(far>=70) a.t=0;
  }
}
/* ═════════════ start up, a step at a time so the page never locks ═════════════ */
// base64 → bytes, decoded by the browser off the main loop where it can be
async function unb64(s){
  try{ return new Uint8Array(await (await fetch('data:application/octet-stream;base64,'+s)).arrayBuffer()); }
  catch(e){ const bin=atob(s), a=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) a[i]=bin.charCodeAt(i); return a; }
}
var say;
var saved;

GHV.push(async()=>{
/* ── lend the library's moves to a model with a different skeleton ── */
BONES=[ // [source, mixamo, humanoid names, next source bone]
  ['hips','Hips','Hips',null],['spine001','Spine','Spine','spine002'],['spine002','Spine1','Chest','spine003'],['spine003','Spine2','UpperChest',null],['neck','Neck','Neck','head'],['head','Head','Head',null],
  ...['L','R'].flatMap(s=>{ const L=s==='L'?'Left':'Right'; return [
    ['shoulder'+s,L+'Shoulder',L+'Shoulder','upper_arm'+s],['upper_arm'+s,L+'Arm',L+'UpperArm','forearm'+s],['forearm'+s,L+'ForeArm',L+'LowerArm','hand'+s],['hand'+s,L+'Hand',L+'Hand',null],
    ['thigh'+s,L+'UpLeg',L+'UpperLeg','shin'+s],['shin'+s,L+'Leg',L+'LowerLeg','foot'+s],['foot'+s,L+'Foot',L+'Foot','toe'+s],['toe'+s,L+'ToeBase',L+'Toes',null]]; })];
clean=n=>n.toLowerCase().replace(/[^a-z0-9]/g,'');
/* the armour uses game-engine bone names: give them the names the move library knows */
UE={pelvis:'Hips',spine_01:'Spine',spine_02:'Spine1',spine_03:'Spine2',neck_01:'Neck',head:'Head'};
;for(const [k,v] of [['clavicle','Shoulder'],['upperarm','Arm'],['lowerarm','ForeArm'],['hand','Hand'],['thigh','UpLeg'],['calf','Leg'],['foot','Foot'],['ball','ToeBase']]){ UE[k+'_l']='Left'+v; UE[k+'_r']='Right'+v; }
say=s=>{ msg.textContent=s; };
saved='high';
;try{ saved=localStorage.getItem('valleyQuality2')||'high'; }catch(e){}
});
