'use strict';
/* ═════════════ Chapter 1: the tigress, the cub and the hunt ═════════════ */
var G={stage:0,hp:100,paused:true,atk:null,bowT:0,bowCd:0,dodgeT:0,dodgeCd:0,block:false,mounted:false,hspeed:0,foes:[],arrows:[],flash:0,pet:null,msgT:0};
var SPECIES={
  tigress:{glb:'tiger', h:1.22,hp:120,dmg:16,reach:2.2,walk:1.4,run:6.5,see:40,
    idle:'01_Idle',walkC:'02_Walk',runC:'04_Gallop',atk:'05_Roar',die:null},
  deer:{glb:'deer', h:1.55,hp:30,dmg:0,reach:0,walk:1.1,run:7.5,see:13,idle:/Idle/i,walkC:/walk/i,runC:/run/i},
  boar:{glb:'boar', h:1.0,hp:70,dmg:15,reach:1.6,walk:1.1,run:7,see:16,idle:/Idle_1|Eat/,walkC:/Walk/,runC:/Run_F/,atk:/Attack_F/,die:/Death/},
  wolf:{glb:'wolf', h:1.0,hp:50,dmg:9,reach:1.7,walk:1.5,run:5.5,see:24,idle:/PatrolIdle/,walkC:/Walk/,runC:/Trot/,atk:/Bite/},
  bear:{glb:'bear', h:1.75,hp:280,dmg:24,reach:2.6,walk:1.4,run:5,see:26,idle:/Stand_Idle/,walkC:/Walk$/,runC:/Run$/,atk:/StandAngry_01_High/,die:/Death/}
};
var STAGES=[
  {q:'A tigress guards her ground. Defend yourself.',foe:'tigress',n:1,at:[0,26]},
  {q:'Find her cub near where she fell.'},
  {q:'Carry the cub home to the cabin.'},
  {q:'Hunt deer for the winter. Walk softly, use the bow (Q).',foe:'deer',n:3,at:[35,95]},
  {q:'Wild boar are tearing up the meadow. Dodge the charge (C).',foe:'boar',n:2,at:[-80,135]},
  {q:'A wolf pack has come down. Let your tiger help (T).',foe:'wolf',n:3,at:[65,225]},
  {q:'The great bear. Finish what you started.',foe:'bear',n:1,at:[0,340]},
  {q:'The valley is yours. Roam as you like.'}
];
function snd(n){ try{ const a=new Audio('sounds/'+n+'.mp3'); a.volume=.8; a.play().catch(()=>{}); }catch(e){} }

/* a painted coat for models that came without a picture */
function coat(base,light,dark){
  const c=document.createElement('canvas'); c.width=c.height=512; const g=c.getContext('2d'), r=rng(base.length+light.charCodeAt(1));
  g.fillStyle=base; g.fillRect(0,0,512,512);
  for(let i=0;i<9000;i++){ g.strokeStyle=r()<.5?light:dark; g.globalAlpha=.18+r()*.3; g.lineWidth=1+r()*1.5; const x=r()*512,y=r()*512;
    g.beginPath(); g.moveTo(x,y); g.lineTo(x+(r()-.5)*5,y+4+r()*9); g.stroke(); }
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.flipY=false; t.wrapS=t.wrapT=THREE.RepeatWrapping; return t;
}
var COATS;
function paint(root,kind){
  if(kind!=='deer'&&kind!=='boar') return;
  if(!COATS) COATS={deer:coat('#8b5a32','#b98a58','#5c3818'),horn:coat('#a58d68','#d8c49c','#6e5a3c'),boar:coat('#3d2e23','#6b5644','#17100b'),black:coat('#0e0b09','#1c1611','#050403')};
  root.traverse(o=>{ if(!o.isMesh) return; const n=o.material.name; o.material=o.material.clone();
    o.material.map=kind==='boar'?COATS.boar:/eye/i.test(n)?COATS.black:/jiao/i.test(n)?COATS.horn:COATS.deer; });
}

async function beast(kind,glb,height){
  const g=await loadGlb(glb); paint(g.scene,kind); dress(g.scene,0,.85);
  const mixer=new THREE.AnimationMixer(g.scene), acts={}; for(const c of g.animations) acts[c.name]=mixer.clipAction(inPlace(c));
  // turn the model so that its head points the way it walks
  g.scene.updateMatrixWorld(true);
  let head=null, root=null; g.scene.traverse(o=>{ if(o.isBone){ if(!head&&/head/i.test(o.name)) head=o; if(!root&&/pelvis|hips|root|spine/i.test(o.name)&&!/joint$/i.test(o.name)) root=o; } });
  if(head&&root){ const a=head.getWorldPosition(new THREE.Vector3()), b=root.getWorldPosition(new THREE.Vector3());
    if(Math.hypot(a.x-b.x,a.z-b.z)>1e-3) g.scene.rotation.y=-Math.round(Math.atan2(a.x-b.x,a.z-b.z)/(Math.PI/2))*(Math.PI/2); }
  const first=Object.values(acts)[0]; if(first) first.play();
  const a=actor(g.scene,height,mixer); a.acts=acts; a.cur=first; a.group.visible=false; return a;
}
function clip(a,want){ if(!want) return null; return typeof want==='string'?(a.acts[want]?want:null):Object.keys(a.acts).find(n=>want.test(n))||null; }
function show(a,name,rate=1,fade=.25){ if(name) a.play(name,fade,rate); }
function once(a,name){ if(!name) return; const c=a.acts[name]; c.setLoop(THREE.LoopOnce,1); c.clampWhenFinished=true; a.cur=null; for(const k in a.acts) if(k!==name) a.acts[k].fadeOut(.15); a.play(name,.15,1); }

/* ── pictures on top of the game ── */
var UI={};
function makeUI(){
  const add=(id,css,html='')=>{ const d=document.createElement('div'); d.id=id; d.style.cssText=css; d.innerHTML=html; document.body.appendChild(d); return d; };
  const box='position:fixed;border-radius:12px;background:rgba(14,16,24,.62);color:#f3dfc0;font:600 13px system-ui,sans-serif;padding:8px 12px;z-index:3;';
  UI.quest=add('quest',box+'left:8px;top:8px;max-width:270px');
  UI.foe=add('foebar',box+'left:50%;top:30%;transform:translateX(-50%);min-width:170px;text-align:center;display:none');
  UI.red=add('hurt','position:fixed;inset:0;pointer-events:none;box-shadow:inset 0 0 140px 40px #a00;opacity:0;z-index:2');
  UI.acts=add('acts','position:fixed;left:8px;bottom:52px;display:flex;gap:6px;z-index:3');
  for(const [label,fn] of [['⚔️ F Strike',()=>strike(false)],['🗡️ G Heavy',()=>strike(true)],['🏹 Q Bow',shoot],['↩️ C Dodge',dodge],['🐴 H Horse',horseButton],['↻ Restart',restart]]){
    const b=document.createElement('button'); b.textContent=label; b.style.cssText='font:600 12px system-ui,sans-serif;color:#e9c9a0;background:rgba(14,16,24,.6);border:1px solid rgba(233,201,160,.25);border-radius:14px;padding:7px 10px;cursor:pointer'; b.onclick=()=>{ fn(); b.blur(); }; UI.acts.appendChild(b); }
  UI.scene=add('scene','position:fixed;inset:0;background:#05060a;color:#f3dfc0;display:none;z-index:9;align-items:center;justify-content:center;text-align:center;font:600 22px/1.6 Georgia,serif;padding:30px;cursor:pointer');
}
/* plays videos/<name>.mp4 when you have put one there, otherwise shows the words */
function scene_(name,words,done){
  G.paused=true; keys.clear(); const s=UI.scene; s.innerHTML=''; s.style.display='flex';
  let over=false, timer=0;
  const end=()=>{ if(over) return; over=true; clearTimeout(timer); s.style.display='none'; s.innerHTML=''; G.paused=false; if(done) done(); };
  const card=()=>{ if(over) return; s.innerHTML='<div>'+words+'<div style="font:13px system-ui;opacity:.6;margin-top:18px">click to continue</div></div>'; timer=setTimeout(end,7000); };
  const v=document.createElement('video'); v.style.cssText='width:100%;height:100%;object-fit:contain'; v.playsInline=true;
  v.onended=end; v.onerror=card; v.src='videos/'+name+'.mp4'; s.appendChild(v); v.play().catch(card);
  s.onclick=end;
}

/* ── story ── */
function save(){ try{ localStorage.setItem('ghv-stage',G.stage); }catch(e){} }
function restart(){ try{ localStorage.removeItem('ghv-stage'); }catch(e){} begin(0); }
function begin(n){
  G.stage=n; G.hp=100; save();
  for(const f of G.foes) f.a.group.visible=false; G.foes=[]; UI.foe.style.display='none';
  const s=STAGES[n], grown=n>=3;
  cast.tiger.group.visible=grown; G.cub.group.visible=n===2;
  if(n<2) G.cub.group.visible=false;
  if(grown){ const [x,z]=spot(hero.x-1.8,hero.z+.6); place(cast.tiger,x,z,hero.heading); }
  if(n===1){ if(!G.den) G.den=spot(hero.x+3,hero.z+10); const c=G.cub; place(c,G.den[0],G.den[1],3.1); c.group.visible=true; }
  if(n===2) { const [x,z]=spot(hero.x-1,hero.z-1); place(G.cub,x,z,hero.heading); }
  if(s.foe){
    const [bx,bz]=n===0?spot(hero.x+s.at[0],hero.z+s.at[1]):farSpot(s.at[0],s.at[1]); G.home=[bx,bz];
    for(let i=0;i<s.n;i++){ const a=G.pool[s.foe][i], sp=SPECIES[s.foe], [x,z]=spot(bx+(i-(s.n-1)/2)*4,bz+(i%2)*3);
      place(a,x,z,Math.atan2(hero.x-x,hero.z-z)); a.group.visible=true; a.group.rotation.z=0; for(const k in a.acts) a.acts[k].stop(); a.cur=null; show(a,clip(a,sp.idle));
      G.foes.push({a,sp,kind:s.foe,hp:sp.hp,state:'idle',t:Math.random()*2,cd:1,home:[x,z]}); }
    if(n===0) G.den=[bx,bz];
  }
}
function won(){
  const n=G.stage;
  if(n===0){ G.den=[G.foes[0].a.x+2,G.foes[0].a.z+2]; const dead=G.foes[0];
    scene_('attack','The tigress is dead.<br>Something small is crying in the grass.',()=>{ G.stage=1; save(); G.foes=[dead]; const c=G.cub, [x,z]=spot(G.den[0],G.den[1]); place(c,x,z,3); c.group.visible=true; snd('cub'); }); }
  else if(n===6){ scene_('finisher','The bear falls.<br>The valley knows its master.',()=>begin(7)); }
  else { toast(n===3?'Enough meat for winter':n===4?'The meadow is safe':'The pack is broken'); G.next=3.5; }
}

/* ── what you can do ── */
function busy(){ return G.paused||hero.swimming||ride.state!=='off'; }
function strike(heavy){
  if(busy()||G.atk||G.bowT>0) return;
  G.atk={t:0,dur:heavy?.95:.55,heavy,hit:false}; hero.sheathed=false; hero.stowK=0; hero.kneel=false; snd('swing');
  let best=null, bd=4.5; for(const f of G.foes) if(f.hp>0){ const d=Math.hypot(f.a.x-hero.x,f.a.z-hero.z); if(d<bd){ bd=d; best=f; } }
  if(best&&!G.mounted) hero.heading=Math.atan2(best.a.x-hero.x,best.a.z-hero.z);
}
function shoot(){
  if(busy()||G.atk||G.bowT>0||G.bowCd>0) return;
  G.bowT=.75; G.bowCd=.9; hero.sheathed=true; hero.kneel=false;
  const aim=cam3.yaw+Math.PI; let best=null, bs=1e9;
  for(const f of G.foes) if(f.hp>0){ const dx=f.a.x-hero.x, dz=f.a.z-hero.z, d=Math.hypot(dx,dz), off=Math.abs(angleDiff(Math.atan2(dx,dz),aim));
    if(d<60&&off<.75&&off*30+d<bs){ bs=off*30+d; best=f; } }
  G.aim=best; hero.heading=best?Math.atan2(best.a.x-hero.x,best.a.z-hero.z):aim;
  if(G.bow){ const c=Object.values(G.bow.acts)[0]; if(c){ c.reset(); c.setLoop(THREE.LoopOnce,1); c.play(); } }
}
function loose(){
  const s=Math.sin(hero.heading), c=Math.cos(hero.heading), from=new THREE.Vector3(hero.x+s*.6,hero.y+1.45,hero.z+c*.6);
  const to=G.aim&&G.aim.hp>0?new THREE.Vector3(G.aim.a.x,G.aim.a.y+G.aim.sp.h*.55,G.aim.a.z):from.clone().add(new THREE.Vector3(s*40,.5,c*40));
  const ar=G.arrows.find(a=>a.life<=0)||G.arrows[0]; ar.v.copy(to).sub(from).normalize().multiplyScalar(42); ar.group.position.copy(from); ar.group.lookAt(to); ar.group.visible=true; ar.life=1.6; snd('bow');
}
function dodge(){
  if(busy()||G.mounted||G.dodgeCd>0) return;
  let ix=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0), iy=(keys.has('KeyW')?1:0)-(keys.has('KeyS')?1:0);
  let dx,dz;
  if(ix||iy){ const fx=-Math.sin(cam3.yaw), fz=-Math.cos(cam3.yaw); dx=fx*iy-fz*ix; dz=fz*iy+fx*ix; } else { dx=-Math.sin(hero.heading); dz=-Math.cos(hero.heading); }
  const l=Math.hypot(dx,dz)||1; G.dd=[dx/l,dz/l]; G.dodgeT=.38; G.dodgeCd=.8; G.atk=null;
}
function horseButton(){
  const h=cast.horse; if(!h||G.paused) return;
  if(G.mounted){ G.mounted=false; const s=Math.sin(h.heading), c=Math.cos(h.heading); let x=h.x+c*1.2, z=h.z-s*1.2; if(blocked(x,z)||groundH(x,z)<-.3){ x=h.x-c*1.2; z=h.z+s*1.2; }
    hero.x=x; hero.z=z; hero.y=walkH(x,z,hero.y); hero.sheathed=false; return; }
  if(ride.state!=='off'||hero.swimming) return;
  if(Math.hypot(h.x-hero.x,h.z-hero.z)<3.6){ G.mounted=true; G.hspeed=0; hero.sheathed=true; hero.kneel=false; hero.heading=h.heading; snd('horse'); toast('W A S D to ride · Shift to gallop · H to get down'); }
  else { const [x,z]=spot(hero.x+Math.sin(hero.heading)*2.5,hero.z+Math.cos(hero.heading)*2.5); place(h,x,z,hero.heading); snd('horse'); toast('Your horse is here. Press H again to mount'); }
}
function hurt(n){
  if(G.dodgeT>0||G.paused) return;
  G.hp-=G.block?n*.2:n; G.flash=G.block?.25:.8;
  if(G.hp<=0){ const st=G.stage; G.hp=100; G.mounted=false; scene_('fallen','You fell.<br>Get up and try again.',()=>begin(st)); }
}
function harm(f,n){
  if(f.hp<=0) return;
  f.hp-=n; snd(f.kind==='tigress'?'tiger':f.kind);
  if(f.kind==='deer'&&f.hp>0) f.state='flee';
  else if(f.state==='idle') f.state='chase';
  if(f.hp<=0){ f.state='dead'; f.t=0; const d=clip(f.a,f.sp.die); if(d) once(f.a,d); else { for(const k in f.a.acts) f.a.acts[k].paused=true; f.tip=true; }
    if(G.foes.every(x=>x.hp<=0)) won(); }
}

/* ── the animals' minds ── */
function think(f,dt){
  const a=f.a, sp=f.sp;
  if(f.state==='dead'){ f.t+=dt; if(f.tip){ a.group.rotation.z=Math.min(1.45,f.t*3.2); a.group.position.y=a.y+Math.min(.22,f.t*.6); } return; }
  const dx=hero.x-a.x, dz=hero.z-a.z, d=Math.hypot(dx,dz), to=Math.atan2(dx,dz);
  f.cd-=dt; f.t-=dt;
  const move=(tx,tz,speed)=>{ const v=go(a,tx,tz,speed,dt); if(v>sp.walk*1.6) show(a,clip(a,sp.runC),clamp(v/sp.run,.7,1.4)); else if(v>.1) show(a,clip(a,sp.walkC),clamp(v/sp.walk,.7,1.5)); else show(a,clip(a,sp.idle)); return v; };
  if(f.kind==='deer'){
    const notice=hero.speed>3.2||G.mounted?sp.see*1.9:sp.see*(hero.speed<.3?.55:1);
    if(d<notice&&f.state==='idle'){ f.state='flee'; f.t=4+Math.random()*2; }
    if(f.state==='flee'){ if(!move(a.x-dx/d*8,a.z-dz/d*8,sp.run)) move(a.x-dz,a.z+dx,sp.run); if(f.t<=0&&d>30) f.state='idle'; }
    else { if(f.t<=0){ f.t=4+Math.random()*5; f.goal=Math.random()<.6?spot(f.home[0]+(Math.random()-.5)*10,f.home[1]+(Math.random()-.5)*10):null; }
      if(f.goal&&Math.hypot(f.goal[0]-a.x,f.goal[1]-a.z)>.5) move(f.goal[0],f.goal[1],sp.walk); else show(a,clip(a,sp.idle)); }
    return;
  }
  if(f.state==='idle'){ show(a,clip(a,sp.idle)); if(d<sp.see){ f.state='chase'; snd(f.kind==='tigress'?'roar':f.kind); } return; }
  if(f.state==='bite'){ a.heading+=angleDiff(to,a.heading)*Math.min(1,dt*3); if(!f.done&&f.t<.45){ f.done=true; if(d<sp.reach+.6) hurt(sp.dmg); } if(f.t<=0){ f.state=f.kind==='wolf'?'back':'chase'; f.cd=f.kind==='bear'?1.1:1.6; f.t=1.2; a.cur=null; for(const k in a.acts) a.acts[k].fadeOut(.2); } return; }
  if(f.kind==='boar'){
    if(f.state==='charge'){ const v=go(a,f.goal[0],f.goal[1],sp.run,dt); show(a,clip(a,sp.runC),1.2); if(d<1.5&&!f.done){ f.done=true; hurt(sp.dmg); }
      if(!v||Math.hypot(f.goal[0]-a.x,f.goal[1]-a.z)<.6){ f.state='rest'; f.t=1.5; } return; }
    if(f.state==='rest'){ show(a,clip(a,sp.idle)); if(f.t<=0) f.state='chase'; return; }
    a.heading+=angleDiff(to,a.heading)*Math.min(1,dt*4); show(a,clip(a,sp.idle),1.6);
    if(d>18) move(hero.x,hero.z,sp.walk*2); else if(f.t<=0){ f.state='charge'; f.done=false; f.goal=[hero.x+dx/d*5,hero.z+dz/d*5]; snd('boar'); }
    return;
  }
  if(f.state==='back'){ const ang=to+Math.PI+(f.home[0]>G.home[0]?1:-1)*1.1; move(hero.x+Math.sin(ang)*5,hero.z+Math.cos(ang)*5,sp.run*.8); if(f.t<=0) f.state='chase'; return; }
  if(d>sp.reach*.85) move(hero.x,hero.z,d>7?sp.run:f.kind==='bear'?sp.walk*1.4:sp.run*.6);
  else { a.heading+=angleDiff(to,a.heading)*Math.min(1,dt*6);
    if(f.cd<=0){ f.state='bite'; f.done=false; f.t=f.kind==='bear'?1.5:1.0; const c=clip(a,sp.atk); if(c){ once(a,c); if(f.kind==='bear') a.acts[c].timeScale=2; } }
    else show(a,clip(a,sp.idle)); }
}

/* ── one tick of the whole story ── */
function huntStep(dt,t){
  if(!cast.ready) return;
  const tg=cast.tiger, h=cast.horse;
  G.flash=Math.max(0,G.flash-dt*1.8); UI.red.style.opacity=G.flash;
  if(!G.paused){
    G.bowCd-=dt; G.dodgeCd-=dt;
    if(G.next>0&&(G.next-=dt)<=0) begin(G.stage+1);
    if(G.atk){ const k=G.atk; k.t+=dt; if(!k.hit&&k.t>k.dur*.5){ k.hit=true;
        for(const f of G.foes) if(f.hp>0){ const dx=f.a.x-hero.x, dz=f.a.z-hero.z, d=Math.hypot(dx,dz);
          if(d<(G.mounted?3.6:2.4)+f.sp.h*.5 && (G.mounted||Math.abs(angleDiff(Math.atan2(dx,dz),hero.heading))<1.3)) harm(f,k.heavy?40:22); } }
      if(G.atk&&k.t>=k.dur) G.atk=null; }
    if(G.bowT>0){ const was=G.bowT; G.bowT-=dt; if(was>.3&&G.bowT<=.3) loose(); }
    if(G.dodgeT>0){ G.dodgeT-=dt; const nx=hero.x+G.dd[0]*8*dt, nz=hero.z+G.dd[1]*8*dt; if(!blocked(nx,nz)&&groundH(nx,nz)>-.6){ hero.x=nx; hero.z=nz; } }
    for(const f of G.foes) if(f.a.group.visible) think(f,dt);
    let near=1e9; for(const f of G.foes) if(f.hp>0) near=Math.min(near,Math.hypot(f.a.x-hero.x,f.a.z-hero.z));
    if(near>22) G.hp=Math.min(100,G.hp+dt*6);
    if(G.stage===1){ const c=G.cub; if(Math.hypot(c.x-hero.x,c.z-hero.z)<2.2){ G.paused=true; snd('cub'); scene_('cub','You cannot leave him here.<br>You lift the cub into your arms.',()=>{ for(const f of G.foes) f.a.group.visible=false; G.foes=[]; begin(2); }); } }
    else if(G.stage===2){ if(Math.hypot(hero.x-CABIN.x,hero.z-CABIN.z)<9){ G.paused=true; scene_('grows','He sleeps by your fire.<br><br>Two winters later…<br>the cub is taller than your knee, then taller than your waist.',()=>begin(3)); } }
  }
  // arrows in flight
  for(const ar of G.arrows){ if(ar.life<=0) continue; ar.life-=dt; const p=ar.group.position; ar.v.y-=4*dt; p.addScaledVector(ar.v,dt);
    for(const f of G.foes) if(f.hp>0&&Math.hypot(f.a.x-p.x,f.a.z-p.z)<.9&&p.y<f.a.y+f.sp.h+.3){ harm(f,f.kind==='deer'?30:26); ar.life=0; snd('arrow'); break; }
    if(p.y<groundH(p.x,p.z)) ar.life=0; if(ar.life<=0) ar.group.visible=false; ar.group.updateMatrix(); }
  // the bow in his left fist
  const b=G.bow; if(b){ b.group.visible=G.bowT>0; if(G.bowT>0){ K.arm[0].hand.getWorldPosition(b.group.position); b.group.rotation.set(0,hero.heading,0); b.group.updateMatrix(); b.mixer.update(dt); } }
  // the cub
  const c=G.cub; if(c.group.visible){ if(G.stage===2) follow(c,.9,.2,4.5,dt); else c.v=0;
    show(c,clip(c,c.v>2.4?/run/:c.v>.15?/walk/:/idle$/),c.v>.15?1.3:1); settle(c,dt); c.mixer.update(dt); }
  // the grown tiger: follows, comes when called, and fights beside him
  if(tg.group.visible){
    const far=Math.hypot(tg.x-hero.x,tg.z-hero.z); let prey=null, pd=1e9;
    for(const f of G.foes) if(f.hp>0&&f.state!=='idle'){ const d=Math.hypot(f.a.x-tg.x,f.a.z-tg.z); if(Math.hypot(f.a.x-hero.x,f.a.z-hero.z)<14&&d<pd){ pd=d; prey=f; } }
    cast.roarT-=dt; cast.tcd=(cast.tcd||0)-dt;
    if(cast.call>0){ cast.call-=dt; tg.v=far>2.4?go(tg,hero.x,hero.z,Math.min(9,2+far),dt):0; gait(tg);
      if(far<=2.4){ cast.call=0; tg.heading=Math.atan2(hero.x-tg.x,hero.z-tg.z); roar(); snd('roar'); }
      else if(!tg.v||cast.call<=0){ const [x,z]=spot(hero.x-Math.sin(hero.heading)*2.2,hero.z-Math.cos(hero.heading)*2.2); place(tg,x,z,hero.heading); cast.call=0; roar(); } }
    else if(cast.roarT>0){}
    else if(prey&&!G.paused){ if(pd>1.9){ tg.v=go(tg,prey.a.x,prey.a.z,8,dt); gait(tg); } else { tg.v=0; tg.heading=Math.atan2(prey.a.x-tg.x,prey.a.z-tg.z); if(cast.tcd<=0){ cast.tcd=2.6; cast.lunge=.5; harm(prey,14); snd('tiger'); } if(!cast.lunge) gait(tg); else tg.play('04_Gallop',.1,1.4); } }
    else { follow(tg,-1.7,.5,ride.active||G.mounted?11:8,dt); gait(tg); }
    settle(tg,dt,.8);
    if(cast.lunge){ cast.lunge=Math.max(0,cast.lunge-dt); tg.group.position.y+=Math.sin(cast.lunge*2*Math.PI)*.45; }
    tg.mixer.update(dt);
  }
  // the horse
  if(h){ if(!G.mounted){ h.wait-=dt; if(h.wait<=0){ const eat=h.cur!==h.acts['6 Eat']; h.play(eat?'6 Eat':'1 Ilde',.6); h.wait=eat?7:9; } h.v=0; }
    h.group.visible=Math.hypot(h.x-hero.x,h.z-hero.z)<90; if(h.group.visible) h.mixer.update(dt); }
  for(const f of G.foes) if(f.a.group.visible){ if(f.state!=='dead'){ settle(f.a,dt,.7); } if(Math.hypot(f.a.x-hero.x,f.a.z-hero.z)<90) f.a.mixer.update(dt); }
  if(cast.camp) cast.camp.mixer.update(dt);
  if(cast.tower) cast.tower.group.visible=Math.hypot(cast.tower.x-hero.x,cast.tower.z-hero.z)<450;
  hud();
}
function hud(){
  const s=STAGES[G.stage]; let goal=null;
  const live=G.foes.filter(f=>f.hp>0).sort((a,b)=>Math.hypot(a.a.x-hero.x,a.a.z-hero.z)-Math.hypot(b.a.x-hero.x,b.a.z-hero.z))[0];
  if(live) goal=[live.a.x,live.a.z]; else if(G.stage===1) goal=[G.cub.x,G.cub.z]; else if(G.stage===2) goal=[CABIN.x,CABIN.z];
  let way=''; if(goal){ const dx=goal[0]-hero.x, dz=goal[1]-hero.z, rel=angleDiff(Math.atan2(dx,dz),cam3.yaw+Math.PI), i=((Math.round(-rel/(Math.PI/4))%8)+8)%8;
    way='<div style="font-size:12px;color:#e9c9a0">'+['↑','↗','→','↘','↓','↙','←','↖'][i]+' '+Math.round(Math.hypot(dx,dz))+' m</div>'; }
  const left=s.foe?' ('+G.foes.filter(f=>f.hp>0).length+' left)':'';
  const html='<div>'+s.q+left+'</div>'+way+'<div style="margin-top:6px;height:8px;background:#3a1512;border-radius:4px"><div style="height:8px;border-radius:4px;background:#d2483a;width:'+Math.max(0,G.hp)+'%"></div></div>';
  if(html!==UI.last){ UI.last=html; UI.quest.innerHTML=html; }
  const f=live&&Math.hypot(live.a.x-hero.x,live.a.z-hero.z)<25?live:null; UI.foe.style.display=f?'block':'none';
  if(f){ const h2=(f.kind==='tigress'?'Tigress':f.kind[0].toUpperCase()+f.kind.slice(1))+'<div style="margin-top:4px;height:6px;background:#333;border-radius:3px"><div style="height:6px;border-radius:3px;background:#e9c9a0;width:'+Math.max(0,f.hp/f.sp.hp*100)+'%"></div></div>'; if(h2!==UI.lastF){ UI.lastF=h2; UI.foe.innerHTML=h2; } }
}

/* ── the knight's own body: sword, bow, guard, saddle ── */
function curve_(keys_,u){ let i=0; while(i<keys_.length-2&&keys_[i+1][0]<u) i++; const a=keys_[i], b=keys_[i+1]; return lerp(a[1],b[1],ease(clamp((u-a[0])/(b[0]-a[0]),0,1))); }
function knightPose(){
  const R=K.arm[1], L=K.arm[0]; let used=false;
  if(G.mounted){ const h=cast.horse; used=true;
    if(!G.saddle){ h.group.traverse(o=>{ if(o.isBone&&!G.saddle&&/Spine_?0?2/i.test(o.name)) G.saddle=o; }); }
    let sy=h.y+1.55; if(G.saddle){ h.group.updateMatrixWorld(true); sy=G.saddle.getWorldPosition(_hv).y+.22; }
    hero.x=h.x; hero.z=h.z; hero.heading=h.heading; hero.y=sy-K.hipY;
    K.root.position.set(h.x,hero.y,h.z); K.root.rotation.y=h.heading; K.hips.position.set(0,K.hipY,0); K.hips.rotation.set(0,0,0);
    for(const l of K.leg){ l.th.rotation.set(-1.15,0,l.sx*.55); l.kn.rotation.set(1.35,0,0); l.ft.rotation.set(-.15,0,0); }
    const lean=Math.min(1,G.hspeed/10); K.spine.rotation.set(.08+lean*.22,0,0); K.chest.rotation.set(lean*.1,0,0); K.head.rotation.set(-lean*.2,0,0);
    for(const a of K.arm){ a.up.rotation.set(-.65,0,a.sx*.12); a.el.rotation.set(-.95,0,0); } }
  if(G.atk){ used=true; const u=G.atk.t/G.atk.dur, big=G.atk.heavy?1:.85;
    R.up.rotation.set(curve_([[0,-.3],[.38,-2.9*big],[.56,-.9],[.75,-.2],[1,-.15]],u),0,R.sx*curve_([[0,.1],[.38,.45],[.56,-.25],[1,.05]],u));
    R.el.rotation.set(curve_([[0,-.5],[.38,-1.3],[.56,-.12],[1,-.35]],u),0,0);
    L.up.rotation.set(-.7,0,L.sx*.3); L.el.rotation.set(-.9,0,0);
    K.chest.rotation.y=curve_([[0,0],[.38,-.6*big],[.58,.55*big],[1,0]],u); K.spine.rotation.x=curve_([[0,0],[.38,-.12],[.58,.32*big],[1,0]],u); }
  else if(G.bowT>0){ used=true; L.up.rotation.set(-1.55,0,0); L.el.rotation.set(-.05,0,0); const drawn=G.bowT>.3; R.up.rotation.set(-1.45,0,R.sx*.2); R.el.rotation.set(drawn?-2.0:-1.2,0,0); K.chest.rotation.y=-.3; K.head.rotation.y=.2; }
  else if(G.block&&!G.mounted){ used=true; R.up.rotation.set(-1.25,0,R.sx*-.3); R.el.rotation.set(-1.3,0,0); L.up.rotation.set(-1.1,0,L.sx*-.25); L.el.rotation.set(-1.4,0,0); K.spine.rotation.x=.18; }
  if(G.dodgeT>0){ used=true; K.spine.rotation.x=.55; K.chest.rotation.x=.25; }
  return used;
}
var _hv;

function rideHorse(dt){
  const h=cast.horse;
  let ix=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+stick.x;
  let iy=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-stick.y;
  let mag=Math.min(1,Math.hypot(ix,iy)); if(mag<.12) mag=0;
  const run=keys.has('ShiftLeft')||keys.has('ShiftRight')||touchRun;
  if(mag){ const fx=-Math.sin(cam3.yaw), fz=-Math.cos(cam3.yaw), wx=fx*iy-fz*ix, wz=fz*iy+fx*ix; h.heading+=clamp(angleDiff(Math.atan2(wx,wz),h.heading),-1,1)*Math.min(1,dt*3); }
  G.hspeed=damp(G.hspeed,mag*(run?11:3.2),2.2,dt); if(G.hspeed<.1) G.hspeed=0;
  if(G.hspeed){ const x=h.x+Math.sin(h.heading)*G.hspeed*dt, z=h.z+Math.cos(h.heading)*G.hspeed*dt;
    if(!blocked(x,z)&&groundH(x,z)>-.8&&!inCabin(x,z,.6)){ const [nx,nz]=collide(x,z,h.y); h.x=nx; h.z=nz; } else G.hspeed=0; }
  h.play(G.hspeed>5?'Gallop':G.hspeed>.2?'Walk':'1 Ilde',.3,G.hspeed>5?clamp(G.hspeed/10,.7,1.3):G.hspeed>.2?clamp(G.hspeed/1.8,.8,1.8):1);
  h.y=lerp(h.y,walkH(h.x,h.z,h.y+.6),Math.min(1,dt*12)); h.group.position.set(h.x,h.y,h.z); h.group.rotation.set(0,h.heading,0);
  if(G.hspeed>1&&cam3.idle>1.5) cam3.yaw+=angleDiff(h.heading+Math.PI,cam3.yaw)*Math.min(1,dt*1.2);
  hero.x=h.x; hero.z=h.z; hero.speed=hero.vx=hero.vz=0; hero.turn=0; hero.swimming=false; hero.air=false; jumpQueued=false;
  if(toastT>0&&(toastT-=dt)<=0) $('toast').style.opacity=0;
}

async function loadHunt(){
  _hv=new THREE.Vector3(); makeUI(); G.pool={};
  for(const k of ['tigress','deer','boar','wolf','bear']){ say('Calling the '+k+'…'); await tick(); G.pool[k]=[];
    const n=Math.max(...STAGES.filter(s=>s.foe===k).map(s=>s.n));
    for(let i=0;i<n;i++) G.pool[k].push(await beast(k,SPECIES[k].glb,SPECIES[k].h)); }
  say('Finding the cub…'); await tick(); G.cub=await beast('cub','cub',.55);
  try{ const g=await loadGlb('bow'); dress(g.scene,.2,.6); g.scene.updateMatrixWorld(true);
    const box=measure(g.scene), size=box.getSize(new THREE.Vector3()), mid=box.getCenter(new THREE.Vector3()), d=size.toArray(), long=d.indexOf(Math.max(...d));
    const inner=new THREE.Group(), turn=new THREE.Group(), group=new THREE.Group(); g.scene.position.sub(mid); inner.add(g.scene);
    turn.add(inner); inner.scale.setScalar(1.15/d[long]); if(long===0) turn.rotation.z=Math.PI/2; else if(long===2) turn.rotation.x=Math.PI/2;
    group.add(turn); scene.add(group);
    const mixer=new THREE.AnimationMixer(g.scene), acts={}; for(const c of g.animations) acts[c.name]=mixer.clipAction(c);
    G.bow={group,mixer,acts}; group.visible=false; cast.list.push(G.bow); }catch(e){ console.error('bow',e); }
  const wood=new THREE.MeshBasicMaterial({color:0x3a2716}), tip=new THREE.MeshBasicMaterial({color:0xb8b8b8});
  for(let i=0;i<4;i++){ const g=new THREE.Group(), s=new THREE.Mesh(new THREE.CylinderGeometry(.014,.014,.8,5),wood), p=new THREE.Mesh(new THREE.ConeGeometry(.035,.12,6),tip);
    s.rotation.x=Math.PI/2; p.rotation.x=Math.PI/2; p.position.z=.45; g.add(s,p); g.visible=false; scene.add(g); G.arrows.push({group:g,v:new THREE.Vector3(),life:0}); cast.list.push(G.arrows[i]); }
  addEventListener('keydown',e=>{ if(e.repeat) return; if(UI.scene.style.display!=='none'){ if(e.code==='Enter'||e.code==='Escape') UI.scene.click(); return; }
    if(e.code==='KeyF') strike(false); else if(e.code==='KeyG') strike(true); else if(e.code==='KeyQ') shoot(); else if(e.code==='KeyC') dodge(); else if(e.code==='KeyH') horseButton(); else if(e.code==='KeyB') G.block=true; });
  addEventListener('keyup',e=>{ if(e.code==='KeyB') G.block=false; });
  let down=null; renderer.domElement.addEventListener('pointerdown',e=>{ down=[e.clientX,e.clientY,performance.now()]; });
  renderer.domElement.addEventListener('pointerup',e=>{ if(down&&e.pointerType==='mouse'&&e.button===0&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<5&&performance.now()-down[2]<250) strike(false); down=null; });
  $('help').textContent='WASD move · Shift run · F/click strike · G heavy · B block · C dodge · Q bow · H horse · T tiger · E chariot';
  let st=0; try{ st=+localStorage.getItem('ghv-stage')||0; }catch(e){}
  if(st===1) st=0;
  begin(st);
  if(st===0) scene_('intro','Golden Hour Valley.<br><br>You were only going to fill your water skin…'); else G.paused=false;
  window.hunt={G,begin,strike,shoot,dodge,horseButton,harm,skip:()=>UI.scene.click()};
}

/* hook into the game */
var baseLoadCast=loadCast, baseRidePose=ridePose, baseMoveHero=moveHero, baseUseCart=useCart;
loadCast=async function(){ await baseLoadCast(); try{ await loadHunt(); }catch(e){ console.error('hunt',e); } };
ridePose=function(dt,t){ const a=baseRidePose(dt,t); const b=G.pool?knightPose():false; return a||b; };
moveHero=function(dt){ if(G.paused&&G.pool){ hero.vx=hero.vz=hero.speed=0; return; } if(G.mounted) return rideHorse(dt); baseMoveHero(dt); };
useCart=function(){ if(G.mounted){ toast('Get off your horse first (H)'); return; } baseUseCart(); };
stepCast=function(dt,t){ if(G.pool&&G.cub) huntStep(dt,t); };
tigerButton=function(){ const tg=cast.tiger; if(!tg||!tg.group.visible){ toast('You have no tiger yet'); return; }
  cast.roarT=0; const d=Math.hypot(tg.x-hero.x,tg.z-hero.z); if(d<3.5){ roar(); snd('roar'); toast('Your tiger roars'); return; }
  if(d>30){ const [x,z]=spot(hero.x-Math.sin(hero.heading)*14,hero.z-Math.cos(hero.heading)*14); place(tg,x,z,hero.heading); }
  cast.call=7; toast('Your tiger is coming'); };
