import {line36} from './lines36.js'
// Scripted game calls. No frequency, voice recognition or real ATC service.
// Airfield headings and runway labels come from this scenario's game data.
const pilot=(text,key)=>['Pilot',text,key]
const tower=(text,key)=>['Tower',text,key]
const words='zero one two three four five six seven eight nine'.split(' ')
const suffix={L:'left',C:'centre',R:'right'}
export const sayDigits=text=>[...String(text)].map(x=>suffix[x]||words[x]||x).join(' ')
export const sayRunway=a=>sayDigits(a.rwy)
const direction=a=>sayDigits(String(Math.round(a.hdg)||360).padStart(3,'0'))
const distress=pilot('Mayday, Mayday, Mayday. Arc Two Charlie Delta. Both engines out.','distress')
const ack=tower('Arc Two Charlie Delta, Mayday acknowledged.','ack')
const priority=tower('All runways available. All traffic holding. Rescue crews standing by.','priority')
const arrival=tower('Two Charlie Delta, stop on the runway. Rescue is on the way.','ground')
const brakes=pilot('We’re down. Wheel brakes only.','braking')
const climb=tower('Two Charlie Delta, Mayday acknowledged. Maintain runway heading. Climb to five hundred feet.','climb')
const failure=right=>pilot('Mayday, Arc Two Charlie Delta. '+(right?'Right':'Left')+' engine failure after takeoff.',right?'right':'left')

export function approach35(a={rwy:'18',hdg:179}){
  const runway=sayRunway(a),track=direction(a),sample=a.rwy==='18'
  const intent=pilot('Gliding straight in, runway '+runway+'. Unable to maintain altitude.',sample?'glide':null)
  const steer=tower('Continue heading '+track+'. Cleared to land, runway '+runway+'.',sample&&a.hdg===179?'steer':null)
  const readback=pilot('Cleared to land, '+runway+'. Two Charlie Delta.',sample?'readback':null)
  return [distress,intent,ack,steer,priority,readback]
}
export function departure35(a={rwy:'16R',hdg:168}){
  const runway=sayRunway(a)
  const departure=a.rwy==='16R'?[line36('sydney'),line36('sydneyAck')]:
    [tower('Arc Two Charlie Delta, runway '+runway+', cleared for takeoff.'),
     pilot('Cleared for takeoff, '+runway+'. Two Charlie Delta.')]
  return [...departure,failure(false),climb,line36('engineAck')]
}

// The airborne exchange has less time than the briefing. Do not wait for a
// wheel position before acknowledging distress. Never coach level flight
// with both engines silent. A no-contact arrival cannot trigger a rescue call.
export function distressSequence(c){
  const id=c.sortie?.id
  if(id==='glide'){
    const [call,,reply,steer,all,confirm]=approach35(c.a)
    const air=[['mayday',call],['ack',reply],['steer',steer],['priority',all],['readback',confirm]]
    return (f,seen)=>{
      if(f.done)return
      if(f.ground){
        if(!seen.has('ground'))return ['ground',arrival]
        if(f.brakePressure>.12&&!seen.has('braking'))return ['braking',brakes]
        return
      }
      if(f.contact||f.h<78)return
      const next=air.find(([key])=>!seen.has(key))
      if(next?.[0]==='readback'&&!seen.has('steer'))return
      return next
    }
  }
  if(id==='engine')return (f,seen)=>{
    if(f.done||f.rejectAt32!=null||f.engineAt32==null||f.rolling||f.ground)return
    if(!seen.has('failedEngine'))return ['failedEngine',failure(f.rightOut32),true]
    if(!seen.has('climb35')&&f.h<150)return ['climb35',climb]
  }
}

// Each optional readback follows an observed event. Urgent actions and
// warnings interrupt the exchange, including in surprise check flights.
export function reply35(c,f,event,seen){
  if(!event||!c.a?.rwy||f.contact||f.ground||f.h<45)return event
  const [key]=event
  if(!seen.has(key))return event
  const reply={
    locked:'gearLand',hydraulics:'hydraulicLand',armed:'hydraulicLand',
    wet:'wetAck',half:'flapPlan',traffic:'trafficAck',touchAndGo:'touchAck',marker:'low',
    boat:'boatSight',mapping:'mapAck',cleared:'turnPlan',speed:'report',stable:'energyC'
  }[key]
  if(!reply || seen.has(reply))return event
  return [reply,line36(reply)]
}
