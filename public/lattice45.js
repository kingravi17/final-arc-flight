import {bounds44} from './twin44.js'
// Sample the same lattice as the airport patch or the moving outer terrain.
// Coordinates here and in the physics index are right/forward metres.
export function surface45(m,corners,outer,route=false){
 const task=surfaceSteps52(m,corners,outer,route)
 for(;;){const r=task.next();if(r.done)return r.value}
}
export function* surfaceSteps52(m,corners,outer,route=false){
 const step=outer?192:route?96:32
 const [x,z,X,Z]=bounds44(corners)
 const i=Math.floor(x/step)-1,j=Math.floor(z/step)-1
 const w=Math.ceil(X/step)-i+2,d=Math.ceil(Z/step)-j+2
 const y=new Float32Array(w*d)
 for(let b=0;b<d;b++){
   for(let a=0;a<w;a++)y[a+b*w]=m.altitude((a+i)*step,(b+j)*step)
   if(b%2)yield
 }
 return {step,i,j,w,d,y,outer}
}
