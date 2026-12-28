"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),path=require("node:path");
const html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8"),source=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");const nodes=new Map();
class Mock{
 constructor(id=""){this.id=id;this.hidden=false;this.children=[];this.dataset={};this.style={};this.attrs={};this.listeners={};this.textContent="";const classes=new Set();this.classList={toggle:(c,v)=>v===undefined?(classes.has(c)?classes.delete(c):classes.add(c)):v?classes.add(c):classes.delete(c),add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c)}}
 setAttribute(k,v){this.attrs[k]=v}
 replaceChildren(...nodes){this.children=nodes}
 addEventListener(event,fn){this.listeners[event]=fn}
 blur(){}
 querySelector(){return new Mock()}
}
for(const m of html.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)){const node=new Mock(m[1]);if(/\bhidden\b/.test(m[0]))node.hidden=true;const panel=m[0].match(/data-panel="([^"]+)"/);if(panel)node.dataset.panel=panel[1];nodes.set(m[1],node)}
const healthCell=new Mock(),document={getElementById:id=>{if(!nodes.has(id))throw Error("Missing DOM ID "+id);return nodes.get(id)},querySelectorAll:()=>Array.from(nodes.values()).filter(n=>n.dataset.panel),querySelector:()=>healthCell,createElement:()=>new Mock(),addEventListener(){},documentElement:new Mock()};
let engine=null;const makeState=(extra={})=>({phase:"ready",score:0,cargo:0,capacity:5,health:100,maxHealth:100,elapsed:0,wave:1,target:12,waveStart:0,enemyCount:2,enemyLimit:12,best:42,dashReady:true,effects:{magnet:0,invincible:0,boost:0},...extra});
class Game{
 constructor(canvas,callbacks){engine=this;this.callbacks=callbacks;this.callbacks.onState(makeState())}
 start(){this.callbacks.onState(makeState({phase:"playing"}))}
 restart(){this.start()}
 setInput(){}
 pause(){this.callbacks.onState(makeState({phase:"paused"}))}
 resume(){this.callbacks.onState(makeState({phase:"playing"}))}
 destroy(){}
}
const sandbox={console,document,window:{StarHarborGame:Game,addEventListener(){}},navigator:{maxTouchPoints:0},localStorage:{getItem:()=>null,setItem(){}},matchMedia:()=>({matches:false}),setTimeout:()=>1,clearTimeout:()=>{},requestAnimationFrame:()=>{},HTMLButtonElement:Mock,location:{reload(){}}};
vm.runInNewContext(source,sandbox);const n=id=>nodes.get(id);
assert.ok(engine);assert.ok(n("app").classList.contains("on-home"));assert.equal(n("readyPanel").hidden,false);assert.equal(n("homeBest").textContent,"42");console.log("PASS home screen loads with persisted record");
n("startButton").listeners.click();assert.equal(n("readyPanel").hidden,true);assert.ok(!n("app").classList.contains("on-home"));assert.ok(n("gameFrame").classList.contains("is-playing"));console.log("PASS start button leaves cinematic home");
engine.callbacks.onState(makeState({phase:"playing",effects:{magnet:10.4,invincible:7.2,boost:0}}));assert.equal(n("effectsBar").hidden,false);assert.equal(n("buffMagnet").hidden,false);assert.equal(n("magnetTimer").textContent,"11s");assert.equal(n("buffInvincible").hidden,false);assert.equal(n("invincibleTimer").textContent,"8s");assert.equal(n("buffBoost").hidden,true);console.log("PASS simultaneous powerup countdown states");
engine.callbacks.onEvent({type:"powerup",message:"磁力场 · 12 秒"});assert.equal(n("gameToast").textContent,"磁力场 · 12 秒");assert.equal(n("gameToast").dataset.tone,"power");console.log("PASS powerup acquisition feedback");
engine.callbacks.onState(makeState({phase:"paused",effects:{magnet:3,invincible:0,boost:0}}));assert.equal(n("effectsBar").hidden,true);assert.equal(n("pausedPanel").hidden,false);console.log("PASS pause interface hides in-game effects");
engine.callbacks.onState(makeState({phase:"lost",score:42,wave:4,elapsed:201,best:42}));assert.equal(n("resultPanel").hidden,false);n("resultHelpButton").listeners.click();assert.equal(n("readyPanel").hidden,false);assert.ok(n("app").classList.contains("on-home"));console.log("PASS result links back to the cinematic home");
