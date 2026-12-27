'use strict';
var skinTex;
var KU;
var MAXB;
var CW_,CH_;
var clothData;
var clothTex;
var SKIN;
var CLOTH;
var V_BODY;
var V_CLOAK;
var F_KN;
var knightMeshes,depthMats;
var F_WHITE;
var J,K,boneList,bindInv;
var syncBones;
var cape;
var _v,_w,_fwd;
var clothNormals;
var pinW;
var capeBalls;
var balls;
var LN,linkI,linkJ,linkL,linkS;
function put3(o,x,y,z){ clothData[o]=x; clothData[o+1]=y; clothData[o+2]=z; }
function pinCloth(){ const P=cape.p; for(let i=0;i<CW_;i++){ const k=i*3, u=pinW[i]; P[k]=u.x; P[k+1]=u.y; P[k+2]=u.z;
  const m=(CW_+i)*3, v=pinW[CW_+i]; P[m]+=(v.x-P[m])*.35; P[m+1]+=(v.y-P[m+1])*.35; P[m+2]+=(v.z-P[m+2])*.35; } }
function stepCape(dt,t,wind,groundAt,swim){
  const P=cape.p, Qp=cape.q;
  for(let i=0;i<pinW.length;i++) pinW[i].copy(cape.rest[i]).applyMatrix4(K.chest.matrixWorld);
  for(let i=0;i<capeBalls.length;i++){ const cb=capeBalls[i], o=balls[i]; _v.set(cb[1],cb[2],cb[3]).applyMatrix4(cb[0].matrixWorld); o[0]=_v.x; o[1]=_v.y; o[2]=_v.z; o[3]=cb[4]; }
  const fwd=_fwd.set(0,0,1).transformDirection(K.chest.matrixWorld);
  if(!cape.ready || Math.hypot(P[0]-pinW[0].x,P[2]-pinW[0].z)>2){
    for(let i=0;i<pinW.length;i++){ const v=pinW[i], k=i*3; P[k]=Qp[k]=v.x; P[k+1]=Qp[k+1]=v.y; P[k+2]=Qp[k+2]=v.z; }
    cape.ready=true;
  }
  const H=1/60; cape.acc=Math.min(cape.acc+dt,H*2);
  while(cape.acc>=H){
    cape.acc-=H;
    for(let j=1;j<CH_;j++)for(let i=0;i<CW_;i++){ const k=(j*CW_+i)*3;
      const under=P[k+1]<-.01, drag=under?.853:.965;
      const vx=(P[k]-Qp[k])*drag, vy=(P[k+1]-Qp[k+1])*drag, vz=(P[k+2]-Qp[k+2])*drag;
      Qp[k]=P[k]; Qp[k+1]=P[k+1]; Qp[k+2]=P[k+2];
      const flutter=Math.sin(t*7+i*.9+j*.55)*.5+Math.sin(t*3.3+i*.4-j*.8)*.5, air=under?0:1;
      const ax=(wind.x-vx/H*.9+flutter*.45*wind.s)*air*1.5, az=(wind.z-vz/H*.9+flutter*.6*wind.s)*air*1.5;
      const ay=under?clamp(-P[k+1]*14,0,2.2):-9.8 + (-vy/H*.8)*1.2 + flutter*.5*wind.s;
      P[k]+=vx+ax*H*H; P[k+1]+=vy+ay*H*H; P[k+2]+=vz+az*H*H;
      // a gentle memory of the sculpted shape
      const keep=.035*(1-.7*j/(CH_-1))*(1-swim), r=pinW[j*CW_+i];
      P[k]+=(r.x-P[k])*keep; P[k+1]+=(r.y-P[k+1])*keep; P[k+2]+=(r.z-P[k+2])*keep;
    }
    for(let it=0;it<4;it++){
      pinCloth();
      for(let n=0;n<LN;n++){
        const i=linkI[n], j=linkJ[n];
        const dx=P[j]-P[i], dy=P[j+1]-P[i+1], dz=P[j+2]-P[i+2], d=Math.sqrt(dx*dx+dy*dy+dz*dz)||1e-6, f=(d-linkL[n])/d*.5*linkS[n];
        P[i]+=dx*f; P[i+1]+=dy*f; P[i+2]+=dz*f; P[j]-=dx*f; P[j+1]-=dy*f; P[j+2]-=dz*f;
      }
      if(it&1) for(let k=CW_*6;k<P.length;k+=3){
        for(let bi=0;bi<balls.length;bi++){ const s=balls[bi]; const dx=P[k]-s[0], dy=P[k+1]-s[1], dz=P[k+2]-s[2], d2=dx*dx+dy*dy+dz*dz;
          if(d2<s[3]*s[3]){ // always leave by the back, so it can never slip through to the front
            const d=Math.sqrt(d2)||1e-6, along=dx*fwd.x+dy*fwd.y+dz*fwd.z;
            if(along>-.02){ const push=along+Math.sqrt(Math.max(s[3]*s[3]-(d2-along*along),0)); P[k]-=fwd.x*push; P[k+1]-=fwd.y*push; P[k+2]-=fwd.z*push; }
            else { const f=(s[3]-d)/d; P[k]+=dx*f; P[k+1]+=dy*f; P[k+2]+=dz*f; } } }
        if(it===3){ const g=groundAt(P[k],P[k+2])+.06; if(P[k+1]<g){ P[k+1]=g; Qp[k]=lerp(Qp[k],P[k],.5); Qp[k+2]=lerp(Qp[k+2],P[k+2],.5); } }
      }
    }
  }
  pinCloth();
  // hand the sheet to the GPU: positions, then across and down tangents
  const N=CW_*CH_;
  for(let j=0;j<CH_;j++)for(let i=0;i<CW_;i++){ const n=j*CW_+i, a=(j*CW_+Math.max(i-1,0))*3, b=(j*CW_+Math.min(i+1,CW_-1))*3, c=(Math.max(j-1,0)*CW_+i)*3, d=(Math.min(j+1,CH_-1)*CW_+i)*3;
    _v.set(P[b]-P[a],P[b+1]-P[a+1],P[b+2]-P[a+2]).normalize(); _w.set(P[d]-P[c],P[d+1]-P[c+1],P[d+2]-P[c+2]).normalize();
    put3(n*4, P[n*3],P[n*3+1],P[n*3+2]); put3((N+n)*4, _v.x,_v.y,_v.z); put3((2*N+n)*4, _w.x,_w.y,_w.z); }
  clothTex.needsUpdate=true;
}
var DOCKQ;
var dockLocal;
var onDock;
var cabC,cabS,floorY;
var cabLocal;
var PORCH;
/* height of whatever is underfoot, given where the feet are now */
function walkH(x,z,feet){
  let h=groundH(x,z);
  if(onDock(x,z) && feet>DOCKQ.y-.6) h=Math.max(h,DOCKQ.y);
  const cx=x-CABIN.x, cz=z-CABIN.z, lx=cx*cabC-cz*cabS, lz=cx*cabS+cz*cabC;
  for(let i=0;i<PORCH.length;i++){ const q=PORCH[i]; if(lx>q[0]&&lx<q[1]&&lz>q[2]&&lz<q[3] && feet>q[4]-.6) h=Math.max(h,q[4]); }
  return h;
}
var solidsHash;
function addSolid(x,z,r,top=1e9){ const k=Math.floor(x/8)+','+Math.floor(z/8); (solidsHash.get(k)||solidsHash.set(k,[]).get(k)).push([x,z,r,top]); }
function collect(){
  for(const t of allTrees) addSolid(t.x,t.z,.10+t.sy*.018);
  for(const s of stones) if(s.s>.6) addSolid(s.x,s.z,s.s*.8,s.y+s.s*.55);
  for(const [a,b] of [[DOCKQ.len-.15,.92],[DOCKQ.len-.15,-.92],[1.2,.92]]){ const v=dock.localToWorld(new THREE.Vector3(a,0,b)); addSolid(v.x,v.z,.14); }
}
var RAD;
function blocked(x,z){            // the cliff wall (and the shelf behind it)
  if(x>CL0-.5&&x<CL1+.5&&cliffTop(x)>2.2){
    const cz=cliffZ(x);
    if(z<cz+6 && z>cz-12){ const front=Math.max(cliffFace(x,-.2),cliffFace(x,.9),cliffFace(x,1.7))+RAD+.12; if(z<front) return true; }
  }
  return z<-215;      // only the mountain wall to the north
}
function collide(x,z,feet){
  const i=Math.floor(x/8), j=Math.floor(z/8);
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){ const list=solidsHash.get((i+a)+','+(j+b)); if(!list) continue;
    for(const [sx,sz,r,top] of list){ if(feet>top) continue; const dx=x-sx, dz=z-sz, d=hyp(dx,dz), m=r+RAD; if(d<m&&d>1e-4){ x=sx+dx/d*m; z=sz+dz/d*m; } } }
  // the cabin walls
  let [lx,lz]=cabLocal(x,z); const hx=3.2+.25+RAD, hz=2.4+.2+RAD;
  if(Math.abs(lx)<hx && Math.abs(lz)<hz && feet<floorY+3){
    if(hx-Math.abs(lx)<hz-Math.abs(lz)) lx=Math.sign(lx)*hx; else lz=Math.sign(lz)*hz;
    x=CABIN.x+lx*cabC+lz*cabS; z=CABIN.z-lx*cabS+lz*cabC;
  }
  // swimming into the side of the dock
  if(feet<DOCKQ.y-.6 && onDock(x,z,.3) && groundH(x,z)<-.3){
    let [a,b]=dockLocal(x,z);
    const db=1.27-Math.abs(b), da=DOCKQ.len+.35-a;
    if(db<da) b=Math.sign(b||1)*1.27; else a=DOCKQ.len+.35;
    x=dock.position.x+a*DOCKQ.c+b*DOCKQ.s; z=dock.position.z-a*DOCKQ.s+b*DOCKQ.c;
  }
  return [x,z];
}
var ripples;
function ripple(x,z,str){ const v=ripples.list[ripples.i++%ripples.list.length]; v.set(x,z,0,str); }
var dropI;
function splash(x,z,n,power){
  for(let k=0;k<n;k++){ const d=ripples.drops[dropI++%ripples.n], a=Math.random()*6.283, s=Math.random()*power*.6;
    d.x=x+Math.cos(a)*.12; d.z=z+Math.sin(a)*.12; d.y=.03; d.vx=Math.cos(a)*s; d.vz=Math.sin(a)*s; d.vy=(.6+Math.random())*power; d.l=1; }
}
function stepWater(dt){
  for(const v of ripples.list) v.z+=dt;
  const p=ripples.points.geometry.attributes.position, l=ripples.points.geometry.attributes.aL;
  ripples.drops.forEach((d,i)=>{ if(d.l>0){ d.vy-=7*dt; d.x+=d.vx*dt; d.y+=d.vy*dt; d.z+=d.vz*dt; d.l-=dt*1.1; if(d.y<0) d.l=0; }
    p.setXYZ(i,d.x,d.l>0?d.y:-50,d.z); l.array[i]=d.l; });
  p.needsUpdate=true; l.needsUpdate=true;
}
var keys,stick;
var touchRun,jumpQueued;
var $;
var isTouch;
var cam3;
var pointers;
var pinch;
var el;
var drop;
var hero;
var angleDiff;
var damp;
function moveHero(dt){
  if(moveRide(dt)) return;
  let ix=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+stick.x;
  let iy=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-stick.y;
  let mag=hyp(ix,iy); if(mag>1){ ix/=mag; iy/=mag; mag=1; } if(mag<.12) mag=0;
  if(mag||jumpQueued||hero.swimming) hero.kneel=false;
  const run=keys.has('ShiftLeft')||keys.has('ShiftRight')||touchRun;
  const depth=-groundH(hero.x,hero.z), standing=onDock(hero.x,hero.z)&&hero.y>DOCKQ.y-.3;
  const was=hero.swimming;
  if(!hero.swimming && depth>1.08 && !standing && hero.y<-.75) hero.swimming=true;
  else if(hero.swimming && (depth<.92||standing)) hero.swimming=false;
  if(hero.swimming&&!was){ hero.air=false; splash(hero.x,hero.z,40,1.9); ripple(hero.x,hero.z,1.5); }
  const wade=clamp(depth/1.0,0,1)*(hero.y<0?1:0);
  const surge=1+.22*(Math.abs(Math.sin(hero.phase*.85))-.64);
  const top=hero.swimming?(run?2.6:1.45)*surge:(run?5.3:2.15)*(1-wade*.5);
  let tx=0,tz=0;
  if(mag){
    const fx=-Math.sin(cam3.yaw), fz=-Math.cos(cam3.yaw), wx=fx*iy-fz*ix, wz=fz*iy+fx*ix, l=hyp(wx,wz)||1;
    tx=wx/l*top*mag; tz=wz/l*top*mag;
    const want=Math.atan2(wx,wz), d=angleDiff(want,hero.heading);
    hero.turn=clamp(d,-1,1); hero.heading+=d*Math.min(1,dt*(hero.swimming?4:10));
  } else hero.turn*=Math.exp(-dt*6);
  const acc=hero.air?2:hero.swimming?2.2:wade>.2?(mag?3.5:5.5):mag?7:10;                 // weight: it takes a moment to start and to stop
  hero.vx=damp(hero.vx,tx,acc,dt); hero.vz=damp(hero.vz,tz,acc,dt);

  // move in small steps, testing each axis so he slides along whatever he meets
  const steps=Math.max(1,Math.ceil(hyp(hero.vx,hero.vz)*dt/.1)), h=dt/steps;
  for(let s=0;s<steps;s++){
    const tryMove=(nx,nz)=>{
      if(blocked(nx,nz)) return false;
      if(!hero.swimming){
        const g0=walkH(hero.x,hero.z,hero.y), g1=walkH(nx,nz,hero.y), run_=hyp(nx-hero.x,nz-hero.z);
        if(!hero.air && g1-g0>run_*1.25+.02 && g1-g0>.0 && !(g1-hero.y<.5 && (onDock(nx,nz)||inCabin(nx,nz)))) return false;   // too steep
        if(hero.air && g1>hero.y+.45) return false;
      }
      [hero.x,hero.z]=collide(nx,nz,hero.y); return true;
    };
    if(!tryMove(hero.x+hero.vx*h,hero.z+hero.vz*h)){
      if(!tryMove(hero.x+hero.vx*h,hero.z)) hero.vx*=.3;
      if(!tryMove(hero.x,hero.z+hero.vz*h)) hero.vz*=.3;
    }
  }
  hero.speed=hyp(hero.vx,hero.vz);
  if(cart) for(const [lx,lz,r] of [[0,0,1.05],[0,1.5,.3],[-.67,3,.85],[.67,3,.85]]){ const [cx,cz]=cart.at(lx,lz), dx=hero.x-cx, dz=hero.z-cz, d=hyp(dx,dz), m=r+RAD; if(d<m&&d>1e-4){ hero.x=cx+dx/d*m; hero.z=cz+dz/d*m; } }

  const floor=walkH(hero.x,hero.z,hero.y);
  if(hero.swimming){
    const up=keys.has('Space')||keys.has('TouchJump');
    // hop onto the dock if it is within reach
    if(jumpQueued){ splash(hero.x,hero.z,14,1.4); ripple(hero.x,hero.z,1);
      if(onDock(hero.x,hero.z,1.1)){ hero.swimming=false; hero.air=true; hero.y=.12; hero.vy=4.1;
        const [a,b]=dockLocal(hero.x,hero.z), na=clamp(a,0,DOCKQ.len-.4), nb=clamp(b,-.6,.6);
        hero.vx=((dock.position.x+na*DOCKQ.c+nb*DOCKQ.s)-hero.x)*2.2; hero.vz=((dock.position.z-na*DOCKQ.s+nb*DOCKQ.c)-hero.z)*2.2; } }
    if(hero.swimming){ hero.y=damp(hero.y,(up?.16:0)-1.45,3.5,dt); hero.vy=0; }
  } else {
    if(jumpQueued && !hero.air){ hero.vy=4.3*(1-wade*.45); hero.air=true; }
    if(!hero.air && hero.y-floor>.45){ hero.air=true; hero.vy=0; }
    if(hero.air){ hero.vy-=11.5*dt; hero.y+=hero.vy*dt;
      if(hero.y<=floor && hero.vy<=0){ hero.y=floor; hero.air=false; if(floor<-.15) { splash(hero.x,hero.z,30,1.6); ripple(hero.x,hero.z,1.3); } } }
    else hero.y=damp(hero.y,floor,floor>hero.y?22:16,dt);
    if(hero.y<floor) hero.y=floor;
  }
  jumpQueued=false;

  // wakes, rings and drips
  const inWater=hero.swimming || (wade>.12 && hero.y<-.1);
  hero.ripT-=dt;
  if(inWater && hero.ripT<=0){
    const moving=hero.speed>.3; hero.ripT=moving?.30:.85;
    ripple(hero.x,hero.z,moving?.55+hero.speed*.25:.45);
    if(moving) splash(hero.x+Math.sin(hero.heading)*.45,hero.z+Math.cos(hero.heading)*.45,hero.swimming?5+hero.speed*3|0:6,.7+hero.speed*.25);
  }
  if(hero.swimming && hero.speed>.4){ hero.strokeT-=dt; if(hero.strokeT<=0){ hero.strokeT=.22;
    splash(hero.x-Math.sin(hero.heading)*.85,hero.z-Math.cos(hero.heading)*.85,4,.9); } }
  hero.wet=inWater?damp(hero.wet,.75,3,dt):Math.max(0,hero.wet-dt*.07);
  KU.uWet.value=hero.wet;
}
var legs,wind;
var groundAt;
var Q1,Q2,EU,sole;
var QA,QB;
var GAIT;
function curve(k,u){ const n=k.length; u-=Math.floor(u); let i=n-1; while(i>0&&k[i][0]>u) i--;
  const P=j=>{ const w=Math.floor(j/n); return [k[j-w*n][0]+w, k[j-w*n][1]]; };
  const a=P(i-1),b=P(i),c=P(i+1),d=P(i+2), h=c[0]-b[0], x=(u-b[0])/h, x2=x*x, x3=x2*x;
  const m1=(c[1]-a[1])/(c[0]-a[0])*h, m2=(d[1]-b[1])/(d[0]-b[0])*h;
  return (2*x3-3*x2+1)*b[1]+(x3-2*x2+x)*m1+(-2*x3+3*x2)*c[1]+(x3-x2)*m2; }
var UP,cartBall;
var ease;
var DEG;
var reachQ;
var hp,hq,bp,bq,one,M4,M5,entries;
var cartLabel;
function animateHero(dt,t){
  if(cart){ cartBall.center.set(cart.x,cart.y+1.3,cart.z);
    // parked, far off and out of the picture: no need to replay the horses
    if(ride.state!=='off'||cart.v||cart.x!==cart.px||cart.z!==cart.pz||hyp(hero.x-cart.x,hero.z-cart.z)<14||frustum.intersectsSphere(cartBall)||frameNo%30===0){ cart.px=cart.x; cart.pz=cart.z; cart.pose(dt,t); } }
  hero.swim=damp(hero.swim,hero.swimming?1:0,hero.swimming?3.5:5,dt);
  const sw=hero.swim, g=1-sw, sp=hero.speed;
  const walking=ease(sp/1.3)*g, run=ease((sp-2.5)/2.2)*g;
  hero.phase+=dt*(sw>.5 ? 2.2+sp*2.2 : sp/lerp(.84,1.62,run)*Math.PI);
  const p=hero.phase, breath=Math.sin(t*1.6);
  K.root.position.set(hero.x,hero.y,hero.z); K.root.rotation.y=hero.heading;
  const air=hero.air?1:0; hero.airK=damp(hero.airK||0,air,10,dt); const j=hero.airK;

  const move=clamp(sp/1.2,0,1), tread=1-move;                        // blend inside the water
  const set=(b,x,y=0,z=0)=>b.rotation.set(x,y,z);
  // where each leg is in its stride (the footstep sounds fall on the heel strikes)
  const cyc=[0,1].map(i=>(p-Math.PI/2+i*Math.PI)/(Math.PI*2));
  const swing=Math.cos(cyc[0]*Math.PI*2), sideS=Math.sin(cyc[0]*Math.PI*2);     // +1: left leg forward
  const stand=(1-walking)*g*(1-j), shift=0;               // at rest the weight drifts from foot to foot
  K.leg.forEach((l,i)=>{
    const u=cyc[i], mix=(w,r)=>lerp(curve(w,u),curve(r,u),run)*DEG*walking;
    let thigh=-mix(GAIT.hipW,GAIT.hipR)-run*.10, knee=mix(GAIT.kneeW,GAIT.kneeR)+.03+Math.max(0,(i?shift:-shift))*.14, ankle=-mix(GAIT.ankW,GAIT.ankR);
    ankle-=Math.max(0,(i?shift:-shift))*.05;
    thigh=lerp(thigh,i?-.20:-.80,j); knee=lerp(knee,i?.50:1.25,j); ankle=lerp(ankle,.12,j);
    // legs in water: flutter kick ahead, a slow egg-beater when holding still
    const kick=Math.sin(t*9+i*Math.PI), beat=t*3.2+i*Math.PI;
    const wth=lerp(-.35+Math.sin(beat)*.35, .05+kick*.28, move), wkn=lerp(.75+Math.cos(beat)*.35, .12+Math.max(0,-kick)*.45, move);
    thigh=lerp(thigh,wth,sw); knee=lerp(knee,wkn,sw); ankle=lerp(ankle,lerp(.45,.9,move),sw);
    set(l.th,thigh,0,l.sx*(.012+sw*tread*.22)-shift*.02); set(l.kn,knee); set(l.ft,ankle,l.sx*.06);
    legs[i]=thigh;
  });

  // a heel lands: count it for the sound, and throw water if he is wading
  const stepNo=Math.floor(p/Math.PI+.5);
  if(stepNo!==hero.stepNo){ hero.stepNo=stepNo;
    if(!hero.air && !hero.swimming && sp>.35){ hero.footHits++;
      if(hero.y<-.12){ const f=K.leg[stepNo&1?0:1].ft; f.getWorldPosition(sole); splash(sole.x,sole.z,7+sp*3|0,.6+sp*.22); ripple(sole.x,sole.z,.5+sp*.2); } } }

  // hips turn with the stride, the shoulders turn against them
  const lean=(walking*.06+run*.20), pelvis=-swing*lerp(.09,.15,run)*walking, counter=swing*lerp(.14,.26,run)*walking;
  const bank=-hero.turn*.12*clamp(sp/4,0,1)*g;
  set(K.hips,0,pelvis,sideS*.045*walking+shift*.03);
  set(K.spine,lean*.7+breath*.006, counter*.45, bank-sideS*.030*walking-shift*.02);
  set(K.chest,lean*.4+j*.08+Math.abs(sideS)*.02*run, counter*.55, -sideS*.012*walking);
  K.chest.scale.set(1+breath*.006,1,1+breath*.012);
  const prone=lerp(.14,1.30,move)*sw;

  // head held straight and level, leading only a little into a turn
  hero.lookY=damp(hero.lookY||0,hero.turn*.35*walking*g,4.5,dt); hero.lookX=damp(hero.lookX||0,0,4.5,dt);
  const unturn=-(pelvis+counter);                                    // the eyes stay steady while the body twists
  set(K.neck,-lean*.45-prone*.35+hero.lookX*.4, hero.lookY*.4+unturn*.4, 0);
  set(K.head,-lean*.4-prone*.42+hero.lookX*.6, hero.lookY*.6+unturn*.6-(sw>.5?Math.sin(p)*.12*move:0), 0);

  // arms: each swings opposite its own leg; in the water, front crawl ahead and sculling when still
  const stroke=p*.85, roll=-Math.sin(stroke)*.36*move*sw;
  entries.length=0;
  const stow=hero.sheathed||sw>.45||hero.kneelK>.3||ride.active||ride.state==='walk', armed=!stow;
  K.arm.forEach((a,i)=>{
    const right=i===1, carry=right&&armed, own=Math.cos(cyc[i]*Math.PI*2+.18);
    let sx=own*lerp(.36,.85,run)*walking*(carry?.35:1)-run*(carry?.05:.12);
    let sz=a.sx*(.02+run*.07)+a.sx*breath*.008, el=-.06-walking*(.16+Math.max(0,-own)*.34)*(carry?.4:1)-run*(carry?.45:1.15);
    sx=lerp(sx,sx-.4,j); sz=lerp(sz,a.sx*.40,j);
    set(a.up,sx,0,sz); set(a.el,el);
    const ph=stroke+i*Math.PI, m=((ph%6.2832)+6.2832)%6.2832, pull=m<Math.PI?Math.sin(m):0, rec=m<Math.PI?0:-Math.sin(m);
    if(sw>.001){
      const scull=Math.sin(t*2.6), tsx=-.75+Math.cos(t*2.6)*.12, tsz=a.sx*(.80+scull*.32), tel=-.85+Math.cos(t*2.6)*.22;
      QA.setFromEuler(EU.set(tsx,0,tsz,'XYZ'));
      QB.setFromEuler(EU.set(m-Math.PI,0,a.sx*(.14+pull*.10+rec*.80),'XYZ'));
      a.up.quaternion.slerp(QA.slerp(QB,move),sw);
      set(a.el,lerp(el,lerp(tel,-.10-pull*.55-rec*1.45,move),sw));
    }
    const beat=Math.floor(ph/6.2832); if(beat!==a.beat){ a.beat=beat; if(sw>.9&&move>.6){ entries.push(a.hand); hero.handHits++; } }
    set(a.hand, carry?-run*.30+j*.2:0, -a.sx*1.45*sw, 0);
  });

  // the kneel: both knees down, open claws raised, head a little bowed
  const kn=hero.kneelK=damp(hero.kneelK,hero.kneel?1:0,5,dt);
  if(kn>.001){
    const to=(b,x,y,z)=>{ const r=b.rotation; r.set(lerp(r.x,x,kn),lerp(r.y,y,kn),lerp(r.z,z,kn)); };
    K.leg.forEach((l,i)=>{ to(l.th,i?-.32:-.22,0,l.sx*.16); to(l.kn,i?1.82:1.72,0,0); to(l.ft,.9,l.sx*.10,0); });
    to(K.spine,.07+breath*.012,0,0); to(K.chest,.05,0,0); to(K.neck,.08,0,0); to(K.head,.14,Math.sin(t*.4)*.06,0);
    K.arm.forEach((a,i)=>{ to(a.up,i?-.48:-.62,0,a.sx*.34); to(a.el,i?-1.55:-1.75,0,0); to(a.hand,0,-a.sx*.9,0); });
  }

  // drawing and putting away: the right hand reaches over the shoulder and the blade changes hands there
  hero.stowK=clamp((hero.stowK||0)+(stow?1:-1)*dt/(sw>.2?.45:.9),0,1);
  const reach=ease(Math.min(hero.stowK,1-hero.stowK)*2.3)*(1-sw);
  if(reach>.001){
    const a=K.arm[1];
    a.up.quaternion.slerp(reachQ,reach);
    set(a.el,lerp(a.el.rotation.x,-2.25,reach));
    set(a.hand,lerp(a.hand.rotation.x,.25,reach),a.hand.rotation.y*(1-reach),0);
    K.chest.rotation.y-=.22*reach; K.spine.rotation.y-=.08*reach; K.head.rotation.y+=.12*reach; K.head.rotation.x+=.10*reach;
  }

  // the whole body tips forward to swim, and floats so the head stays out
  K.hips.rotation.x=prone; K.hips.rotation.y=lerp(K.hips.rotation.y,roll,sw);
  K.head.rotation.y+=(-roll*.6+Math.max(0,-Math.sin(stroke))*.6*move)*sw;   // turns to breathe
  const bob=Math.sin(t*2.1)*.035;
  const swimHipY=-hero.y+lerp(-.50,-.04,move)+bob+Math.abs(Math.sin(stroke))*.02*move;
  K.hips.position.set((sideS*.028*walking*(1-run*.7)+shift*.025)*g, lerp(K.hipY,swimHipY,sw), 0);
  K.root.updateMatrixWorld(true);
  // keep the lowest sole on the ground
  let low=1e9;
  for(const l of K.leg) for(const o of [l.heel,l.toe]){ o.getWorldPosition(sole); low=Math.min(low,sole.y-hero.y); }
  if(hero.kneelK>.01) for(const l of K.leg){ l.kn.getWorldPosition(sole); low=Math.min(low,sole.y-hero.y-.075); }
  hero.off=damp(hero.off,hero.air?hero.off:-low,hero.air?0:30,dt);
  K.hips.position.y+=(hero.off + Math.max(0,-Math.cos(cyc[0]*Math.PI*4-.6))*.07*run)*g;   // a moment of flight between running steps
  K.root.updateMatrixWorld(true);
  if(ridePose(dt,t)) K.root.updateMatrixWorld(true);

  // the greatsword glides between the fist and his back
  M4.copy(K.arm[1].hand.matrixWorld).multiply(M5.makeTranslation(K.swordHeld.x,K.swordHeld.y,K.swordHeld.z)).decompose(hp,hq,one);
  M4.copy(K.chest.matrixWorld).multiply(M5.compose(K.stowPos,K.stowQ,one.set(1,1,1))).decompose(bp,bq,one);
  const b=ease((hero.stowK-.3)/.4);
  hp.lerp(bp,b); hq.slerp(bq,b);
  K.sword.position.copy(hp).sub(K.root.position).applyAxisAngle(UP,-hero.heading);
  K.sword.quaternion.setFromAxisAngle(UP,-hero.heading).multiply(hq);
  K.grip.visible=b>.5;
  K.root.updateMatrixWorld(true); syncBones();
  if(cart){ cart.reins(ride.state==='on'?1:ride.state==='climb'?ease((ride.t/ride.T-.7)/.3):ride.state==='dismount'?ease(1-ride.t/ride.T*3):0);
    const far=hyp(hero.x-cart.x,hero.z-cart.z)>7, label=ride.state==='on'||ride.state==='dismount'?'⬇️ Get off':ride.state==='off'?(far?'🐎 Call':'🐎 Ride'):'🐎 …';
    if(label!==cartLabel){ cartLabel=label; $('bCart').textContent=label; } }
  for(const h of entries){ h.getWorldPosition(_v); splash(_v.x,_v.z,9,.8); ripple(_v.x,_v.z,.8); }
  wind.x=Math.sin(t*.53)*.55+.65; wind.z=Math.sin(t*.71+2)*.35+.18; wind.s=.45+.3*Math.sin(t*.9)+sp*.22;
  stepCape(dt,t,wind,groundAt,sw);
}
var camera;
var portrait,firstCam;
function placeCamera(dt){
  cam3.idle+=dt;
  // drift round behind him while he walks and nobody is steering the view
  if(cam3.idle>2.2 && (hero.speed>.6||(cart&&ride.active&&cart.v>1)) && !pointers.size){
    const behind=hero.heading+Math.PI, d=angleDiff(behind,cam3.yaw);
    if(Math.abs(d)<2.4) cam3.yaw+=d*Math.min(1,dt*.55);
  }
  const ty=lerp(hero.y+1.42-.40*hero.kneelK, .38, hero.swim);
  _v.set(hero.x,ty,hero.z);
  if(firstCam) cam3.target.copy(_v); else { const k=1-Math.exp(-dt*11); cam3.target.lerp(_v,k); }
  ride.cam=damp(ride.cam||0,ride.active?1:0,3,dt);
  const want=(portrait?6.1:5.4)*cam3.zoom*(1+ride.cam*.55), cp=Math.cos(cam3.pitch), dx=Math.sin(cam3.yaw)*cp, dy=Math.sin(cam3.pitch), dz=Math.cos(cam3.yaw)*cp;
  // pull in if the cliff, the cabin or a hill is in the way
  let free=want;
  for(let i=1;i<=14;i++){ const d=want*i/14, x=cam3.target.x+dx*d, y=cam3.target.y+dy*d, z=cam3.target.z+dz*d;
    const [lx,lz]=cabLocal(x,z);
    const hitCab=Math.abs(lx)<3.9&&Math.abs(lz)<3.0&&y<floorY+4.4;
    const hitCliff=x>CL0&&x<CL1&&cliffTop(x)>2&&y<cliffTop(x)&&z<cliffFace(x,y)+.4&&z>cliffZ(x)-9;
    if(hitCab||hitCliff||y<groundH(x,z)+.15){ free=Math.max(1.3,want*(i-1)/14); break; } }
  cam3.d=firstCam?free:damp(cam3.d,free,free<cam3.d?14:3,dt); firstCam=false;
  camera.position.set(cam3.target.x+dx*cam3.d, cam3.target.y+dy*cam3.d, cam3.target.z+dz*cam3.d);
  camera.position.y=Math.max(camera.position.y, Math.max(walkH(camera.position.x,camera.position.z,camera.position.y),0)+.3);
  camera.lookAt(cam3.target.x, cam3.target.y+(portrait?.34:.28), cam3.target.z);
  camera.updateMatrixWorld();
}
var flip;
async function buildShadowScene(){
  for(let x=-128;x<128;x+=64) for(let z=-192;z<64;z+=64){ const m=new THREE.Mesh(chunkGeo(x,z,64),depthPlain); shadowScene.add(m); await tick(); }
  const caster=(o,d)=>{ const m=new THREE.Mesh(o.geometry,d); m.matrixAutoUpdate=false; m.matrix.copy(o.matrixWorld); shadowScene.add(m); };
  caster(cliffHi,depthPlain);
  for(const grp of welded) grp.traverse(o=>{ if(o.isMesh && o.material!==winMat && o.material!==lampGlass) caster(o,depthPlain); });
  const inst=(list,geo,d)=>{ if(!list.length) return; const m=makeInst(geo,d,list.length); fillInst(m,list); m.frustumCulled=false; shadowScene.add(m); };
  const near=a=>a.filter(t=>t.x>-150&&t.x<150&&t.z>-215&&t.z<90);
  for(let v=0;v<2;v++) inst(near(allTrees).filter(t=>t.v%2===v),geoTree1[v],treeDepth);
  inst(near(stones),stoneGeoD(1,1),depthPlain);
}
var shadowSize;
function bakeShadow(size){
  if(size!==shadowRT.width){ shadowRT.depthTexture.dispose(); shadowRT.dispose(); shadowRT=depthRT(size); }
  const cam=new THREE.OrthographicCamera(-1,1,1,-1,1,900), target=new THREE.Vector3(2,8,-62);
  cam.position.copy(target).addScaledVector(SUN,420); cam.lookAt(target); cam.updateMatrixWorld();
  const inv=cam.matrixWorld.clone().invert(); let bx=[1e9,-1e9],by=[1e9,-1e9];
  for(const x of [-112,116]) for(const y of [-2,36]) for(const z of [-190,44]){
    const v=new THREE.Vector3(x,y,z).applyMatrix4(inv); bx=[Math.min(bx[0],v.x),Math.max(bx[1],v.x)]; by=[Math.min(by[0],v.y),Math.max(by[1],v.y)]; }
  cam.left=bx[0]; cam.right=bx[1]; cam.bottom=by[0]; cam.top=by[1]; cam.updateProjectionMatrix();
  U.uShadowMat.value.copy(flip).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  U.uShadow.value=null;       // never bound while it is being written
  renderer.setRenderTarget(shadowRT); renderer.clear(); renderer.render(shadowScene,cam);
  U.uShadow.value=shadowRT.depthTexture; shadowSize=size;
}
var kCam;
var casters,casterMats;
function knightShadowPass(){
  _v.set(hero.x, lerp(hero.y+.9,-.1,hero.swim), hero.z);
  let half=1.7;
  if(cart && Math.hypot(hero.x-cart.x,hero.z-cart.z)<9){ const [mx,mz]=cart.at(0,1.4); half=ride.active?4.2:6; if(ride.active) _v.set(mx,cart.y+1,mz); else _v.set((hero.x+mx)/2,_v.y,(hero.z+mz)/2); }
  if(kCam.right!==half){ kCam.left=kCam.bottom=-half; kCam.right=kCam.top=half; kCam.updateProjectionMatrix(); }
  kCam.position.copy(_v).addScaledVector(SUN,10); kCam.lookAt(_v); kCam.updateMatrixWorld();
  U.uKMat.value.copy(flip).multiply(kCam.projectionMatrix).multiply(kCam.matrixWorldInverse);
  U.uKShadow.value=null;
  if(!casters){ casters=knightMeshes; casterMats=casters.map(m=>m.material); }
  for(let i=0;i<casters.length;i++) casters[i].material=depthMats[i];
  renderer.setRenderTarget(knightRT); renderer.clear(); renderer.render(scene,kCam);
  for(let i=0;i<casters.length;i++) casters[i].material=casterMats[i];
  U.uKShadow.value=knightRT.depthTexture;
}
var PRESETS;
var weak;
var ceiling,climbed,cardName,roomy,raised,noRaise;
var mode,tier,Q,scale;
function setTier(name){
  const old=Q; tier=name; Q=PRESETS[name];
  applyRanges();
  if(old.grassStep!==Q.grassStep){ makeCover(); stream.rebuild=20; }
  stream.pending=true; stream.tx=stream.lx=1e9;
  if(shadowSize && shadowSize!==Q.shadow) bakeShadow(Q.shadow);
  mistMat.uniforms.uSteps.value=Q.mist;
  resize();
}
function setMode(m){
  mode=m; scale=1; noRaise=false; raised=false; roomy=0; ceiling=1; climbed=false; setTier(m==='auto'?(isTouch?'low':weak?'med':'high'):m);
  for(const b of document.querySelectorAll('#quality button')) b.classList.toggle('on',b.dataset.q===m);
  try{ localStorage.setItem('valleyQuality2',m); }catch(e){}
}
function resize(){
  const w=innerWidth||1, h=innerHeight||1, asp=w/h;
  portrait=asp<1;
  const hMin=THREE.MathUtils.degToRad(42), t=smooth(.56,1.5,asp);
  let vfov=THREE.MathUtils.degToRad(lerp(66,43,t));
  if(2*Math.atan(Math.tan(vfov/2)*asp)<hMin) vfov=2*Math.atan(Math.tan(hMin/2)/asp);
  camera.fov=THREE.MathUtils.radToDeg(vfov); camera.aspect=asp; camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[9]=-lerp(.17,.15,t);          // lens shift keeps the peaks in frame
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  let pr=Math.min(devicePixelRatio||1,Q.pr);
  const px=w*h*pr*pr; if(px>Q.px) pr*=Math.sqrt(Q.px/px);
  pr*=scale;
  U.uTaps.value=(tier==='low'||tier==='high'||scale<.85)?2:4;
  reflAge=99;                                 // resizing empties the mirror
  renderer.setPixelRatio(pr); renderer.setSize(w,h,false);
  const W=Math.max(8,Math.round(w*pr)), H=Math.max(8,Math.round(h*pr));
  sceneRT.setSize(W,H); reflRT.setSize(W>>2,H>>2);
  mistRT.setSize(Math.max(2,W>>2),Math.max(2,H>>2));
  bloomA.setSize(W>>2,H>>2); bloomB.setSize(W>>2,H>>2); bloomC.setSize(Math.max(1,W>>3),Math.max(1,H>>3)); bloomD.setSize(Math.max(1,W>>3),Math.max(1,H>>3));
  finalMat.uniforms.px.value.set(2/W,2/H); finalMat.uniforms.fx.value.set(1/W,1/H); brightMat.uniforms.px.value.set(1/W,1/H);
  ripples.points.material.uniforms.uScale.value=H/(2*Math.tan(vfov/2))*1.0;
}
var reflOn,reflAge,frameNo;
var nightWant,nightNow;
var daySun,daySH;
var moonSun,moonSH;
function stepNight(dt){
  if(nightNow===nightWant) return;
  nightNow=nightWant>nightNow?Math.min(1,nightNow+dt/1.5):Math.max(0,nightNow-dt/1.5);
  U.uNight.value=nightNow;
  U.uSunCol.value.copy(daySun).lerp(moonSun,nightNow);
  U.uSH.value.forEach((v,i)=>v.set(daySH[i].x*lerp(1,moonSH.x,nightNow), daySH[i].y*lerp(1,moonSH.y,nightNow), daySH[i].z*lerp(1,moonSH.z,nightNow)));
}
function toggleNight(){ nightWant=1-nightWant; $('bNight').textContent=nightWant?'☀️ Day':'🌙 Night'; }
var clothBall;
function blur(src,tmp){
  blurMat.uniforms.tex.value=src.texture; blurMat.uniforms.dir.value.set(1/src.width,0); pass(blurMat,tmp);
  blurMat.uniforms.tex.value=tmp.texture; blurMat.uniforms.dir.value.set(0,1/src.height); pass(blurMat,src);
}
var frustum,pm,waterBox;
function frame(t,dt,builds=1,budget=3){
  U.uTime.value=t;
  stepNight(dt);
  moveHero(dt); animateHero(dt,t); stepWater(dt); stepCast(dt,t); placeCamera(dt);
  U.uFocus.value.set(hero.x,hero.y,hero.z);
  frameNo++;
  streamWorld(hero.x,hero.z,builds,budget);
  const cd=Math.hypot(hero.x-CABIN.x,hero.z-CABIN.z), want=cliffWant(); cliffHi.visible=want; cliffLo.visible=!want;
  knightShadowPass();
  // mirror: only while the lake is near enough and on screen
  pm.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
  const near=tier!=='low' && lakeSDF(camera.position.x,camera.position.z)<Q.refl && camera.position.y<24;
  reflOn=damp(reflOn,near?1:0,4,dt); if(reflOn<.02&&!near) reflOn=0;
  waterU.uReflOn.value=reflOn;
  const seen=frustum.intersectsBox(waterBox);
  // the mirror is redrawn every 2nd or 3rd frame; its matrix is kept with it, so the old image stays in place
  reflAge++;
  if(seen&&reflOn>0){ if(reflAge>=Q.reflEvery){ renderMirror(camera); reflAge=0; } }
  else reflAge=99;
  clothBall.center.set(hero.x,hero.y+1,hero.z);
  clothNormals=frustum.intersectsSphere(clothBall) && (camera.position.distanceToSquared(clothBall.center)<81 || frameNo%3===0);
  renderer.setRenderTarget(sceneRT); renderer.clear(); renderer.render(scene,camera);
  mistMat.uniforms.uInvVP.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
  mistMat.uniforms.uCam.value.copy(camera.position);
  if(Q.mist) pass(mistMat,mistRT); else { renderer.setRenderTarget(mistRT); renderer.clear(); }
  brightMat.uniforms.tex.value=sceneRT.texture; pass(brightMat,bloomA);
  blur(bloomA,bloomB);
  blurMat.uniforms.tex.value=bloomA.texture; blurMat.uniforms.dir.value.set(1/bloomA.width,1/bloomA.height); pass(blurMat,bloomC);
  blur(bloomC,bloomD);
  pass(finalMat,null);
}
var cliffWant;
var ride;
var cart;
var CART_AT;
var F_CART;
var V_CART;
var D_CART;

GHV.push(async()=>{
skinTex=new THREE.Texture(await createImageBitmap(new Blob([arr(Uint8Array,HEAD.tex)],{type:'image/webp'})));
;skinTex.flipY=false;
;skinTex.colorSpace=THREE.SRGBColorSpace;
;skinTex.wrapS=skinTex.wrapT=THREE.RepeatWrapping;
;skinTex.magFilter=THREE.LinearFilter;
;skinTex.minFilter=THREE.LinearMipmapLinearFilter;
;skinTex.anisotropy=4;
;skinTex.needsUpdate=true;
KU={uWet:{value:0}};
MAXB=18;
;KU.uBones={value:[...Array(MAXB)].map(()=>new THREE.Matrix4())};
CW_=11;
CH_=15;
clothData=new Float32Array(CW_*CH_*3*4);
clothTex=new THREE.DataTexture(clothData,CW_,CH_*3,THREE.RGBAFormat,THREE.FloatType);
;clothTex.needsUpdate=true;
;KU.uCloth={value:clothTex};
SKIN=`
uniform mat4 uBones[${MAXB}]; attribute vec4 aB;
mat4 skinM(){ float w=aB.z/255.; return uBones[int(aB.x+.5)]*(1.-w)+uBones[int(aB.y+.5)]*w; }`;
CLOTH=`
uniform mat4 uBones[${MAXB}]; uniform highp sampler2D uCloth; attribute vec3 aOff; attribute vec2 aCu;
vec3 grid(ivec2 i, vec2 f, int row){ ivec2 o=ivec2(0,row*${CH_});
  return mix(mix(texelFetch(uCloth,o+i,0).xyz, texelFetch(uCloth,o+i+ivec2(1,0),0).xyz, f.x),
             mix(texelFetch(uCloth,o+i+ivec2(0,1),0).xyz, texelFetch(uCloth,o+i+ivec2(1,1),0).xyz, f.x), f.y); }
/* each cloak vertex rides on the simulated sheet at (u,v), offset in the sheet's local frame; the collar stays on the chest */
void cloth(out vec3 P, out vec3 N, vec3 restN){
  vec2 g=aCu*vec2(${CW_-1}.,${CH_-1}.); vec2 i=min(floor(g),vec2(${CW_-2}.,${CH_-2}.)); vec2 f=g-i; ivec2 c=ivec2(i);
  vec3 tu=normalize(grid(c,f,1)), tv=grid(c,f,2); tv=normalize(tv-tu*dot(tv,tu)); vec3 n=cross(tu,tv);
  P=grid(c,f,0)+tu*aOff.x+tv*aOff.y+n*aOff.z; N=tu*restN.x+tv*restN.y+n*restN.z;
  float w=smoothstep(0.,.16,aCu.y); mat4 B=uBones[2];
  P=mix((B*vec4(position,1.)).xyz,P,w); }`;
V_BODY=SKIN+`
attribute vec4 aN; varying vec3 vP,vN; varying vec2 vUv;
void main(){ mat4 B=skinM(); vec4 w=B*vec4(position,1.); vP=w.xyz; vN=mat3(B)*aN.xyz; vUv=uv; gl_Position=projectionMatrix*viewMatrix*w; }`;
V_CLOAK=CLOTH+`
attribute vec4 aN; varying vec3 vP,vN; varying vec2 vUv;
void main(){ vec3 P,N; cloth(P,N,aN.xyz); vP=P; vN=N; vUv=uv; gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`;
F_KN=G_COMMON+`
uniform sampler2D uMap; uniform float uMetal, uRough, uWet; varying vec3 vP,vN; varying vec2 vUv;
vec3 env(vec3 r, float rough){
  float y=r.y, s=pow(max(dot(normalize(r.xz+.0001),normalize(uSun.xz)),0.),2.);
  vec3 hor=mix(vec3(.50,.50,.64),vec3(1.35,.70,.30),s);
  vec3 sky=mix(mix(hor,vec3(.25,.40,.66),smoothstep(0.,.35,y)),vec3(.07,.15,.40),smoothstep(.3,.95,y));
  vec3 land=mix(vec3(.10,.085,.035),vec3(.025,.035,.018),smoothstep(0.,.7,-y));
  vec3 c=mix(land,sky,smoothstep(-.08-rough*.4,.10+rough*.4,y));
  c+=vec3(3.,1.7,.7)*pow(max(dot(r,uSun),0.),mix(120.,6.,rough));
  c=mix(c,c*vec3(.05,.08,.18),uNight);
  return mix(c,skyIrr(r)*1.1,rough*rough);
}
void main(){
  if(uClip>.5 && vP.y<-.05) discard;
  vec3 V=normalize(cameraPosition-vP), N=normalize(vN); if(!gl_FrontFacing && dot(N,V)<0.) N=-N;
  vec3 alb=texture(uMap,vUv).rgb*1.6; float lum=dot(alb,vec3(.3,.6,.1));
  float wet=max(uWet,1.-smoothstep(-.02,.12,vP.y));
  float rough=clamp(uRough-lum*.5,.16,1.)*(1.-.5*wet); alb*=1.-.36*wet;
  vec3 H=normalize(V+uSun); float sh=shadowAt(vP,N);
  float ndl=max(dot(N,uSun),0.), ndv=max(dot(N,V),.001), ndh=max(dot(N,H),0.), vdh=max(dot(V,H),0.);
  float a=max(rough*rough,.02), a2=a*a, den=ndh*ndh*(a2-1.)+1.;
  float D=a2/(3.14159*den*den), k=a*.5, Gs=1./((ndl*(1.-k)+k)*(ndv*(1.-k)+k)*4.);
  vec3 F0=mix(vec3(.04),alb*2.+.04,uMetal), F=F0+(1.-F0)*pow(1.-vdh,5.);
  vec3 spec=min(F*D*Gs,vec3(5.))*ndl*uSunCol*sh;
  float ao=mix(.55,1.,smoothstep(-.6,.6,N.y));
  vec3 diff=alb*(1.-uMetal*.5)*(uSunCol*ndl*sh*.9+skyIrr(N)*ao);
  vec3 Fe=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-ndv,5.);
  vec3 refl=env(reflect(-V,N),rough)*Fe*ao*mix(.12,.9,uMetal);
  float rim=pow(1.-ndv,3.)*max(dot(N,uSun)*.5+.5,0.)*max(dot(-V,uSun)*.5+.5,0.);
  vec3 c=diff+spec+refl+vec3(1.,.55,.22)*rim*.30*(.3+.7*sh)+alb*lampLight(vP,N);
  gl_FragColor=vec4(haze(c,vP,cameraPosition),0.);
}`;
knightMeshes=[];
depthMats=[];
F_WHITE=`void main(){ gl_FragColor=vec4(1.); }`;
;for(const [part,vs,metal,rough] of [['body',V_BODY,.6,.48],['cloak',V_CLOAK,0,.95]]){
  const d=HEAD[part], g=new THREE.BufferGeometry();
  const pos=Float32Array.from(arr(Int16Array,d.pos),v=>v/12000);
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.BufferAttribute(arr(Uint16Array,d.uv),2,true));
  g.setAttribute('aN',new THREE.BufferAttribute(arr(Int8Array,d.nr),4,true));
  if(part==='body') g.setAttribute('aB',new THREE.BufferAttribute(arr(Uint8Array,d.a),4));
  else { g.setAttribute('aOff',new THREE.BufferAttribute(Float32Array.from(arr(Int16Array,d.off),v=>v/27000),3));
    g.setAttribute('aCu',new THREE.BufferAttribute(arr(Uint16Array,d.cu),2,true)); }
  g.setIndex(new THREE.BufferAttribute(arr(Uint16Array,d.idx),1));
  const m=mat(vs,F_KN,{uMap:{value:skinTex},uMetal:{value:metal},uRough:{value:rough},uWet:KU.uWet,uBones:KU.uBones,uCloth:KU.uCloth},{side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(g,m); mesh.frustumCulled=false; mesh.layers.enable(1); scene.add(mesh); knightMeshes.push(mesh);
  const head=vs.slice(0,vs.indexOf('attribute vec4 aN;'));
  depthMats.push(new THREE.ShaderMaterial({uniforms:{uBones:KU.uBones,uCloth:KU.uCloth},side:THREE.DoubleSide,fragmentShader:F_WHITE,
    vertexShader:head+(part==='body'?`void main(){ gl_Position=projectionMatrix*viewMatrix*skinM()*vec4(position,1.); }`
      :`void main(){ vec3 P,N; cloth(P,N,vec3(0.,0.,1.)); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`)}));
}
/* ── skeleton ── */
J=HEAD.J;
K={root:new THREE.Group()};
boneList=[];
bindInv=[];
;{
  const V=n=>new THREE.Vector3(...J[n]);
  const B=(name,parent,pn)=>{ const b=new THREE.Group(); b.position.copy(V(name)); if(pn) b.position.sub(V(pn)); parent.add(b);
    const i=HEAD.names.indexOf(name); boneList[i]=b; bindInv[i]=new THREE.Matrix4().makeTranslation(-J[name][0],-J[name][1],-J[name][2]); return b; };
  K.hips=B('hips',K.root,null); K.hipY=J.hips[1];
  K.spine=B('spine',K.hips,'hips'); K.chest=B('chest',K.spine,'spine'); K.neck=B('neck',K.chest,'chest'); K.head=B('head',K.neck,'neck');
  K.arm=[['L',1],['R',-1]].map(([s,sx])=>{ const up=B('up'+s,K.chest,'chest'), el=B('el'+s,up,'up'+s), hand=B('hand'+s,el,'el'+s); return {up,el,hand,sx,beat:0}; });
  K.leg=[['L',1],['R',-1]].map(([s,sx])=>{ const th=B('th'+s,K.hips,'hips'), kn=B('kn'+s,th,'th'+s), ft=B('ft'+s,kn,'kn'+s);
    const heel=new THREE.Object3D(); heel.position.set(0,-J['ft'+s][1],-.07); ft.add(heel);
    const toe=new THREE.Object3D(); toe.position.set(0,-J['ft'+s][1],.15); ft.add(toe);
    return {th,kn,ft,heel,toe,sx}; });
  /* the greatsword: in the right hand, or slung across his back */
  K.sword=B('sword',K.arm[1].hand,'handR'); K.swordHeld=K.sword.position.clone();
  const basis=(d,n)=>new THREE.Matrix4().makeBasis(d,n,d.clone().cross(n));
  const from=basis(new THREE.Vector3(0,-.853,.522).normalize(),new THREE.Vector3(1,0,0));
  const to=basis(new THREE.Vector3(.40,-.916,0).normalize(),new THREE.Vector3(0,0,-1));
  K.stowQ=new THREE.Quaternion().setFromRotationMatrix(to.multiply(from.transpose()));
}
/* the sword hangs free of the hand so it can travel; its grip is hidden inside the fist, so give it one for the journey */
;{
  K.root.add(K.sword); K.stowPos=new THREE.Vector3(-.25,.34,-.40);
  const bd=HEAD.body, aB=arr(Uint8Array,bd.a), uvs=arr(Uint16Array,bd.uv); let s=0; for(let i=0;i<aB.length/4;i++) if(aB[i*4]===17){ s=i; break; }
  const d=new THREE.Vector3(0,.853,-.522).normalize(), o=new THREE.Vector3(...J.sword), q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d);
  const parts=[new THREE.CylinderGeometry(.020,.024,.30,8).translate(0,.13,0), new THREE.SphereGeometry(.042,8,6).translate(0,.30,0), new THREE.BoxGeometry(.05,.035,.19).translate(0,-.01,0)];
  const P=[],N=[],U=[],B=[];
  for(const part of parts){ const g=part.toNonIndexed().applyQuaternion(q).translate(o.x,o.y,o.z), p=g.attributes.position, n=g.attributes.normal;
    for(let i=0;i<p.count;i++){ P.push(p.getX(i),p.getY(i),p.getZ(i)); N.push(n.getX(i),n.getY(i),n.getZ(i),0); U.push(uvs[s*2]/65535,uvs[s*2+1]/65535); B.push(17,17,0,0); } }
  const g=new THREE.BufferGeometry();
  for(const [name,a,n] of [['position',P,3],['aN',N,4],['uv',U,2],['aB',B,4]]) g.setAttribute(name,new THREE.Float32BufferAttribute(a,n));
  K.grip=new THREE.Mesh(g,knightMeshes[0].material); K.grip.frustumCulled=false; K.grip.layers.enable(1); K.grip.visible=false; scene.add(K.grip);
  knightMeshes.push(K.grip); depthMats.push(depthMats[0]);
}
;scene.add(K.root);
syncBones=()=>boneList.forEach((b,i)=>KU.uBones.value[i].multiplyMatrices(b.matrixWorld,bindInv[i]));
/* ── cloak physics: a small cloth simulation in world space, fitted to the model's own cloak ── */
cape={p:new Float32Array(CW_*CH_*3), q:new Float32Array(CW_*CH_*3), links:[], rest:[], ready:false, acc:0};
;{
  const R=HEAD.rest, c=J.chest;
  for(let k=0;k<CW_*CH_;k++) cape.rest.push(new THREE.Vector3(R[k*3]-c[0],R[k*3+1]-c[1],R[k*3+2]-c[2]));
  const link=(a,b,s)=>cape.links.push([a*3,b*3,cape.rest[a].distanceTo(cape.rest[b]),s]);
  for(let j=0;j<CH_;j++)for(let i=0;i<CW_;i++){ const a=j*CW_+i;
    if(i<CW_-1) link(a,a+1,1); if(j<CH_-1) link(a,a+CW_,1);
    if(i<CW_-1&&j<CH_-1){ link(a,a+CW_+1,.5); link(a+1,a+CW_,.5); }
    if(i<CW_-2) link(a,a+2,.25); if(j<CH_-2) link(a,a+2*CW_,.12); }
}
_v=new THREE.Vector3();
_w=new THREE.Vector3();
_fwd=new THREE.Vector3();
clothNormals=true;
pinW=cape.rest.map(()=>new THREE.Vector3());
// the rest shape, carried by the chest
/* body spheres the cloth may not enter: [bone, x, y, z, radius] */
capeBalls=[[K.chest,0,.04,0,.17],[K.spine,0,0,0,.16],[K.hips,0,0,0,.18],[K.hips,0,-.17,0,.17],
  [K.leg[0].th,0,-.22,0,.11],[K.leg[1].th,0,-.22,0,.11],[K.leg[0].kn,0,-.02,0,.09],[K.leg[1].kn,0,-.02,0,.09],[K.leg[0].kn,0,-.24,0,.085],[K.leg[1].kn,0,-.24,0,.085]];
balls=capeBalls.map(()=>[0,0,0,0]);
LN=cape.links.length;
linkI=new Int32Array(LN);
linkJ=new Int32Array(LN);
linkL=new Float64Array(LN);
linkS=new Float64Array(LN);
;for(let n=0;n<LN;n++){ const l=cape.links[n]; linkI[n]=l[0]; linkJ[n]=l[1]; linkL[n]=l[2]; linkS[n]=l[3]; }
/* ═════════════ the world he can bump into ═════════════ */
DOCKQ=(()=>{ const c=Math.cos(dock.rotation.y), s=Math.sin(dock.rotation.y); return {c,s,len:8.2,y:.50}; })();
dockLocal=(x,z)=>{ const dx=x-dock.position.x, dz=z-dock.position.z; return [dx*DOCKQ.c-dz*DOCKQ.s, dx*DOCKQ.s+dz*DOCKQ.c]; };
onDock=(x,z,pad=0)=>{ const dx=x-dock.position.x, dz=z-dock.position.z, a=dx*DOCKQ.c-dz*DOCKQ.s, b=dx*DOCKQ.s+dz*DOCKQ.c; return a>-.75-pad && a<DOCKQ.len+.05+pad && Math.abs(b)<.97+pad; };
cabC=Math.cos(cabin.rotation.y);
cabS=Math.sin(cabin.rotation.y);
floorY=cabin.position.y;
cabLocal=(x,z)=>{ const dx=x-CABIN.x, dz=z-CABIN.z; return [dx*cabC-dz*cabS, dx*cabS+dz*cabC]; };
/* porch and steps in front of the door */
PORCH=[[-.9,1.1,2.5,3.66,floorY+.08],[-.75,.95,3.53,3.87,floorY+.02],[-.69,.89,3.83,4.17,floorY-.15],[-.63,.83,4.13,4.47,floorY-.32]];
/* tree trunks, lamp posts and boulders, hashed so only neighbours are tested */
solidsHash=new Map();
RAD=.32;
/* ═════════════ water effects ═════════════ */
ripples={i:0,list:waterU.uRip.value,drops:[],n:220};
;{
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(ripples.n*3).fill(-50),3));
  g.setAttribute('aL',new THREE.BufferAttribute(new Float32Array(ripples.n),1));
  ripples.points=new THREE.Points(g,mat(`
    attribute float aL; uniform float uScale; varying float vA;
    void main(){ vec4 mv=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; vA=aL; gl_PointSize=clamp(uScale*.035/-mv.z,1.,18.); }`,
    `varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; if(vA<=0.||r>1.) discard; gl_FragColor=vec4(.85,.86,.92,(1.-r*r)*min(vA*2.,.85)); }`,
    {uScale:{value:700}},keepBloomMask));
  ripples.points.frustumCulled=false; ripples.points.renderOrder=13; scene.add(ripples.points);
  for(let i=0;i<ripples.n;i++) ripples.drops.push({x:0,y:-50,z:0,vx:0,vy:0,vz:0,l:0});
}
dropI=0;
/* ═════════════ input: keys, mouse, touch ═════════════ */
keys=new Set();
stick={x:0,y:0};
touchRun=false;
jumpQueued=false;
$=id=>document.getElementById(id);
isTouch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1;
;if(isTouch) document.body.classList.add('touch');
;addEventListener('keydown',e=>{
  if(/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  keys.add(e.code); if(!e.repeat){ if(e.code==='Space') jumpQueued=true; if(e.code==='KeyV') hero.visor=!hero.visor; if(e.code==='KeyR') hero.sheathed=!hero.sheathed; }
});
;addEventListener('keyup',e=>keys.delete(e.code));
;addEventListener('blur',()=>{ keys.clear(); stick.x=stick.y=0; });
cam3={yaw:0,pitch:.085,dist:5.4,zoom:1,idle:0,target:new THREE.Vector3(), d:5.4};
pointers=new Map();
pinch=0;
el=renderer.domElement;
;el.addEventListener('pointerdown',e=>{ pointers.set(e.pointerId,[e.clientX,e.clientY]); el.setPointerCapture(e.pointerId); pinch=0; });
;el.addEventListener('pointermove',e=>{
  const p=pointers.get(e.pointerId); if(!p) return;
  const dx=e.clientX-p[0], dy=e.clientY-p[1]; p[0]=e.clientX; p[1]=e.clientY; cam3.idle=0;
  if(pointers.size===1){ cam3.yaw-=dx/innerWidth*4.2; cam3.pitch=clamp(cam3.pitch+dy/innerHeight*2.6,-.12,1.15); }
  else { const [a,b]=[...pointers.values()], d=hyp(a[0]-b[0],a[1]-b[1]); if(pinch) cam3.zoom=clamp(cam3.zoom*pinch/d,.55,2.0); pinch=d; }
});
drop=e=>{ pointers.delete(e.pointerId); pinch=0; };
;el.addEventListener('pointerup',drop);
;el.addEventListener('pointercancel',drop);
;el.addEventListener('wheel',e=>{ e.preventDefault(); cam3.zoom=clamp(cam3.zoom*Math.exp(e.deltaY*.0011),.55,2.0); },{passive:false});
;{
  const pad=$('stick'), nub=$('nub'); let id=null;
  const move=e=>{ const r=pad.getBoundingClientRect(), R0=r.width*.38; let x=(e.clientX-r.left-r.width/2)/R0, y=(e.clientY-r.top-r.height/2)/R0;
    const l=hyp(x,y); if(l>1){ x/=l; y/=l; } stick.x=x; stick.y=y; nub.style.transform=`translate(${x*R0}px,${y*R0}px)`; };
  pad.addEventListener('pointerdown',e=>{ id=e.pointerId; pad.setPointerCapture(id); move(e); e.preventDefault(); });
  pad.addEventListener('pointermove',e=>{ if(e.pointerId===id) move(e); });
  const end=e=>{ if(e.pointerId!==id) return; id=null; stick.x=stick.y=0; nub.style.transform=''; };
  pad.addEventListener('pointerup',end); pad.addEventListener('pointercancel',end);
  const press=(b,down,up)=>{ b.addEventListener('pointerdown',e=>{ e.preventDefault(); down(); }); for(const n of ['pointerup','pointercancel','pointerleave']) b.addEventListener(n,()=>up?.()); };
  press($('bJump'),()=>{ jumpQueued=true; keys.add('TouchJump'); },()=>keys.delete('TouchJump'));
  press($('bRun'),()=>{ touchRun=!touchRun; $('bRun').classList.toggle('on',touchRun); });
  press($('bVisor'),()=>{ hero.visor=!hero.visor; });
  press($('bSword'),()=>{ hero.sheathed=!hero.sheathed; });
  document.addEventListener('contextmenu',e=>e.preventDefault());
}
/* ═════════════ the knight's movement and animation ═════════════ */
hero={x:0,y:0,z:1.5,heading:Math.PI,vx:0,vz:0,vy:0,air:false,phase:0,speed:0,swim:0,swimming:false,wet:0,off:0,
  visor:false,sheathed:false,kneel:false,kneelK:0,visorK:0,ripT:0,strokeT:0,stepNo:0,footHits:0,handHits:0,time:0,turn:0};
angleDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
damp=(a,b,k,dt)=>lerp(a,b,1-Math.exp(-k*dt));
legs=[0,0];
wind={x:0,z:0,s:0};
groundAt=(x,z)=>{ const w=walkH(x,z,hero.y+.3); return w<-.02?-9:w; };
Q1=new THREE.Quaternion();
Q2=new THREE.Quaternion();
EU=new THREE.Euler();
sole=new THREE.Vector3();
QA=new THREE.Quaternion();
QB=new THREE.Quaternion();
/* one stride of a human leg, in degrees, from heel strike (0) round to the next (1): [time, angle] */
GAIT={
  hipW:[[0,28],[.12,22],[.30,4],[.50,-12],[.62,-4],[.75,22],[.87,31]],
  kneeW:[[0,4],[.13,18],[.27,9],[.40,5],[.52,16],[.62,42],[.73,62],[.86,28],[.95,5]],
  ankW:[[0,0],[.08,-6],[.25,4],[.45,11],[.62,-17],[.75,-2],[.90,2]],
  hipR:[[0,36],[.15,20],[.30,-6],[.40,-16],[.55,8],[.72,48],[.85,54]],
  kneeR:[[0,20],[.14,44],[.28,28],[.40,30],[.55,82],[.66,108],[.80,68],[.92,22]],
  ankR:[[0,6],[.16,20],[.38,-22],[.55,-10],[.75,2],[.90,8]]
};
UP=new THREE.Vector3(0,1,0);
cartBall=new THREE.Sphere(new THREE.Vector3(),8);
ease=x=>{ x=clamp(x,0,1); return x*x*(3-2*x); };
DEG=Math.PI/180;
reachQ=new THREE.Quaternion().setFromEuler(new THREE.Euler(-2.65,0,-.34,'XYZ'));
hp=new THREE.Vector3();
hq=new THREE.Quaternion();
bp=new THREE.Vector3();
bq=new THREE.Quaternion();
one=new THREE.Vector3();
M4=new THREE.Matrix4();
M5=new THREE.Matrix4();
entries=[];
cartLabel='';
/* ═════════════ third-person chase camera ═════════════ */
camera=new THREE.PerspectiveCamera(45,1,0.25,2600);
portrait=false;
firstCam=true;
/* ═════════════ shadows ═════════════ */
flip=new THREE.Matrix4().set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1);
shadowSize=0;
kCam=new THREE.OrthographicCamera(-1.7,1.7,1.7,-1.7,1,30);
;kCam.layers.set(1);
casters=null;
casterMats=null;
/* ═════════════ quality: fixed levels, or Auto which watches the frame time ═════════════ */
PRESETS={
  low: {pr:1.0, px:0.5e6, shadow:1024, tree0:12, tree1:60,  grass0:5,  grass1:15, grassStep:.48, fl0:6,  fl1:18, st0:8,  st1:28, mist:0, reflEvery:3, terrainK:1.15, farChunk:256, refl:45},
  med: {pr:1.25,px:1.0e6, shadow:2048, tree0:28, tree1:135, grass0:10, grass1:33, grassStep:.34, fl0:12, fl1:40, st0:14, st1:55, mist:7, reflEvery:2, terrainK:1.6, farChunk:128, refl:60},
  high:{pr:1.0, px:1.25e6,shadow:2048, tree0:42, tree1:180, grass0:14, grass1:44, grassStep:.30, fl0:17, fl1:55, st0:20, st1:80, mist:6, reflEvery:4, terrainK:2.0, farChunk:128, refl:80}
};
weak=isTouch||(navigator.hardwareConcurrency||4)<=4;
ceiling=1;
climbed=false;
cardName='';
roomy=0;
raised=false;
noRaise=false;
mode='auto';
tier=isTouch?'low':weak?'med':'high';
Q=PRESETS[tier];
scale=1;
;$('quality').addEventListener('click',e=>{ const q=e.target.dataset.q; if(q) setMode(q); });
;addEventListener('resize',resize);
/* ═════════════ frame ═════════════ */
reflOn=1;
reflAge=99;
frameNo=0;
nightWant=0;
nightNow=0;
daySun=U.uSunCol.value.clone();
daySH=U.uSH.value.map(v=>v.clone());
moonSun=new THREE.Vector3(.34,.50,.90);
moonSH=new THREE.Vector3(.14,.19,.34);
;$('bNight').addEventListener('click',toggleNight);
;$('bCart').addEventListener('click',()=>useCart());
;$('bTiger').addEventListener('click',()=>tigerButton());
;addEventListener('keydown',e=>{ if(e.code==='KeyT'&&!e.repeat) tigerButton(); });
;addEventListener('keydown',e=>{ if(e.code==='KeyE'&&!e.repeat) useCart(); });
;$('bKneel').addEventListener('click',()=>{ hero.kneel=!hero.kneel; });
;addEventListener('keydown',e=>{ if(e.code==='KeyK'&&!e.repeat) hero.kneel=!hero.kneel; });
;addEventListener('keydown',e=>{ if(e.code==='KeyN'&&!e.repeat) toggleNight(); });
clothBall=new THREE.Sphere(new THREE.Vector3(),1.4);
frustum=new THREE.Frustum();
pm=new THREE.Matrix4();
waterBox=new THREE.Box3(new THREE.Vector3(BED.x0,-.1,BED.z0),new THREE.Vector3(BED.x1,.1,BED.z1));
cliffWant=()=>Math.hypot(hero.x-16,hero.z+117)<(tier==='low'?45:85);
/* ═════════════ the war chariot: two horses, a rider, and getting in and out ═════════════ */
ride={state:'off',active:false,t:0,T:1.9,way:[],wait:0,steps:0};
cart=null;
CART_AT={px:.66,pz:-2.62};
// the axle, in the model's own space
F_CART=F_KN.slice(0,F_KN.indexOf('void main(){'))+`
uniform float uSoft;
void main(){
  if(uClip>.5 && vP.y<-.05) discard;
  vec4 tx=texture(uMap,vUv);
  float hh=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  if(tx.a<mix(.5,hh*.8+.15,uSoft)) discard;
  vec3 V=normalize(cameraPosition-vP), N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 alb=tx.rgb*1.25; vec3 H=normalize(V+uSun); float sh=shadowAt(vP,N);
  float ndl=max(dot(N,uSun),0.), ndh=max(dot(N,H),0.), ndv=max(dot(N,V),.001);
  float ao=mix(.55,1.,smoothstep(-.6,.6,N.y));
  vec3 c=alb*(uSunCol*ndl*sh*.55+skyIrr(N)*ao) + uSunCol*pow(ndh,30.)*.05*ndl*sh
    + vec3(1.,.55,.22)*pow(1.-ndv,3.)*max(dot(-V,uSun),0.)*.25*sh + alb*lampLight(vP,N);
  gl_FragColor=vec4(haze(c,vP,cameraPosition),0.);
}`;
V_CART=`
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
varying vec3 vP,vN; varying vec2 vUv;
void main(){
  vec3 objectNormal=normal, transformed=position;
  #include <morphtarget_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec4 w=modelMatrix*vec4(transformed,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*objectNormal); vUv=uv;
  gl_Position=projectionMatrix*viewMatrix*w; }`;
D_CART=`uniform sampler2D uMap; uniform float uSoft; varying vec2 vUv;
void main(){ if(texture(uMap,vUv).a<mix(.5,.6,uSoft)) discard; gl_FragColor=vec4(1.); }`;
});
