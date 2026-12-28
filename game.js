(function(){
'use strict';
const TAU=Math.PI*2, clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), rand=(a,b)=>a+Math.random()*(b-a), dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y), lerp=(a,b,t)=>a+(b-a)*t, delta=(a,b)=>((b-a+Math.PI*3)%TAU)-Math.PI;
const C={teal:'#63f8ec',mint:'#c4fff4',amber:'#ffd17b',coral:'#ff667e',purple:'#b6a7ff'};
const ENEMY_LIMIT=12,ENEMY_MAX_SPEED=160,HAZARD_LIMIT=5,CRYSTAL_LIMIT=34,CARGO_LIMIT=12;
const waveConfig=wave=>{
 const n=Math.max(1,Math.floor(wave)),tier=Math.min(n,11);
 return {target:3*tier*tier+9*tier+72*Math.max(0,n-11),capacity:Math.min(CARGO_LIMIT,3+2*n),enemies:Math.min(ENEMY_LIMIT,2*n),crystals:Math.min(CRYSTAL_LIMIT,14+4*n),hazards:n===1?0:Math.min(HAZARD_LIMIT,n),speed:Math.min(278,208+14*n)}
};
const POWERUPS={
 magnet:{name:'磁力场',color:'#6ce7ff',duration:12,weight:35},
 invincible:{name:'绝对护盾',color:'#ffd37d',duration:8,weight:23},
 boost:{name:'超载引擎',color:'#ca9cff',duration:10,weight:25},
 repair:{name:'紧急修复',color:'#87f7ac',duration:0,weight:17}
};
const POWERUP_LIMIT=2,POWERUP_LIFE=24,MAGNET_RADIUS=165;
const capEnemyVelocity=e=>{const speed=Math.hypot(e.vx,e.vy);if(speed>ENEMY_MAX_SPEED){e.vx*=ENEMY_MAX_SPEED/speed;e.vy*=ENEMY_MAX_SPEED/speed}};
function rr(c,x,y,w,h,r){r=Math.min(r,w/2,h/2);c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}
class StarHarborGame {
constructor(canvas,callbacks={}){
 if(!canvas||!canvas.getContext)throw Error('需要 Canvas');
 this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.callbacks=callbacks;this.phase='ready';
 this.best=0;try{this.best=Math.max(0,Number(localStorage.getItem('star-harbor-best-endless-v1'))||0)}catch(_){}
 this.worldW=860;this.worldH=520;this.scale=1;this.dpr=1;this.cssW=0;this.cssH=0;this._renderClock=0;this._elapsed=0;this._last=performance.now();this._destroyed=false;
 this._resize();this._resetWorld();this._notify();
 if(typeof ResizeObserver!=='undefined'){this.resizeObserver=new ResizeObserver(()=>this._resize());this.resizeObserver.observe(canvas)}
 this._windowResize=()=>this._resize();window.addEventListener('resize',this._windowResize);
 this._frame=now=>this._tick(now);this._frameId=requestAnimationFrame(this._frame)
}
_resetWorld(){
 this.wave=1;this.score=0;this.health=100;this.maxHealth=100;this.combo=0;this.deliveries=0;this.collected=0;this.cargo=[];this.capacity=waveConfig(1).capacity;
 this.port={x:this.worldW/2,y:this.worldH/2,radius:50};
 this.player={x:this.port.x,y:this.port.y,vx:0,vy:0,angle:-Math.PI/2,invulnerable:0,dashTime:0,dashCooldown:0,dashX:0,dashY:-1,trailTimer:0,hazardWait:0};
 this.particles=[];this.rings=[];this.texts=[];this.crystals=[];this.enemies=[];this.hazards=[];this.powerups=[];this.effects={magnet:0,invincible:0,boost:0};this.powerupSpawnTimer=7.5;this.spawnTimer=.2;this.shake=0;this.flash=0;this.upgradeFlash=0;this._elapsed=0;this._stateTimer=0;this._fullNotified=false;this.dashRequest=false;this.input={x:0,y:0,dash:false};this._populate()
}
_resize(){
 const r=this.canvas.getBoundingClientRect(),w=Math.max(1,Math.round(r.width||this.canvas.clientWidth||860)),h=Math.max(1,Math.round(r.height||this.canvas.clientHeight||520)),dpr=clamp(window.devicePixelRatio||1,1,2);
 if(w===this.cssW&&h===this.cssH&&dpr===this.dpr)return;
 const oldW=this.worldW,oldH=this.worldH;
 this.cssW=w;this.cssH=h;this.dpr=dpr;this.scale=Math.min(w/560,h/500);this.worldW=w/this.scale;this.worldH=h/this.scale;
 this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);
 const rx=this.worldW/oldW,ry=this.worldH/oldH;
 if(this.player){const move=o=>{o.x*=rx;o.y*=ry};move(this.player);for(const o of [...this.crystals,...this.enemies,...this.hazards,...this.powerups,...this.particles,...this.rings,...this.texts])move(o);this.port.x=this.worldW/2;this.port.y=this.worldH/2}
 this._buildBackdrop()
}
_buildBackdrop(){
 const w=Math.ceil(this.worldW),h=Math.ceil(this.worldH),b=document.createElement('canvas');b.width=w;b.height=h;const c=b.getContext('2d');c.fillStyle='#06111d';c.fillRect(0,0,w,h);
 const fog=(x,y,r,col)=>{const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)};
 fog(w*.13,h*.14,Math.min(w,h)*.67,'rgba(16,84,99,.30)');fog(w*.9,h*.83,Math.min(w,h)*.6,'rgba(75,41,104,.19)');fog(w*.48,h*.42,Math.min(w,h)*.38,'rgba(9,62,81,.22)');
 c.lineWidth=.55;c.strokeStyle='rgba(88,141,165,.11)';const cell=45;
 for(let x=w/2%cell;x<w;x+=cell){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke()}
 for(let y=h/2%cell;y<h;y+=cell){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke()}
 c.strokeStyle='rgba(103,196,205,.10)';for(let r=120;r<Math.hypot(w,h)/2;r+=95){c.beginPath();c.arc(w/2,h/2,r,0,TAU);c.stroke()}
 let seed=481516;const rng=()=>{seed=seed*16807%2147483647;return(seed-1)/2147483646};
 for(let i=0;i<w*h/2200;i++){const x=rng()*w,y=rng()*h,r=rng()<.06?1.5:.5+rng()*.75;c.fillStyle='rgba('+(rng()<.7?'179,220,229':'207,184,255')+','+(.10+rng()*.53)+')';c.beginPath();c.arc(x,y,r,0,TAU);c.fill();if(r>1.4){c.strokeStyle='rgba(170,220,216,.13)';c.beginPath();c.moveTo(x-4,y);c.lineTo(x+4,y);c.moveTo(x,y-4);c.lineTo(x,y+4);c.stroke()}}
 const v=c.createRadialGradient(w/2,h/2,Math.min(w,h)*.11,w/2,h/2,Math.hypot(w,h)*.56);v.addColorStop(0,'rgba(1,4,10,0)');v.addColorStop(1,'rgba(1,4,10,.56)');c.fillStyle=v;c.fillRect(0,0,w,h);
 c.strokeStyle='rgba(65,169,178,.17)';c.lineWidth=1;c.setLineDash([6,8]);c.strokeRect(12,12,w-24,h-24);c.setLineDash([]);c.strokeStyle='rgba(99,248,236,.34)';c.lineWidth=1.6;
 for(const [x,y,sx,sy]of[[12,12,1,1],[w-12,12,-1,1],[12,h-12,1,-1],[w-12,h-12,-1,-1]]){c.beginPath();c.moveTo(x+sx*20,y);c.lineTo(x,y);c.lineTo(x,y+sy*20);c.stroke()}
 this.backdrop=b
}
_randomPoint(minFromPort=100,margin=35){let x,y;for(let i=0;i<50;i++){x=rand(margin,Math.max(margin+1,this.worldW-margin));y=rand(margin,Math.max(margin+1,this.worldH-margin));if(Math.hypot(x-this.port.x,y-this.port.y)>=minFromPort)break}return{x,y}}
_spawnCrystal(at=null,value=null){const p=at||this._randomPoint(105,33),rare=value===null?Math.random()<Math.min(.35,.14+this.wave*.035):value>1;this.crystals.push({x:p.x,y:p.y,value:value||(rare?2:1),rare,phase:rand(0,TAU),angle:rand(0,TAU),radius:rare?12:9})}
_spawnEnemy(){if(this.enemies.length>=ENEMY_LIMIT)return;const p=this._randomPoint(155,47),theta=Math.atan2(p.y-this.port.y,p.x-this.port.x),radius=dist(p,this.port),hunter=this.wave>1&&this.enemies.length%3===1;this.enemies.push({x:p.x,y:p.y,vx:0,vy:0,angle:theta+Math.PI/2,theta,ring:clamp(radius,135,Math.min(this.worldW,this.worldH)*.43),drift:rand(.45,.78)*(Math.random()<.5?-1:1),type:hunter?'hunter':'scout',radius:hunter?16:14,stun:0,alert:0})}
_spawnHazard(){const p=this._randomPoint(125,65);this.hazards.push({x:p.x,y:p.y,r:rand(39,58),cycle:rand(0,5.6),life:rand(13,19),active:false})}
_spawnPowerup(type=null,at=null){
 if(this.powerups.length>=POWERUP_LIMIT)return false;
 if(!type){const weights=Object.entries(POWERUPS).map(([key,def])=>[key,def.weight+(key==='repair'&&this.health<45?24:0)]);let roll=Math.random()*weights.reduce((sum,p)=>sum+p[1],0);type=weights.find(([,w])=>(roll-=w)<0)?.[0]||'magnet'}
 if(!POWERUPS[type])return false;let p=at;
 if(!p)for(let i=0;i<20;i++){p=this._randomPoint(120,48);if(!this.hazards.some(h=>dist(p,h)<h.r+18)&&!this.powerups.some(o=>dist(p,o)<80)&&!this.enemies.some(e=>dist(p,e)<45))break}
 this.powerups.push({x:p.x,y:p.y,type,life:POWERUP_LIFE,phase:rand(0,TAU)});return true
}
_activatePowerup(type){
 const def=POWERUPS[type];if(!def)return;
 let message=def.name+' · '+def.duration+' 秒';
 if(type==='repair'){const old=this.health;this.health=Math.min(this.maxHealth,this.health+25);message='紧急修复 +'+Math.round(this.health-old)+' 护盾'}
 else this.effects[type]=def.duration;
 const p=this.player;this._burst(p.x,p.y,def.color,26,155,.7);this._ring(p.x,p.y,def.color,20,95,.65);this._float(p.x,p.y-33,def.name,def.color,1.7);
 this._event('powerup',{power:type,remaining:def.duration,message});this._notify()
}
_tickPowerTimers(dt){for(const type of Object.keys(this.effects)){this.effects[type]=Math.max(0,this.effects[type]-dt)}}
_updatePowerups(dt){
 for(let i=this.powerups.length-1;i>=0;i--){const o=this.powerups[i];o.life-=dt;if(o.life<=0){this.powerups.splice(i,1);continue}if(dist(this.player,o)<30){this.powerups.splice(i,1);this._activatePowerup(o.type)}}
 this.powerupSpawnTimer-=dt;if(this.powerupSpawnTimer<=0){if(this._spawnPowerup())this.powerupSpawnTimer=rand(12,19);else this.powerupSpawnTimer=2}
}
_populate(){const w=waveConfig(this.wave);while(this.crystals.length<w.crystals)this._spawnCrystal();while(this.enemies.length<w.enemies)this._spawnEnemy();while(this.hazards.length<w.hazards)this._spawnHazard()}
_saveBest(){if(this.score<=this.best)return;this.best=this.score;try{localStorage.setItem('star-harbor-best-endless-v1',String(this.best))}catch(_){}}
getState(){const target=waveConfig(this.wave).target,previous=this.wave===1?0:waveConfig(this.wave-1).target;return{phase:this.phase,score:this.score,delivered:this.score,cargo:this.cargo.length,cargoValue:this.cargo.reduce((s,v)=>s+v,0),capacity:this.capacity,health:Math.ceil(this.health),maxHealth:this.maxHealth,elapsed:Math.floor(this._elapsed),wave:this.wave,waveMax:null,target,waveTarget:target,waveStart:previous,enemyCount:this.enemies.length,enemyLimit:ENEMY_LIMIT,enemyMaxSpeed:ENEMY_MAX_SPEED,effects:{...this.effects},powerupsOnField:this.powerups.length,best:this.best,combo:this.combo,deliveries:this.deliveries,collected:this.collected,dashCooldown:Math.max(0,this.player.dashCooldown),dashReady:this.player.dashCooldown<=0,docked:dist(this.player,this.port)<=this.port.radius}}
_notify(){if(this.callbacks.onState)this.callbacks.onState(this.getState())}
_event(type,extra={}){if(this.callbacks.onEvent)this.callbacks.onEvent({type,...extra})}
start(){this._resetWorld();this.phase='playing';this._last=performance.now();this._event('start',{message:'出航！收集散落晶体，然后返回星港。'});this._notify();return this}
restart(){return this.start()}
pause(){if(this.phase==='playing'){this.phase='paused';this.dashRequest=false;this.input={x:0,y:0,dash:false};this._notify();this._event('pause')}return this}
resume(){if(this.phase==='paused'){this.phase='playing';this._last=performance.now();this._notify();this._event('resume')}return this}
destroy(){this._destroyed=true;cancelAnimationFrame(this._frameId);if(this.resizeObserver)this.resizeObserver.disconnect();window.removeEventListener('resize',this._windowResize)}
setInput({x=0,y=0,dash=false}={}){x=clamp(Number(x)||0,-1,1);y=clamp(Number(y)||0,-1,1);const m=Math.hypot(x,y);if(m>1){x/=m;y/=m}if(dash&&!this.input.dash)this.triggerDash();this.input={x,y,dash:!!dash}}
triggerDash(){if(this.phase==='playing'&&this.player.dashCooldown<=0)this.dashRequest=true}
_tick(now){if(this._destroyed)return;const dt=clamp((now-this._last)/1000,0,.05);this._last=now;this._renderClock+=dt;if(this.phase==='playing')this._update(dt);this._render();this._frameId=requestAnimationFrame(this._frame)}
_update(dt){
 const p=this.player;this._elapsed+=dt;this._tickPowerTimers(dt);
 this.shake=Math.max(0,this.shake-dt*17);this.flash=Math.max(0,this.flash-dt*2.6);this.upgradeFlash=Math.max(0,this.upgradeFlash-dt*.75);p.invulnerable=Math.max(0,p.invulnerable-dt);p.dashCooldown=Math.max(0,p.dashCooldown-dt);p.hazardWait=Math.max(0,p.hazardWait-dt);
 const inp=this.input,mag=Math.hypot(inp.x,inp.y);
 if(this.dashRequest){this.dashRequest=false;if(p.dashCooldown<=0){const a=mag>.1?Math.atan2(inp.y,inp.x):p.angle;p.dashX=Math.cos(a);p.dashY=Math.sin(a);p.angle=a;p.dashCooldown=2.35;p.dashTime=.24;p.invulnerable=Math.max(p.invulnerable,.33);this._burst(p.x,p.y,C.teal,18,135,.32);this._ring(p.x,p.y,C.teal,14,64,.38);this._event('dash',{message:'冲刺',x:p.x,y:p.y})}}
 let speed=waveConfig(this.wave).speed*(1-this.cargo.length/this.capacity*.13)*(this.effects.boost>0?1.3:1);if(this.hazards.some(h=>h.active&&dist(p,h)<h.r)&&p.dashTime<=0)speed*=.63;
 if(p.dashTime>0){p.dashTime=Math.max(0,p.dashTime-dt);p.vx=p.dashX*650;p.vy=p.dashY*650;this._particle(p.x,p.y,-p.vx*.15,-p.vy*.15,C.teal,rand(3,6),.29)}
 else{const d=1-Math.exp(-(mag>.03?10.5:8)*dt);p.vx=lerp(p.vx,inp.x*speed,d);p.vy=lerp(p.vy,inp.y*speed,d);if(mag>.07)p.angle+=delta(p.angle,Math.atan2(inp.y,inp.x))*(1-Math.exp(-16*dt))}
 p.x+=p.vx*dt;p.y+=p.vy*dt;const m=22;if(p.x<m||p.x>this.worldW-m)p.vx*=.25;if(p.y<m||p.y>this.worldH-m)p.vy*=.25;p.x=clamp(p.x,m,this.worldW-m);p.y=clamp(p.y,m,this.worldH-m);
 p.trailTimer-=dt;if(Math.hypot(p.vx,p.vy)>18&&p.trailTimer<=0){p.trailTimer=.022;const bx=p.x-Math.cos(p.angle)*15,by=p.y-Math.sin(p.angle)*15;this._particle(bx+rand(-2,2),by+rand(-2,2),-Math.cos(p.angle)*rand(40,75),-Math.sin(p.angle)*rand(40,75),C.teal,rand(1.2,3.4),rand(.18,.36))}
 this._updatePowerups(dt);this._updateCrystals(dt);this._updateHazards(dt);if(this.phase!=='playing')return;this._updateEnemies(dt);if(this.phase!=='playing')return;
 if(dist(p,this.port)<=this.port.radius&&this.cargo.length)this._deliver();
 if(this.phase!=='playing')return;this._updateEffects(dt);this._stateTimer+=dt;if(this._stateTimer>=.09){this._stateTimer=0;this._notify()}
}
_updateCrystals(dt){
 const p=this.player;
 for(let i=this.crystals.length-1;i>=0;i--){const c=this.crystals[i];let d=dist(p,c);const magnetic=this.effects.magnet>0,radius=magnetic?MAGNET_RADIUS:51;if(this.cargo.length<this.capacity&&d<radius&&d>0){if(magnetic){const move=Math.min(d,(245+(radius-d)*1.6)*dt);c.x+=(p.x-c.x)*move/d;c.y+=(p.y-c.y)*move/d}else{const k=clamp((radius-d)*.11,0,5);c.x+=(p.x-c.x)*k*dt;c.y+=(p.y-c.y)*k*dt}d=dist(p,c)}
 if(d<22+c.radius&&this.cargo.length<this.capacity){this.crystals.splice(i,1);this.cargo.push(c.value);this.collected++;const col=c.rare?C.amber:C.teal;this._burst(c.x,c.y,col,c.rare?11:7,94,.36);this._float(c.x,c.y-9,c.rare?'+2 能量':'+1',col,.9);this._event('collect',{value:c.value,rare:c.rare,cargo:this.cargo.length,capacity:this.capacity,x:p.x,y:p.y})}}
 if(this.cargo.length>=this.capacity&&!this._fullNotified){this._fullNotified=true;this._event('cargoFull',{message:'货舱已满！返回中央星港。'});this._float(p.x,p.y-26,'货舱已满',C.amber,1.6)}else if(this.cargo.length<this.capacity)this._fullNotified=false;
 this.spawnTimer-=dt;if(this.spawnTimer<=0){this.spawnTimer=.32;if(this.crystals.length<waveConfig(this.wave).crystals)this._spawnCrystal()}
}
_updateHazards(dt){const p=this.player;for(let i=this.hazards.length-1;i>=0;i--){const h=this.hazards[i];h.cycle=(h.cycle+dt)%5.6;h.life-=dt;h.active=h.cycle>2.05&&h.cycle<4.2;if(h.active&&dist(p,h)<h.r-3&&p.invulnerable<=0&&this.effects.invincible<=0&&p.hazardWait<=0&&dist(p,this.port)>this.port.radius+12){p.hazardWait=.8;this._hit(8,h.x,h.y,'离子区');if(this.phase!=='playing')return}if(h.life<=0){this.hazards.splice(i,1);this._spawnHazard()}}}
_updateEnemies(dt){
 const p=this.player,port=this.port;for(const e of this.enemies){e.stun=Math.max(0,e.stun-dt);const d=dist(e,p),pPort=dist(p,port),range=e.type==='hunter'?205:125,chasing=pPort>port.radius+30&&d<range+this.cargo.length*4&&!e.stun;e.alert=lerp(e.alert,chasing?1:0,1-Math.exp(-5*dt));let tx,ty;
 if(chasing){tx=p.x+p.vx*.21;ty=p.y+p.vy*.21}else{e.theta+=e.drift*dt;tx=clamp(port.x+Math.cos(e.theta)*e.ring,38,this.worldW-38);ty=clamp(port.y+Math.sin(e.theta)*e.ring*.84,38,this.worldH-38)}
 const dx=tx-e.x,dy=ty-e.y,mag=Math.max(1,Math.hypot(dx,dy)),speed=Math.min(ENEMY_MAX_SPEED,(e.type==='hunter'?92:71)+(this.wave-1)*9+(chasing?31:0)),ease=1-Math.exp(-4.8*dt);
 if(e.stun<=0){e.vx=lerp(e.vx,dx/mag*speed,ease);e.vy=lerp(e.vy,dy/mag*speed,ease)}else{e.vx*=Math.exp(-3*dt);e.vy*=Math.exp(-3*dt)}
 const ed=dist(e,port),safeRadius=port.radius+26;if(ed<safeRadius){e.vx+=(e.x-port.x)/Math.max(ed,1)*(safeRadius-ed)*dt*35;e.vy+=(e.y-port.y)/Math.max(ed,1)*(safeRadius-ed)*dt*35}
 capEnemyVelocity(e);e.x=clamp(e.x+e.vx*dt,21,this.worldW-21);e.y=clamp(e.y+e.vy*dt,21,this.worldH-21);if(Math.hypot(e.vx,e.vy)>3)e.angle+=delta(e.angle,Math.atan2(e.vy,e.vx))*(1-Math.exp(-10*dt));
 if(dist(e,p)<e.radius+12&&pPort>port.radius+4){const a=Math.atan2(e.y-p.y,e.x-p.x);if(p.dashTime>0||this.effects.invincible>0){e.stun=1.25;e.vx=Math.cos(a)*ENEMY_MAX_SPEED;e.vy=Math.sin(a)*ENEMY_MAX_SPEED;if(e.alert>.3)this._burst(e.x,e.y,C.teal,9,102,.27)}else if(p.invulnerable<=0&&e.stun<=0){e.stun=.62;e.vx=Math.cos(a)*125;e.vy=Math.sin(a)*125;this._hit(e.type==='hunter'?20:15,e.x,e.y,'海盗');if(this.phase!=='playing')return}}
 }}
_hit(damage,x,y,source){if(this.effects.invincible>0)return false;const p=this.player;this.health=Math.max(0,this.health-damage);p.invulnerable=1.2;this.combo=0;this.shake=damage*.22;this.flash=.8;const a=Math.atan2(p.y-y,p.x-x);p.vx=Math.cos(a)*180;p.vy=Math.sin(a)*180;let lost=0;if(this.cargo.length&&source==='海盗'){const v=this.cargo.pop();lost=1;this._spawnCrystal({x:clamp(p.x+Math.cos(a)*46,27,this.worldW-27),y:clamp(p.y+Math.sin(a)*46,27,this.worldH-27)},v)}this._burst(p.x,p.y,C.coral,16,136,.43);this._float(p.x,p.y-24,'-'+damage+' 护盾',C.coral,1.05);this._event('hit',{damage,lost,source,health:this.health,message:lost?'受到撞击，掉落1个晶体！':'受到'+source+'伤害'});this._notify();if(this.health<=0)this._finish(false,'护盾耗尽')}
_deliver(){
 const full=this.cargo.length>=this.capacity,n=this.cargo.length,energy=this.cargo.reduce((s,v)=>s+v,0),bonus=full?1:0;
 this.cargo.length=0;this.score+=energy+bonus;this.deliveries++;this.combo++;this._fullNotified=false;this.health=Math.min(this.maxHealth,this.health+(full?11:Math.min(5,n*2)));this._saveBest();
 this._burst(this.port.x,this.port.y,C.teal,25,160,.7);this._burst(this.port.x,this.port.y,C.amber,full?18:7,105,.55);this._ring(this.port.x,this.port.y,C.teal,45,133,.7);this._float(this.port.x,this.port.y-75,'+'+(energy+bonus)+' 交付'+(full?' · 满载奖':''),C.mint,1.6);
 this._event('deliver',{value:energy+bonus,bonus,crystals:n,score:this.score,combo:this.combo,message:full?'满载交付 +'+(energy+bonus)+' 能量':'交付成功 +'+energy+' 能量'});
 if(this.score>=waveConfig(this.wave).target){
  const previousCapacity=this.capacity;while(this.score>=waveConfig(this.wave).target)this.wave++;
  const config=waveConfig(this.wave);this.capacity=config.capacity;this.health=Math.min(this.maxHealth,this.health+12);this.upgradeFlash=1;this.shake=2.8;this._populate();this._ring(this.port.x,this.port.y,C.amber,62,210,1);
  this._event('upgrade',{wave:this.wave,capacity:this.capacity,target:config.target,message:'第 '+this.wave+' 波 · '+(this.capacity>previousCapacity?'货舱扩容至 '+this.capacity+' 格':'继续运输 · 护盾补给')});this._float(this.port.x,this.port.y-100,'新波次 · 第 '+this.wave+' 波',C.amber,2.4)
 }
 this._notify()
}
_finish(win,reason){if(this.phase!=='playing')return;this.phase=win?'won':'lost';this._saveBest();this.input={x:0,y:0,dash:false};this.dashRequest=false;this._event(win?'win':'lose',{score:this.score,elapsed:Math.floor(this._elapsed),wave:this.wave,reason,message:reason,deliveries:this.deliveries});this._notify()}
_particle(x,y,vx,vy,color,size,life){if(this.particles.length>350)this.particles.splice(0,30);this.particles.push({x,y,vx,vy,color,size,life,max:life})}
_burst(x,y,color,num,force,life){for(let i=0;i<num;i++){const a=rand(0,TAU),v=rand(force*.2,force);this._particle(x,y,Math.cos(a)*v,Math.sin(a)*v,color,rand(1.3,3.8),life*rand(.6,1.2))}}
_ring(x,y,color,a,b,life){this.rings.push({x,y,color,a,b,life,max:life})}
_float(x,y,txt,color,life){this.texts.push({x,y,txt,color,life,max:life})}
_updateEffects(dt){for(let i=this.particles.length-1;i>=0;i--){const t=this.particles[i];t.life-=dt;t.x+=t.vx*dt;t.y+=t.vy*dt;t.vx*=Math.exp(-2.8*dt);t.vy*=Math.exp(-2.8*dt);if(t.life<=0)this.particles.splice(i,1)}for(let i=this.rings.length-1;i>=0;i--){this.rings[i].life-=dt;if(this.rings[i].life<=0)this.rings.splice(i,1)}for(let i=this.texts.length-1;i>=0;i--){this.texts[i].life-=dt;this.texts[i].y-=dt*31;if(this.texts[i].life<=0)this.texts.splice(i,1)}}
_render(){
 const c=this.ctx,w=this.worldW,h=this.worldH,t=this._renderClock,s=this.scale*this.dpr;
 c.setTransform(s,0,0,s,0,0);c.globalAlpha=1;c.fillStyle='#06111d';c.fillRect(0,0,w,h);
 if(this.backdrop)c.drawImage(this.backdrop,0,0,w,h);
 c.save();
 if(this.shake>0&&this.phase==='playing')c.translate(rand(-this.shake,this.shake),rand(-this.shake,this.shake));
 for(const hazard of this.hazards)this._drawHazard(c,hazard,t);
 this._drawPort(c,t);
 for(const crystal of this.crystals)this._drawCrystal(c,crystal,t);
 for(const powerup of this.powerups)this._drawPowerup(c,powerup,t);
 for(const enemy of this.enemies)this._drawEnemy(c,enemy,t);
 if(this.phase==='playing'&&this.cargo.length>=this.capacity)this._drawReturnGuide(c,t);
 for(const p of this.particles){c.globalAlpha=clamp(p.life/p.max,0,1);c.fillStyle=p.color;c.beginPath();c.arc(p.x,p.y,p.size,0,TAU);c.fill()}
 c.globalAlpha=1;
 for(const r of this.rings){const progress=1-r.life/r.max;c.globalAlpha=(1-progress)*.7;c.strokeStyle=r.color;c.lineWidth=2.2-progress;c.beginPath();c.arc(r.x,r.y,lerp(r.a,r.b,progress),0,TAU);c.stroke()}
 c.globalAlpha=1;this._drawShip(c,t);
 for(const f of this.texts){c.globalAlpha=clamp(f.life*2.5,0,1);c.font='bold 13px "Microsoft YaHei", sans-serif';c.textAlign='center';c.textBaseline='middle';c.lineWidth=4;c.strokeStyle='#07101e';c.strokeText(f.txt,f.x,f.y);c.fillStyle=f.color;c.fillText(f.txt,f.x,f.y)}
 c.globalAlpha=1;c.restore();
 if(this.flash>0){const g=c.createRadialGradient(w/2,h/2,Math.min(w,h)*.2,w/2,h/2,Math.hypot(w,h)*.62);g.addColorStop(0,'transparent');g.addColorStop(1,'rgba(255,65,103,'+this.flash*.36+')');c.fillStyle=g;c.fillRect(0,0,w,h)}
}
_drawPort(c,t){
 const {x,y,radius:r}=this.port;
 c.save();c.translate(x,y);
 const glow=c.createRadialGradient(0,0,r*.22,0,0,r*2.2);glow.addColorStop(0,'rgba(62,221,205,.18)');glow.addColorStop(.47,'rgba(58,193,184,.09)');glow.addColorStop(1,'rgba(58,193,184,0)');c.fillStyle=glow;c.fillRect(-r*2.2,-r*2.2,r*4.4,r*4.4);
 const safe=dist(this.player,this.port)<=r; const pulse=.7+.3*Math.sin(t*2.6);
 c.fillStyle='rgba(24,64,78,.53)';c.strokeStyle=safe?'rgba(143,255,231,.9)':'rgba(96,226,213,.55)';c.lineWidth=1.3;c.beginPath();c.arc(0,0,r,0,TAU);c.fill();c.stroke();
 c.strokeStyle='rgba(110,246,219,.37)';c.setLineDash([3,7]);c.beginPath();c.arc(0,0,r+8,0,TAU);c.stroke();c.setLineDash([]);
 c.save();c.rotate(t*.22);c.lineWidth=5;c.strokeStyle='rgba(90,236,214,.63)';for(let i=0;i<4;i++){const a=i*Math.PI/2;c.beginPath();c.arc(0,0,r,a+.12,a+.5);c.stroke()}c.restore();
 c.save();c.rotate(-t*.12);c.strokeStyle='rgba(129,247,230,.4)';c.lineWidth=1.4;for(let i=0;i<8;i++){const a=i*TAU/8;c.beginPath();c.moveTo(Math.cos(a)*(r-11),Math.sin(a)*(r-11));c.lineTo(Math.cos(a)*(r-4),Math.sin(a)*(r-4));c.stroke()}c.restore();
 c.fillStyle='#1c3f4b';c.strokeStyle='#75d4d0';c.lineWidth=1.6;c.beginPath();for(let i=0;i<6;i++){let a=i*TAU/6;const px=Math.cos(a)*25,py=Math.sin(a)*25;i?c.lineTo(px,py):c.moveTo(px,py)}c.closePath();c.fill();c.stroke();
 c.strokeStyle='#5ea4ac';c.beginPath();c.arc(0,0,16,0,TAU);c.stroke();
 c.fillStyle='rgba(146,255,226,'+pulse+')';c.shadowColor=C.teal;c.shadowBlur=18;c.beginPath();c.arc(0,0,7.5,0,TAU);c.fill();c.shadowBlur=0;
 c.font='bold 11px "Microsoft YaHei",sans-serif';c.textAlign='center';c.fillStyle='#a6eee3';c.fillText('中央星港',0,r+22);c.font='9px monospace';c.fillStyle='#77a5ae';c.fillText('SAFE DOCK',0,r+34);c.restore()
}
_drawCrystal(c,o,t){
 const rare=o.rare,scale=.93+Math.sin(t*3.3+o.phase)*.08,sz=o.radius*scale,col=rare?C.amber:C.teal;
 c.save();c.translate(o.x,o.y);c.rotate(Math.sin(t*.8+o.angle)*.27);
 c.shadowColor=col;c.shadowBlur=rare?17:12;c.fillStyle=rare?'#af6c34':'#1c858e';c.strokeStyle=col;c.lineWidth=1.5;
 c.beginPath();c.moveTo(0,-sz);c.lineTo(sz*.62,0);c.lineTo(0,sz);c.lineTo(-sz*.62,0);c.closePath();c.fill();c.stroke();c.shadowBlur=0;
 c.fillStyle=rare?'#ffe9bc':'#c3fff3';c.beginPath();c.moveTo(0,-sz*.8);c.lineTo(sz*.51,0);c.lineTo(0,sz*.22);c.lineTo(-sz*.12,0);c.closePath();c.fill();
 c.strokeStyle=rare?'#eac27a':'#65c4c8';c.lineWidth=.8;c.beginPath();c.moveTo(-sz*.62,0);c.lineTo(0,sz*.22);c.lineTo(sz*.62,0);c.stroke();
 if(rare){c.strokeStyle='rgba(255,211,122,.28)';c.beginPath();c.arc(0,0,sz+5,0,TAU);c.stroke()}
 c.restore()
}
_drawPowerup(c,o,t){
 const def=POWERUPS[o.type],col=def.color,bob=Math.sin(t*2.8+o.phase)*2;let a=o.life<5?.5+.5*Math.abs(Math.sin(t*7)):1;
 c.save();c.translate(o.x,o.y+bob);c.globalAlpha=a;
 const g=c.createRadialGradient(0,0,2,0,0,29);g.addColorStop(0,col+'45');g.addColorStop(1,col+'00');c.fillStyle=g;c.beginPath();c.arc(0,0,29,0,TAU);c.fill();
 c.lineWidth=1.4;c.strokeStyle=col;c.fillStyle='#0a1f2b';c.shadowColor=col;c.shadowBlur=16;c.beginPath();for(let i=0;i<6;i++){const z=i*TAU/6-Math.PI/2;i?c.lineTo(Math.cos(z)*15,Math.sin(z)*15):c.moveTo(Math.cos(z)*15,Math.sin(z)*15)}c.closePath();c.fill();c.stroke();c.shadowBlur=0;
 c.strokeStyle=col;c.fillStyle=col;c.lineWidth=2.3;c.lineCap='round';c.lineJoin='round';
 if(o.type==='magnet'){c.beginPath();c.moveTo(-6,6);c.lineTo(-6,-1);c.arc(0,-1,6,Math.PI,0);c.lineTo(6,6);c.stroke();c.fillRect(-8,4,4,3);c.fillRect(4,4,4,3)}
 else if(o.type==='invincible'){c.beginPath();c.moveTo(0,-9);c.lineTo(7,-5);c.lineTo(6,3);c.quadraticCurveTo(4,7,0,9);c.quadraticCurveTo(-4,7,-6,3);c.lineTo(-7,-5);c.closePath();c.stroke()}
 else if(o.type==='boost'){c.beginPath();c.moveTo(2,-10);c.lineTo(-6,1);c.lineTo(-1,1);c.lineTo(-3,10);c.lineTo(7,-3);c.lineTo(2,-3);c.closePath();c.fill()}
 else{c.beginPath();c.moveTo(-7,0);c.lineTo(7,0);c.moveTo(0,-7);c.lineTo(0,7);c.stroke()}
 c.strokeStyle=col+'66';c.lineWidth=1;c.setLineDash([3,5]);c.lineDashOffset=-t*25;c.beginPath();c.arc(0,0,22,0,TAU);c.stroke();c.setLineDash([]);c.font='bold 10px "Microsoft YaHei", sans-serif';c.textAlign='center';c.fillStyle=col;c.fillText(def.name,0,34);c.restore()
}
_drawHazard(c,h,t){
 c.save();c.translate(h.x,h.y);const charging=h.cycle>1.1&&!h.active&&h.cycle<2.05;const col=h.active?'255,108,153':'149,126,255';let glow=c.createRadialGradient(0,0,2,0,0,h.r);glow.addColorStop(0,'rgba('+col+','+(h.active?.28:.035)+')');glow.addColorStop(1,'rgba('+col+',.02)');c.fillStyle=glow;c.beginPath();c.arc(0,0,h.r,0,TAU);c.fill();
 c.strokeStyle='rgba('+col+','+(h.active?.75:charging?.58:.30)+')';c.lineWidth=h.active?2:1;c.setLineDash(h.active?[5,4]:[4,7]);c.lineDashOffset=-t*22;c.beginPath();c.arc(0,0,h.r,0,TAU);c.stroke();c.setLineDash([]);
 if(h.active||charging){c.strokeStyle='rgba('+col+','+(h.active?.5:.17)+')';for(let i=0;i<3;i++){let a=t*1.5+i*TAU/3; c.beginPath();c.moveTo(Math.cos(a)*h.r*.73,Math.sin(a)*h.r*.73);c.lineTo(Math.cos(a+.38)*h.r*.27,Math.sin(a+.38)*h.r*.27);c.lineTo(Math.cos(a+.8)*h.r*.7,Math.sin(a+.8)*h.r*.7);c.stroke()}}
 c.fillStyle='rgba('+col+',.72)';c.font='10px "Microsoft YaHei",sans-serif';c.textAlign='center';c.fillText(h.active?'离子风暴':charging?'即将激活':'离子区',0,h.r+13);c.restore()
}
_drawEnemy(c,e,t){
 c.save();c.translate(e.x,e.y);const alert=e.alert> .2;
 if(alert){c.strokeStyle='rgba(255,91,125,'+(.16+e.alert*.22)+')';c.lineWidth=1;c.setLineDash([3,4]);c.beginPath();c.arc(0,0,e.radius+8,0,TAU);c.stroke();c.setLineDash([])}
 if(e.stun>0){c.strokeStyle='rgba(99,248,236,.6)';c.lineWidth=2;c.beginPath();c.arc(0,0,e.radius+7,t*7,t*7+Math.PI*1.4);c.stroke()}
 c.rotate(e.angle);const n=e.type==='hunter'?1.17:1; c.scale(n,n);c.shadowColor=C.coral;c.shadowBlur=alert?12:5;
 c.fillStyle=e.type==='hunter'?'#743d65':'#473448';c.strokeStyle=alert?'#ff9ba9':'#d76e8c';c.lineWidth=1.25;
 c.beginPath();c.moveTo(16,0);c.lineTo(2,-8);c.lineTo(-9,-14);c.lineTo(-5,-4);c.lineTo(-12,0);c.lineTo(-5,4);c.lineTo(-9,14);c.lineTo(2,8);c.closePath();c.fill();c.stroke();c.shadowBlur=0;
 c.fillStyle=alert?'#ffdbbf':'#ff8798';c.beginPath();c.ellipse(4,0,5.5,3,0,0,TAU);c.fill();
 c.fillStyle='#b54965';c.fillRect(-13,-3,4,6);c.restore()
}
_drawReturnGuide(c,t){
 const p=this.player,port=this.port,d=dist(p,port);if(d<port.radius+18)return;
 const a=Math.atan2(port.y-p.y,port.x-p.x),step=Math.min(48,d*.27),x=p.x+Math.cos(a)*step,y=p.y+Math.sin(a)*step;
 c.save();c.translate(x,y);c.rotate(a);c.strokeStyle='rgba(255,209,123,'+(.68+.22*Math.sin(t*7))+')';c.lineWidth=2.5;c.lineCap='round';c.lineJoin='round';for(let i=0;i<2;i++){c.beginPath();c.moveTo(-9-i*8,-6);c.lineTo(-1-i*8,0);c.lineTo(-9-i*8,6);c.stroke()}c.restore()
}
_drawShip(c,t){
 const p=this.player; c.save();c.translate(p.x,p.y);
 if(this.effects.magnet>0){c.fillStyle="rgba(89,222,255,.035)";c.strokeStyle="rgba(109,232,255,.28)";c.lineWidth=1;c.setLineDash([6,9]);c.lineDashOffset=-t*30;c.beginPath();c.arc(0,0,MAGNET_RADIUS,0,TAU);c.fill();c.stroke();c.setLineDash([]);c.strokeStyle="rgba(109,232,255,.65)";c.beginPath();c.arc(0,0,32+t*3%10,0,TAU);c.stroke()}
 if(this.effects.invincible>0){c.strokeStyle="rgba(255,215,125,"+(.65+.2*Math.sin(t*8))+")";c.lineWidth=3;c.shadowColor="#ffd37d";c.shadowBlur=14;c.fillStyle="rgba(255,193,90,.085)";c.beginPath();c.arc(0,0,27,0,TAU);c.fill();c.stroke();c.shadowBlur=0;}
 if(p.invulnerable>0){c.strokeStyle='rgba(143,251,245,'+(.38+Math.sin(t*30)*.2)+')';c.lineWidth=1.6;c.beginPath();c.arc(0,0,23,0,TAU);c.stroke()}
 c.rotate(p.angle);
 const moving=Math.hypot(p.vx,p.vy)>15,flame=p.dashTime>0?25:moving?(this.effects.boost>0?21:11)+Math.sin(t*42)*4:4;
 const g=c.createLinearGradient(-12-flame,0,-11,0);g.addColorStop(0,'rgba(74,241,239,0)');g.addColorStop(.65,this.effects.boost>0?'rgba(188,125,255,.85)':'rgba(65,221,243,.65)');g.addColorStop(1,'#f6fff2');c.fillStyle=g;c.beginPath();c.moveTo(-10,-4.5);c.lineTo(-13-flame,0);c.lineTo(-10,4.5);c.closePath();c.fill();
 c.shadowColor='#55ece5';c.shadowBlur=p.dashTime>0?15:9;c.fillStyle='#36586c';c.strokeStyle='#b4fff3';c.lineWidth=1.6;
 c.beginPath();c.moveTo(20,0);c.lineTo(3,-7);c.lineTo(-8,-15);c.lineTo(-14,-12);c.lineTo(-9,-5);c.lineTo(-12,0);c.lineTo(-9,5);c.lineTo(-14,12);c.lineTo(-8,15);c.lineTo(3,7);c.closePath();c.fill();c.stroke();c.shadowBlur=0;
 c.fillStyle='#89b3c4';c.beginPath();c.moveTo(17,0);c.lineTo(3,-7);c.lineTo(-5,0);c.closePath();c.fill();c.fillStyle='#193b51';c.beginPath();c.ellipse(4,0,7.5,3.8,0,0,TAU);c.fill();
 c.strokeStyle=C.mint;c.lineWidth=1;c.beginPath();c.moveTo(9,-2);c.lineTo(1,-2);c.stroke();
 c.fillStyle='#67e9dc';c.fillRect(-9,-11,4,3);c.fillRect(-9,8,4,3);c.restore();
 if(this.cargo.length){c.save();c.translate(p.x,p.y);const count=this.cargo.length,space=5.6,left=-(count-1)*space/2;for(let i=0;i<count;i++){c.fillStyle=this.cargo[i]>1?C.amber:C.teal;c.beginPath();c.arc(left+i*space,25,2.2,0,TAU);c.fill()}c.restore()}
}
}
window.StarHarborGame=StarHarborGame;
})();
