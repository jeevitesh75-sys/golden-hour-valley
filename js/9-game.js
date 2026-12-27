'use strict';
/* placement self-check: open the console and run valley.check() */
function check(){
  let inWater=0,onWall=0;
  for(const t of allTrees){
    if(lakeSDF(t.x,t.z)<0||groundH(t.x,t.z)<0) inWater++;
    if(t.x>CL0&&t.x<CL1&&cliffTop(t.x)>2){ const dc=t.z-cliffZ(t.x); if(dc>-10&&dc<6) onWall++; }
  }
  return {trees:allTrees.length, stones:stones.length, chunks:live.size, queued:queue.length, inWater, onWall};
}
var gaps;
var every;
var prev,t0,acc,frames,good,slow,warm,tick_;
var gapMs;
var sfx;
var lost;
/* every setting aims at 60: resolution goes first, then draw detail; it climbs back when there is room */
function govern(ms){
  if(mode!=='auto'){                        // a level you pick stays put
    if(ms>22){ good=0; if(false){ scale=Math.max(.66,scale-(ms>40?.17:.07)); resize(); warm=8; } }
    else if(ms<18 && scale<1){ if(++good>=6){ good=0; scale=Math.min(1,scale+.05); resize(); warm=10; } }
    else good=0;
    if(scale<.99) $('fps').textContent+=' · res '+Math.round(scale*100)+'%';
    $('fps').textContent+=' · '+cardName; return;
  }
  const top=mode==='auto'?(isTouch?'low':weak?'med':'high'):mode;
  if(ms>18.4){ good=0;
    if(climbed){ ceiling=Math.max(.5,scale-.06); climbed=false; }       // that step up was too much: do not try it again
    const far=ms>40; if(raised){ noRaise=true; raised=false; }
    if(scale>(tier==='low'?.5:.72)){ scale=Math.max(tier==='low'?.5:.72, scale-(far?.28:.09)); resize(); warm=8; }
    else if(tier!=='low'){ scale=far?.72:.85; ceiling=1; setTier(tier==='high'&&!far?'med':'low'); warm=0; }
  } else { climbed=false;
    if(ms<17.3 && scale<ceiling){ if(++good>=6){ good=0; scale=Math.min(ceiling,scale+.06); resize(); warm=10; climbed=true; } }
    else good=0;
  }
  // a lower level picked during a rough patch is tried again after 20 smooth seconds, once
  if(mode==='auto' && tier!==top && !noRaise && ms<17.3 && scale>=ceiling-.001){ if(++roomy>=20){ roomy=0; raised=true; scale=.85; setTier(tier==='low'&&top==='high'?'med':top); warm=0; } }
  else roomy=0;
  if(tier!==top||scale<.99) $('fps').textContent+=' · '+(tier!==top?tier+' ':'')+Math.round(scale*100)+'%';
}
function loop(now){
  if(lost) return;
  requestAnimationFrame(loop);
  if(window.valley.hold){ prev=now; return; }
  if(++tick_<every) return;
  tick_=0;
  const raw=(now-prev)/1000, dt=Math.min(raw,.05); prev=now;
  // any resize happens before drawing: resizing after it leaves one blank frame on screen
  if(raw<.5 && ++warm>20){ acc+=raw; if(frames<gapMs.length) gapMs[frames]=raw*1000; frames++; }
  if(acc>1 && frames>5){
    const ms=acc/frames*1000, n=Math.min(frames,gapMs.length);
    gapMs.fill(1e9,n); gapMs.sort(); const typical=gapMs[n>>1];      // the middle frame: one hitch cannot drop the quality
    acc=0; frames=0;
    $('fps').textContent=Math.round(1000/ms)+' fps · '+ms.toFixed(1)+' ms';
    govern(typical);
  }
  frame((now-t0)/1000,dt);
  sfx.update(hero);
  if(msg.style.display!=='none') msg.style.display='none';
}

GHV.push(async()=>{
;say('Raising the mountains…');
;await tick();
;collect();
;await buildShadowScene();
;say('Lighting the golden hour…');
;await tick();
;setMode(!isTouch&&PRESETS[saved]?saved:'auto');
// phones always open on Auto
;if(!grassNear) makeCover();
;bakeShadow(Q.shadow);
;say('Harnessing the horses…');
;await tick();
;try{ cart=await loadCart(); }catch(e){ console.error('chariot',e); $('bCart').hidden=true; }
;if(cart){ hero.y=groundH(hero.x,hero.z); if(!parkCart(6,1,-1.9)&&!parkCart(-7,4,1.9)) parkCart(0,10,3.14); }
;await loadCast();
;say('Waking the knight…');
;await tick();
;hero.y=groundH(hero.x,hero.z);
;animateHero(.016,0);
;placeCamera(.016);
;U.uFocus.value.set(hero.x,hero.y,hero.z);
;for(let i=0;i<60;i++){ updateTerrain(hero.x,hero.z,30); await tick(); if(!queue.length && i>5) break; }
;for(let i=0;i<200;i++){ const before=scene.children.reduce((n,g)=>n+g.children.length,0); updateLayers(hero.x,hero.z,6); await tick();
  if(before===scene.children.reduce((n,g)=>n+g.children.length,0)) break; }
;say('Almost there…');
;await tick();
;{ // nothing but the knight and the chariot ever moves: stop rebuilding every other matrix
  scene.updateMatrixWorld(true);
  const moving=new Set(); for(const r of [K.root,K.sword,K.grip,cart&&cart.group,...cast.list.map(c=>c.group)]) if(r) r.traverse(o=>moving.add(o));
  scene.traverse(o=>{ if(!moving.has(o) && o!==scene) o.matrixAutoUpdate=false; });
  if(cart){ cart.pose(.016,0); cart.cullFit(); }
}
;{ // draw everything once behind the loading screen, so no shader compiles or buffer uploads happen mid-walk
  frame(0,.016);                                            // fills the knight's shadow map first
  const was=[]; scene.traverse(o=>{ was.push(o,o.visible,o.frustumCulled); o.visible=true; o.frustumCulled=false; });
  const warmRT=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType});
  renderer.setRenderTarget(warmRT); renderer.clear(); renderer.render(scene,camera);
  for(let i=0;i<was.length;i+=3){ was[i].visible=was[i+1]; was[i].frustumCulled=was[i+2]; }
  warmRT.dispose(); await tick();
}
;window.valley={cast:()=>cast, govern, state:()=>({tier,scale,px:[sceneRT.width,sceneRT.height]}), ride, useCart, getCart:()=>cart, sfx:()=>sfx, check, camera, renderer, frame, resize, setMode, hero, cam:cam3, keys, groundH, walkH, hold:false,
  info:()=>({tier,mode,scale,x:hero.x,y:hero.y,z:hero.z,swimming:hero.swimming,air:hero.air,ground:groundH(hero.x,hero.z),...check()})};
/* measure the screen's refresh rate, then draw every Nth refresh: 120 Hz screens run an even 60 */
gaps=[];
;for(let i=0,last=0;i<24;i++){ const now=await new Promise(requestAnimationFrame); if(last) gaps.push(now-last); last=now; }
;gaps.sort((a,b)=>a-b);
;{ const gl=renderer.getContext(), x=gl.getExtension('WEBGL_debug_renderer_info'), card=x?String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)):'';
  console.log('graphics:',card);
  cardName=(card.split(',')[1]||card).replace(/\(R\)|\(TM\)|\(0x.*|Direct3D.*|OpenGL.*/g,'').trim().slice(0,30);
  if(/swiftshader|llvmpipe|basic render|software/i.test(card)) setTimeout(()=>{ toast('Your browser is not using the graphics card. Turn on hardware acceleration in its settings, then restart it.'); toastT=12; },1500); }
every=Math.max(1,Math.floor(1000/Math.max(gaps[gaps.length>>2],4)/60+.1));
prev=performance.now();
t0=prev;
acc=0;
frames=0;
good=0;
slow=0;
warm=0;
tick_=0;
gapMs=new Float32Array(120);
;document.addEventListener('visibilitychange',()=>{ if(!document.hidden){ prev=performance.now(); acc=0; frames=0; warm=0; } });
/* ── recorded sounds, fired by the knight's own feet and hands ── */
sfx=(()=>{
  const STEPS=[[0.053, 0.367], [0.458, 0.342], [0.858, 0.292], [1.223, 0.327], [1.628, 0.332], [2.003, 0.297], [2.378, 0.322], [2.753, 0.297], [3.123, 0.327], [3.498, 0.302], [3.858, 0.262], [4.228, 0.272], [4.588, 0.292], [4.983, 0.267]], WADES=[[0.413, 0.787], [1.308, 0.792], [2.508, 0.792], [3.788, 0.712], [5.073, 0.827], [6.213, 0.737], [7.12, 0.98], [8.473, 0.527]], STROKES=[[0.1, 0.6], [2.28, 0.62], [3.08, 0.6], [4.34, 0.66]];
  let ac=null, out=null, buf={}, on=true, feet=0, hands=0, wasAir=false, wasSwim=false, idle=0, mixAt=0, bed=null, amb=null, air=null, hoof=null, climbs=0, last={};
  const pick=(list,key)=>{ let i; do i=Math.random()*list.length|0; while(i===last[key]); last[key]=i; return list[i]; };
  /* a loop with no seam: the tail is faded into the head */
  function seamless(b,fade){
    const n=Math.floor(fade*b.sampleRate), len=b.length-n, o=ac.createBuffer(b.numberOfChannels,len,b.sampleRate);
    for(let c=0;c<b.numberOfChannels;c++){ const a=b.getChannelData(c), d=o.getChannelData(c); d.set(a.subarray(0,len));
      for(let i=0;i<n;i++){ const k=i/n*Math.PI/2; d[i]=a[i]*Math.sin(k)+a[len+i]*Math.cos(k); } }
    return o;
  }
  function loopOf(b,vol,dest){ const src=ac.createBufferSource(), g=ac.createGain(); src.buffer=b; src.loop=true; g.gain.value=vol; src.connect(g); g.connect(dest); src.start(); g.src=src; return g; }
  async function load(name){
    const a=await unb64(document.getElementById('snd-'+name).textContent.trim());
    buf[name]=await new Promise((ok,no)=>ac.decodeAudioData(a.buffer,ok,no));
    if(name==='nature'){ air=ac.createBiquadFilter(); air.type='lowpass'; air.frequency.value=16000; air.connect(out); amb=loopOf(seamless(buf.nature,2),.7,air); }
    if(name==='swim') bed=loopOf(seamless(buf.swim,.5),0,out);
    if(name==='cart') hoof=loopOf(seamless(buf.cart,1.5),0,out);
  }
  function start(){
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
    if(!ac){ ac=new AC(); out=ac.createGain(); out.gain.value=on?.9:0; out.connect(ac.destination);
      (async()=>{ for(const n of ['step','wade','swim','cart','nature']){ try{ await load(n); }catch(e){ console.warn('sound '+n,e); } await tick(); } })(); }
    if(ac.state!=='running'&&!document.hidden) ac.resume();
  }
  function play(name,[at,len],vol,rate=1){
    if(!buf[name]) return;
    const src=ac.createBufferSource(), g=ac.createGain(), now=ac.currentTime, d=len/rate;
    src.buffer=buf[name]; src.playbackRate.value=rate*(.95+Math.random()*.1);
    g.gain.setValueAtTime(0,now); g.gain.linearRampToValueAtTime(vol,now+.006); g.gain.setValueAtTime(vol,now+d*.7); g.gain.linearRampToValueAtTime(0,now+d);
    src.connect(g); g.connect(out); src.start(now,at,len);
  }
  document.addEventListener('visibilitychange',()=>{ if(ac) document.hidden?ac.suspend():ac.resume(); });
  return {
    start,
    toggle(){ on=!on; if(out) out.gain.value=on?.9:0; return on; },
    update(h){
      if(ac && on && ac.state==='running'){
        const wading=!h.swimming&&h.y<-.12, run=h.speed>3.2, stepped=h.footHits!==feet, t=ac.currentTime;
        if(ride.steps!==climbs) play('step',pick(STEPS,'f'),.6,.92);
        const mix=t-mixAt>.08; if(mix) mixAt=t;
        if(mix&&hoof){ const v=cart?Math.abs(cart.v):0; hoof.gain.setTargetAtTime(v>.15?Math.min(1.1,.3+v*.09):0,t,.18); hoof.src.playbackRate.setTargetAtTime(.72+v*.045,t,.3); }
        if(ride.active){}
        else if(h.swimming){
          if(!wasSwim){ play('wade',WADES[4],1.3,.85); play('swim',STROKES[1],.9,.9); idle=0; }
          else if(h.handHits!==hands) play('swim',pick(STROKES,'s'),.55+Math.min(h.speed,2.6)*.2,1.05);
        } else if(wasAir&&!h.air){ if(wading) play('wade',pick(WADES,'w'),1.2,.95); else { play('step',pick(STEPS,'f'),1,.82); play('step',pick(STEPS,'f'),.5,1.1); } }
        else if(!wasAir&&h.air){ if(wading) play('wade',pick(WADES,'w'),.7,1.2); else play('step',pick(STEPS,'f'),.45,1.15); }
        else if(!h.air && stepped){
          if(wading){ const deep=Math.min(1,-h.y); play('wade',pick(WADES,'w'),.55+deep*.5,run?1.3:1.1-deep*.2); if(deep<.45) play('step',pick(STEPS,'f'),.3*(1-deep*2),1); }
          else play('step',pick(STEPS,'f'),run?.9:.6,run?1.08:1);
        }
        if(mix&&bed) bed.gain.setTargetAtTime(h.swimming?.16+Math.min(h.speed,2.6)*.14:0,t,.25);
        if(mix&&amb){ amb.gain.setTargetAtTime((.7-.25*nightNow)*(h.swimming?.75:1),t,.4); air.frequency.setTargetAtTime(16000-12500*nightNow,t,.4); }
      }
      feet=h.footHits; hands=h.handHits; climbs=ride.steps; wasAir=h.air; wasSwim=h.swimming;
    }
  };
})();
;for(const n of ['pointerdown','pointerup','keydown']) addEventListener(n,()=>sfx.start(),true);
;$('bSound').addEventListener('click',()=>{ $('bSound').textContent=sfx.toggle()?'🔊 Sound on':'🔇 Sound off'; });
lost=false;
;renderer.domElement.addEventListener('webglcontextlost',e=>{ e.preventDefault(); lost=true; msg.textContent='Restoring the graphics…'; msg.style.display='flex'; });
;renderer.domElement.addEventListener('webglcontextrestored',()=>{ if(!lost) return; lost=false; bakeShadow(Q.shadow); resize(); prev=performance.now(); warm=0; acc=0; frames=0; requestAnimationFrame(loop); });
;requestAnimationFrame(loop);
;setTimeout(()=>{ document.getElementById('help').style.opacity=0; },11000);
});
