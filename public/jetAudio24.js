// The storm clock is driven by simulation seconds, so paused clouds and
// thunder stay together. Each event is a single soft illumination pulse.
const strikes = [6.8,19.5,33,47,57.8,76,92.3,109.7]
const sat = x=>Math.max(0,Math.min(1,x))
export function stormFlash(t) {
  let w=0
  for (const at of strikes) {
    const d=t-at
    if (d>=0 && d<1.2) w=Math.max(w,Math.min(1,d/.11)*Math.exp(-3*d))
  }
  return w
}
// Separate turbine whine, exhaust roar, slipstream and compressor noise.
// Respond to spool speed instead of jumping with the throttle command.
export function jetMix(f,view,storm) {
  const p=sat(f.power*.01), speed=sat((f.airspeed??f.v)/245)
  const cockpit=view===1, hot=sat((p-.76)/.24)
  const distance=view===2 ? Math.min(1,82/Math.max(12,Math.abs(125-f.z))) : 1
  const air=speed*speed
  return {
    volume:distance*(cockpit?.68:1),
    lowpass:cockpit?1850:10400,
    rumble:.065+.27*p*p+.15*hot,
    crackle:.012+.049*p+.115*hot*hot,
    whistle:.006+.005*p+.003*hot,
    fan:238+626*Math.sqrt(p)+150*p,
    wind:.018+air*(cockpit?.17:.112)+.05*(f.spoiler||0),
    rain:storm?(cockpit?.095:.066):0,
    buffeting: Math.min(.09,.12*(f.separation||0)+.012*Math.abs(f.slip||0)),
  }
}
export function jetAudio(ctx,storm=false) {
  const nodes=[],sources=[]
  const keep=n=>(nodes.push(n),n)
  const master=keep(ctx.createGain())
  master.gain.value=0
  master.connect(ctx.destination)
  function filter(type,freq,q,dest) {
    const node=keep(ctx.createBiquadFilter())
    node.type=type
    node.frequency.value=freq
    node.Q.value=q
    node.connect(dest)
    return node
  }
  const canopy=filter('lowpass',9200,.4,master)
  function control(dest) {
    const level=keep(ctx.createGain())
    level.gain.value=0
    level.connect(dest)
    return level
  }
  // One three-second noise buffer, with separate read phases per layer.
  const b=ctx.createBuffer(1,3*ctx.sampleRate,ctx.sampleRate)
  const data=b.getChannelData(0)
  let r=961
  for (let i=0;i<data.length;i++) {
    r=(Math.imul(1664525,r)+1013904223)>>>0
    data[i]=r/2147483648-1
  }
  function noise(type,freq,q,speed,bus=canopy) {
    const level=control(bus),tone=filter(type,freq,q,level)
    const s=keep(ctx.createBufferSource())
    s.buffer=b
    s.loop=true
    s.playbackRate.value=speed
    s.connect(tone)
    s.start(0,sources.length*.37)
    sources.push(s)
    return {level:level.gain,freq:tone.frequency}
  }
  function shaft(ratio){
    const osc=keep(ctx.createOscillator()),amp=control(canopy)
    osc.type='sine'
    osc.frequency.value=580*ratio
    osc.connect(amp)
    osc.start()
    sources.push(osc)
    return {freq:osc.frequency,level:amp.gain,ratio}
  }
  const low=noise('lowpass',190,1.3,.84)
  const burst=noise('bandpass',1400,.51,1.06)
  const air=noise('bandpass',620,.64,.96)
  const wash=storm?noise('highpass',2750,.52,1.12,master):null
  const boom=storm?noise('lowpass',135,1.86,.75,master):null
  const fans=[shaft(.986),shaft(1.002),shaft(2.93)]
  let prev=-1, tick=-Infinity,stopped=false
  function update(f,view,transmitting=false) {
    if (stopped || f.t-tick<.032) return
    tick=f.t
    const now=ctx.currentTime
    const move=(param,n,delay=.075)=>param.setTargetAtTime(n,now,delay)
    const m=jetMix(f,view,storm),p=sat(f.power*.01)
    move(master.gain,m.volume*(transmitting?.46:1))
    move(canopy.frequency,m.lowpass,.11)
    move(low.level,m.rumble+m.buffeting)
    move(low.freq,95+275*p)
    move(burst.freq,460+1750*p)
    move(burst.level,m.crackle)
    move(air.level,m.wind)
    move(air.freq,450+2.64*(f.airspeed??f.v))
    for(const fan of fans) {
      move(fan.freq,m.fan*fan.ratio)
      move(fan.level,m.whistle*(fan.ratio>2?.28:.86))
    }
    if (wash) {
      move(wash.level,m.rain*(.51+.045*Math.abs(f.wind??0)))
      for(const at of strikes) if(prev<at+1.32 && f.t>=at+1.32) {
        boom.level.cancelScheduledValues(now)
        boom.level.setValueAtTime(.001,now)
        boom.level.linearRampToValueAtTime(.58,now+.088)
        boom.level.exponentialRampToValueAtTime(.001,now+2.65)
      }
    }
    prev=f.t
  }
  return {
    update,
    dispose(){
      if(stopped)return
      stopped=true
      for(const n of sources)n.stop()
      for(const n of nodes)n.disconnect()
    },
  }
}
