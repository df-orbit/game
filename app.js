(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const app = $("app"), frame = $("gameFrame"), layer = $("menuLayer");
  const canvas = $("gameCanvas"), panels = [...document.querySelectorAll("[data-panel]")];
  const state = {phase:"ready",score:0,cargo:0,capacity:5,health:100,maxHealth:100,elapsed:0,wave:1,target:12,waveStart:0,enemyCount:2,enemyLimit:12,enemyMaxSpeed:160,effects:{magnet:0,invincible:0,boost:0},best:0,dashReady:true};
  const keys = new Set();
  const validKeys = new Set(["w","a","s","d","arrowup","arrowleft","arrowdown","arrowright"]);
  const joystick = {id:null,x:0,y:0};
  let game=null, touchEnabled=false, forceHelp=false, lastPhase="";
  let audioContext=null, toastTimer=null, lastCollectSound=0;
  let muted=false;
  try{ muted=localStorage.getItem("star-harbor-muted")==="true"; }catch(_){}
  const statuses={ready:"等待出航",playing:"航行中",paused:"航行待命",won:"运输完成",lost:"航行终止",error:"系统异常"};
  const number=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const round=n=>Math.round(number(n));
  const pad2=n=>String(round(n)).padStart(2,"0");
  const clock=s=>{s=Math.max(0,Math.floor(number(s)));const mins=Math.floor(s/60);return pad2(mins)+":"+pad2(s%60);};
  function put(id,value){const el=$(id);if(el&&el.textContent!==String(value)) el.textContent=String(value);}
  function width(id,value){const el=$(id);if(el)el.style.width=clamp(value,0,100)+"%";}
  function updatePips(containerId,count,active,mode){
    const container=$(containerId);
    if(!container) return;
    count=clamp(Math.round(count),1,20);
    if(container.children.length!==count){
      container.replaceChildren(...Array.from({length:count},()=>document.createElement("span")));
    }
    [...container.children].forEach((pip,i)=>{
      if(mode==="wave"){
        pip.classList.toggle("completed",i+1<active||state.phase==="won");
        pip.classList.toggle("current",i+1===active&&state.phase!=="won");
      }else pip.classList.toggle("filled",i<active);
    });
  }
  function showPanel(panel){
    panels.forEach(p=>p.hidden=p.dataset.panel!==panel);
    layer.setAttribute("aria-hidden",String(!panel));
    frame.classList.toggle("menu-open",Boolean(panel));
    app.classList.toggle("on-home",panel==="ready");
  }
  function updateBuffs(){
    let active=false;for(const [type,duration] of Object.entries({magnet:12,invincible:8,boost:10})){const value=Math.max(0,number(state.effects?.[type]));const chip=$("buff"+type[0].toUpperCase()+type.slice(1));chip.hidden=value<=0;active=active||value>0;if(value>0){put(type+"Timer",Math.ceil(value)+"s");width(type+"Bar",value/duration*100);chip.dataset.ending=String(value<2)}}
    $("effectsBar").hidden=!active||state.phase!=="playing";frame.classList.toggle("has-buffs",active&&state.phase==="playing");
  }
  function updateHUD(){
    const target=Math.max(1,number(state.target,12)), score=round(state.score),waveStart=number(state.waveStart,0);
    const cap=Math.max(1,round(state.capacity)), cargo=clamp(round(state.cargo),0,cap);
    const maxHealth=Math.max(1,number(state.maxHealth,100)), hp=clamp(number(state.health),0,maxHealth);
    const wave=Math.max(1,round(state.wave)), enemies=round(state.enemyCount), enemyLimit=Math.max(1,round(state.enemyLimit));
    put("scoreValue",score);put("targetValue",round(target));put("progressText","下波目标");
    width("progressBar",(score-waveStart)/Math.max(1,target-waveStart)*100);
    put("cargoValue",cargo);put("capacityValue",cap);updatePips("cargoPips",cap,cargo,"cargo");
    put("healthValue",round(hp));put("maxHealthValue",round(maxHealth));width("healthBar",hp/maxHealth*100);
    document.querySelector(".health-cell").dataset.critical=String(hp/maxHealth<=.3);
    put("waveValue",pad2(wave));put("waveMax","∞");put("waveGoal","敌机 "+enemies+"/"+enemyLimit);
    put("canvasWave","波次 "+pad2(wave));updatePips("wavePips",enemyLimit,enemies,"enemy");
    put("timeValue",clock(state.elapsed));
    put("bestValue",round(state.best));put("homeBest",round(state.best));updateBuffs();
    const cooldown=Math.max(0,number(state.dashCooldown)), ready=state.dashReady===undefined?cooldown<=0:!!state.dashReady;
    const dashLabel=ready?"就绪":(cooldown>0?cooldown.toFixed(1)+"s":"充能中");
    put("dashStatus",dashLabel);put("touchDashState",dashLabel);
    $("dashStatus").classList.toggle("cooling",!ready);$("touchDash").classList.toggle("cooling",!ready);
    $("touchDash").setAttribute("aria-label",ready?"冲刺就绪":"冲刺冷却中 "+dashLabel);
    put("statusText",statuses[state.phase]||"等待出航");$("statusChip").dataset.phase=state.phase;
    $("pauseButton").disabled=state.phase!=="playing";
    frame.classList.toggle("is-playing",state.phase==="playing");
  }
  function updatePanel(){
    const phase=state.phase;
    if(phase==="playing"){showPanel(null);return;}
    if(phase==="paused"){
      put("pauseScore",round(state.score));put("pauseTime",clock(state.elapsed));showPanel("paused");return;
    }
    if((phase==="won"||phase==="lost")&&!forceHelp){
      const won=phase==="won";
      $("resultPanel").dataset.result=phase;
      $("resultKicker").innerHTML="<span></span> "+(won?"星港运输局 · 委托完成":"星港运输局 · 航行结束");
      put("resultTitle",won?"运输完成":"本次航行结束");
      put("resultDescription","飞船护盾耗尽。本次坚持了 "+clock(state.elapsed)+"，到达第 "+round(state.wave)+" 波。再出发，刷新你的最高纪录。");
      put("resultScore",round(state.score));put("resultBest",round(Math.max(number(state.best),number(state.score))));
      showPanel("result");return;
    }
    showPanel(phase==="error"?"error":"ready");
  }
  function onState(next){
    if(next&&typeof next==="object") Object.assign(state,next);
    updateHUD();
    if(lastPhase!==state.phase){
      if(state.phase!=="playing") resetInput();
      else forceHelp=false;
      lastPhase=state.phase;
    }
    updatePanel();
  }
  function flushInput(){
    if(!game||state.phase!=="playing") return;
    const dx=(keys.has("d")||keys.has("arrowright")?1:0)-(keys.has("a")||keys.has("arrowleft")?1:0);
    const dy=(keys.has("s")||keys.has("arrowdown")?1:0)-(keys.has("w")||keys.has("arrowup")?1:0);
    let x=dx+joystick.x,y=dy+joystick.y;
    const len=Math.hypot(x,y); if(len>1){x/=len;y/=len;}
    game.setInput({x,y,dash:false});
  }
  function resetInput(){
    keys.clear();joystick.id=null;joystick.x=joystick.y=0;$("joystickThumb").style.transform="translate(0,0)";
    if(game&&typeof game.setInput==="function")game.setInput({x:0,y:0,dash:false});
  }
  function dash(){
    if(!game||state.phase!=="playing")return;
    unlockAudio();flushInput();
    if(typeof game.triggerDash==="function")game.triggerDash();
    else{game.setInput({x:joystick.x,y:joystick.y,dash:true});requestAnimationFrame(flushInput);}
  }
  function run(){
    if(!game)return; unlockAudio();forceHelp=false;resetInput();
    if(state.phase==="ready")game.start();else game.restart();
    $("startButton").blur();
  }
  function pause(){if(game&&state.phase==="playing"){resetInput();game.pause();}}
  function resume(){if(game&&state.phase==="paused"){unlockAudio();game.resume();$("resumeButton").blur();}}
  function restart(){if(game){unlockAudio();forceHelp=false;resetInput();game.restart();}}
  function unlockAudio(){
    if(muted)return;
    try{
      const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return;
      if(!audioContext)audioContext=new Ctx();
      if(audioContext.state==="suspended") audioContext.resume().catch(()=>{});
    }catch(_){}
  }
  function effect(type){
    if(muted||!audioContext||audioContext.state!=="running")return;
    const config={
      collect:[760,1130,.055,"sine",.026],deliver:[290,680,.24,"triangle",.06],
      dash:[150,390,.13,"sawtooth",.023],hit:[125,42,.18,"triangle",.08],
      powerup:[380,980,.28,"sine",.064],upgrade:[190,800,.25,"sine",.05],win:[280,780,.48,"sine",.07],lose:[180,55,.32,"triangle",.05]
    }[type];
    if(!config)return;
    if(type==="collect"){if(Date.now()-lastCollectSound<60)return;lastCollectSound=Date.now();}
    try{
      const [from,to,duration,wave,volume]=config, t=audioContext.currentTime;
      const osc=audioContext.createOscillator(), gain=audioContext.createGain();
      osc.type=wave;osc.frequency.setValueAtTime(from,t);osc.frequency.exponentialRampToValueAtTime(to,t+duration);
      gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(volume,t+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
      osc.connect(gain).connect(audioContext.destination);osc.start(t);osc.stop(t+duration+.02);
      osc.onended=()=>{osc.disconnect();gain.disconnect();};
    }catch(_){}
  }
  function toast(message,tone=""){
    if(!message)return; const node=$("gameToast");clearTimeout(toastTimer);
    node.textContent=message;node.dataset.tone=tone;node.classList.add("visible");
    toastTimer=setTimeout(()=>node.classList.remove("visible"),1900);
  }
  function onEvent(event){
    if(!event)return;const type=event.type;effect(type);
    if(type==="deliver"){const value=event.value??event.amount??event.delivered;toast(event.message||(value?"成功交付 +"+value+" 能量":"能量已成功交付"),"reward");}
    else if(type==="powerup")toast(event.message||"道具已生效","power");
    else if(type==="cargoFull")toast(event.message||"货舱已满！返回中央星港。","reward");
    else if(type==="upgrade")toast(event.message||"新波次开启！货舱已升级","reward");
    else if(type==="hit")toast(event.message||"船体受损！注意避开危险","warn");
    else if(type==="win")toast("星港能量补给完成","reward");
    else if(type==="lose")toast("航行终止","warn");
  }
  function updateSound(){
    $("soundButton").setAttribute("aria-pressed",String(muted));
    $("soundButton").setAttribute("aria-label",muted?"开启音效":"关闭音效");
    put("soundIcon",muted?"♫̸":"♪");
  }
  function setTouch(value){
    touchEnabled=!!value;app.classList.toggle("touch-enabled",touchEnabled);
    $("touchToggle").setAttribute("aria-pressed",String(touchEnabled));$("touchToggle").setAttribute("aria-label",touchEnabled?"隐藏触控操作":"显示触控操作");
    if(!touchEnabled){joystick.id=null;joystick.x=joystick.y=0;$("joystickThumb").style.transform="translate(0,0)";flushInput();}
  }
  function moveJoystick(e){
    if(joystick.id!==e.pointerId)return;
    const ring=$("joystickZone").querySelector(".joystick-ring"), r=ring.getBoundingClientRect();
    const radius=r.width*.32, x=e.clientX-r.left-r.width/2, y=e.clientY-r.top-r.height/2;
    const dist=Math.hypot(x,y), factor=dist>radius?radius/dist:1;
    joystick.x=x*factor/radius;joystick.y=y*factor/radius;
    if(Math.abs(joystick.x)<.035)joystick.x=0;if(Math.abs(joystick.y)<.035)joystick.y=0;
    $("joystickThumb").style.transform="translate("+(x*factor)+"px,"+(y*factor)+"px)";flushInput();
  }
  const stopJoystick=e=>{if(!e||joystick.id===e.pointerId){joystick.id=null;joystick.x=joystick.y=0;$("joystickThumb").style.transform="translate(0,0)";flushInput();}};
  $("joystickZone").addEventListener("pointerdown",e=>{
    if(joystick.id!==null||state.phase!=="playing")return;e.preventDefault();unlockAudio();
    joystick.id=e.pointerId;try{$("joystickZone").setPointerCapture(e.pointerId);}catch(_){}moveJoystick(e);
  });
  $("joystickZone").addEventListener("pointermove",moveJoystick);
  ["pointerup","pointercancel","lostpointercapture"].forEach(name=>$("joystickZone").addEventListener(name,stopJoystick));
  $("touchDash").addEventListener("pointerdown",e=>{e.preventDefault();dash();});
  $("touchDash").addEventListener("click",e=>{if(e.detail===0)dash();});
  window.addEventListener("keydown",e=>{
    const key=e.key.toLowerCase();
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(state.phase==="playing"&&validKeys.has(key)){e.preventDefault();keys.add(key);flushInput();return;}
    if(state.phase==="playing"&&(e.code==="Space"||key===" ")){e.preventDefault();if(!e.repeat)dash();return;}
    if(key==="escape"){
      if(state.phase==="playing"){e.preventDefault();pause();}
      else if(state.phase==="paused"){e.preventDefault();resume();}
      return;
    }
    if(key==="enter"&&!e.repeat&&!(e.target instanceof HTMLButtonElement)){
      if(state.phase==="ready"||forceHelp){e.preventDefault();run();}
      else if(state.phase==="paused"){e.preventDefault();resume();}
      else if(state.phase==="won"||state.phase==="lost"){e.preventDefault();restart();}
    }
  });
  window.addEventListener("keyup",e=>{if(validKeys.has(e.key.toLowerCase())){keys.delete(e.key.toLowerCase());flushInput();}});
  window.addEventListener("blur",resetInput);
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&state.phase==="playing")pause();});
  $("startButton").addEventListener("click",run);
  $("pauseButton").addEventListener("click",pause);
  $("resumeButton").addEventListener("click",resume);
  $("pauseRestartButton").addEventListener("click",restart);
  $("restartButton").addEventListener("click",restart);
  $("resultHelpButton").addEventListener("click",()=>{forceHelp=true;showPanel("ready");});
  $("reloadButton").addEventListener("click",()=>location.reload());
  $("soundButton").addEventListener("click",()=>{muted=!muted;try{localStorage.setItem("star-harbor-muted",String(muted));}catch(_){}updateSound();if(!muted)unlockAudio();});
  $("touchToggle").addEventListener("click",()=>setTouch(!touchEnabled));
  const fullscreenButton=$("fullscreenButton");
  if(!(document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen))fullscreenButton.hidden=true;
  fullscreenButton.addEventListener("click",()=>{
    try{
      if(document.fullscreenElement||document.webkitFullscreenElement){const exit=document.exitFullscreen||document.webkitExitFullscreen;if(exit)Promise.resolve(exit.call(document)).catch(()=>{});}
      else{const enter=document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen;if(enter)Promise.resolve(enter.call(document.documentElement)).catch(()=>toast("当前浏览器暂不支持全屏"));}
    }catch(_){toast("当前浏览器暂不支持全屏");}
  });
  ["fullscreenchange","webkitfullscreenchange"].forEach(name=>document.addEventListener(name,()=>{fullscreenButton.setAttribute("aria-label",(document.fullscreenElement||document.webkitFullscreenElement)?"退出全屏":"进入全屏");}));
  setTouch(matchMedia("(pointer:coarse)").matches||navigator.maxTouchPoints>0);
  updateSound();updateHUD();updatePanel();
  try{
    if(typeof window.StarHarborGame!=="function")throw new Error("Game engine missing");
    game=new window.StarHarborGame(canvas,{onState,onEvent});
  }catch(error){console.error(error);onState({phase:"error"});}
  window.addEventListener("pagehide",()=>{if(game&&typeof game.destroy==="function")game.destroy();});
})();
