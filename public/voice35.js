import {clips36} from './clips36.js'
import {line36} from './lines36.js'
import {clips35} from './clips35.js'

// 0 and 1 match the two captains in Pilot mode. Voice selection never puts an
// aircraft on autopilot, and is deliberately absent from the flight recorder.
export const captainNames=['Mira Sen','Dev Rao']
let current, audioContext
export function captainFor(c={}){
  if(c.captain===0||c.captain===1)return c.captain
  if(current!=null)return current
  try{return localStorage.getItem('captain10')==='1'?1:0}catch{return 0}
}
export function chooseCaptain(value){
  current=value===1?1:0
  try{localStorage.setItem('captain10',String(current))}catch{}
}
export function audio35(){
  if(!audioContext||audioContext.state==='closed')
    audioContext=new (window.AudioContext||window.webkitAudioContext)()
  if(audioContext.state!=='running')audioContext.resume().catch(()=>{})
  return audioContext
}
export function clipFor(key,captain){
  if(!key)return
  const table=clips36[key]?clips36:clips35
  if(captain===0&&(table[key+'Alt']||line36(key)?.[0]==='Pilot'))return table[key+'Alt']
  return table[key]
}
const decoded=new Map(),loading=new Map()
const staticNoise=new WeakMap()
// Long voice tracks are mono at 24 kHz. Avoid expanding every track to the
// output device rate. Keep only the most recently needed cast in memory.
let decoder
function decode(ctx,bytes){
  if(typeof OfflineAudioContext==='function'){
    try {
      decoder??=new OfflineAudioContext(1,1,24000)
      return decoder.decodeAudioData(bytes)
    }catch{}
  }
  return ctx.decodeAudioData(bytes)
}
function load(ctx,file){
  if(!file||!ctx?.decodeAudioData)return
  if(decoded.has(file)){
    const hit=decoded.get(file)
    decoded.delete(file);decoded.set(file,hit)
    return Promise.resolve(hit)
  }
  if(loading.has(file))return loading.get(file)
  const task=fetch('/'+file+'.mp3').then(r=>{
    if(!r.ok)throw Error('Sound unavailable')
    return r.arrayBuffer()
  }).then(bytes=>decode(ctx,bytes)).then(buffer=>{
    decoded.set(file,buffer)
    while(decoded.size>5)decoded.delete(decoded.keys().next().value)
    return buffer
  }).catch(()=>null).finally(()=>loading.delete(file))
  loading.set(file,task)
  return task
}
export function prime35(ctx,c,cap=captainFor(c)){
  if(!ctx)return
  const id=c?.sortie?.id
  const keys=id==='glide'?['distress','ack']:
    id==='engine'?['distress','ack','roll','abort']:
    id||c?.carrier?['gear','traffic']:['pReady','tGo']
  return Promise.all([...new Set(keys.map(k=>clipFor(k,cap)?.[0]))].map(file=>load(ctx,file)))
}
// Short, band-limited carrier noise and a soft squelch at mic release.
// Reuse the same small noise buffer, with no sample generation per frame.
function noise(ctx){
  let b=staticNoise.get(ctx)
  if(!b){
    b=ctx.createBuffer(1,Math.round(ctx.sampleRate*.32),ctx.sampleRate)
    const channel=b.getChannelData(0)
    for(let i=0;i<channel.length;i++)channel[i]=Math.random()*2-1
    staticNoise.set(ctx,b)
  }
  return b
}
function mix(ctx,buffer,from,length,controller,onend,rate){
  const src=ctx.createBufferSource(),out=ctx.createGain(),hi=ctx.createBiquadFilter()
  const lo=ctx.createBiquadFilter(),mid=ctx.createBiquadFilter(),squash=ctx.createDynamicsCompressor()
  const hiss=ctx.createBufferSource(),carrier=ctx.createGain()
  const t=ctx.currentTime,start=t+.027,end=start+length/rate
  src.buffer=buffer
  src.playbackRate.value=rate
  hi.type='highpass';hi.frequency.value=controller?335:215
  lo.type='lowpass';lo.frequency.value=controller?3650:5300
  mid.type='peaking';mid.frequency.value=controller?1970:1580
  mid.Q.value=1.05;mid.gain.value=controller?2.6:.85
  squash.threshold.value=-17;squash.knee.value=9;squash.ratio.value=3
  squash.attack.value=.003;squash.release.value=.105
  out.gain.setValueAtTime(.001,t)
  out.gain.linearRampToValueAtTime(controller?.89:.84,start+.006)
  out.gain.setValueAtTime(controller?.89:.84,end+.018)
  out.gain.linearRampToValueAtTime(0,end+.077)
  src.connect(hi).connect(mid).connect(lo).connect(squash).connect(out).connect(ctx.destination)
  hiss.buffer=noise(ctx);hiss.loop=true
  hiss.connect(carrier).connect(hi)
  const g=carrier.gain
  g.setValueAtTime(.0001,t);g.linearRampToValueAtTime(controller?.086:.045,t+.009)
  g.exponentialRampToValueAtTime(controller?.011:.004,start+.009)
  g.setValueAtTime(controller?.011:.004,end-.002)
  g.linearRampToValueAtTime(controller?.076:.035,end+.009)
  g.exponentialRampToValueAtTime(.0001,end+.068)
  hiss.onended=()=>{out.disconnect();onend()}
  hiss.start(t);hiss.stop(end+.08)
  src.start(start,from,length)
  return {start,stop(){
    const at=ctx.currentTime
    out.gain.cancelScheduledValues(at)
    out.gain.setTargetAtTime(.0001,at,.003)
    src.stop(at+.014);hiss.stop(at+.015)
  }}
}

// Subtitles are immediate. A delayed fetch cannot play a cancelled line.
// Hold the exact playback offset across a short cockpit height callout.
export function play35(ctx,key,cap,controller=false,rate=1){
  const clip=clipFor(key,cap)
  if(!clip||!ctx?.decodeAudioData||ctx.state==='closed')return
  const [file,start,end]=clip
  let elapsed=0,active=true,paused=false,node,buffer,failed=false
  function run(){
    if(!active||paused||!buffer||node)return
    const left=Math.min(end,buffer.duration)-start-elapsed
    if(left<.03){active=false;return}
    const current=mix(ctx,buffer,start+elapsed,left,controller,()=>{
      if(node===current){active=false;node=null}
    },rate)
    node=current
  }
  const pending=load(ctx,file)
  pending.then(b=>{
    if(!active)return
    if(!b){active=false;failed=true;return}
    buffer=b;run()
  }).catch(()=>{failed=true;active=false})
  return {
    get active(){return active},
    get failed(){return failed},
    get ready(){return !!buffer},
    duration:(end-start)/rate,
    hold(on){
      if(!active||paused===on)return
      paused=on
      if(on&&node){
        elapsed+=Math.max(0,ctx.currentTime-node.start)*rate
        node.stop();node=null
      }else if(!on)run()
    },
    stop(){
      active=false
      node?.stop()
      node=null
    }
  }
}
let sample
export function radioCheck35(cap){
  stopCheck35()
  try{
    if(localStorage.getItem('arc-audio')==='off'||localStorage.getItem('arc-atc')==='off'||localStorage.getItem('arc-missionVoice')==='off')return
  }catch{}
  try{sample=play35(audio35(),'pCheck',cap)}catch{}
}
export function stopCheck35(){sample?.stop();sample=null}
