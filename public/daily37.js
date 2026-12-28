import {salt38} from './rotation38.js'
import {survey37} from './survey37.js'

// The first edition is frozen through Bangkok. Dates, rather than browser
// locale or a weather feed, select the same published challenge everywhere.
export const first37='2026-12-29'
export function landscape37(a){
  const [water,city,crops,trees,rise,bias]=survey37[a.id]
  const type=rise>=270?'ridge':water>=35?'coast':crops>=25?'fields':
    trees>=45?'forest':city>=30?'urban':'mixed'
  const name={ridge:'Ridge approach',coast:'Water crossing',fields:'Field approach',
    forest:'Woodland approach',urban:'City approach',mixed:'Airport approach'}[type]
  const note={
    ridge:'Terrain rises '+rise+' m above the runway beside the approach. Keep the centreline in view.',
    coast:water+'% of the approach area is water. Use the glide lights to judge your height.',
    fields:'Cropland covers '+crops+'% of the approach area. Pick out the runway threshold beyond the field boundaries.',
    forest:'Tree cover occupies '+trees+'% of the approach area. Use the white aiming marks to judge distance.',
    urban:'Built-up land covers '+city+'% of the approach area. Identify the paired threshold markings before lining up.',
    mixed:'The final crosses a mix of open land and development. Use the approach lights to find the threshold.'
  }[type]
  return {type,name,note,water,city,crops,trees,rise,bias}
}
export function design37(c,salt=salt38(c.date)){
  if(c.date<first37)return c
  const {type,bias,water}=landscape37(c.a)
  const {a,hard,seed}=c
  // Separate the mission seed from the previous rules to reject stale clients.
  // Airport rotation stays fixed, and the other modes use their own seeds.
  let state=Math.imul(seed^salt^0x57b95,0x9e3779b1)>>>0
  const draw=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
  const pick=values=>values[Math.floor(draw()*values.length)]
  const exposed=type==='coast',high=type==='ridge',short=a.len<2450
  const desert=a.type==='desert', winter=[12,1].includes(+c.date.slice(5,7))
  const cross=Math.min(25,(hard?16:0)+Math.floor(draw()*(hard?9:15))+(exposed?3:0))
  const side=Math.abs(bias)>=10?Math.sign(bias):c.side
  const time=pick(hard?['Night','Dusk','Night']:high?['Day','Dusk','Day']:
    type==='urban'?['Day','Night','Dusk','Night']:['Day','Dusk','Night','Day'])
  const wet=draw()<(desert?.05:(hard?.45:.17)+water*.0015) && !(short&&a.elev>3000)
  const vis=(a.id==='DEL'&&winter)?'Fog':desert?pick(['Haze','Haze','Clear']):
    high?pick(['Clear','Clear','Haze']):pick(['Clear','Clear','Haze',hard?'Fog':wet?'Haze':'Clear'])
  const options=short?[1,3,1,0]:high?[0,2,0,1]:exposed?[4,2,0,4]:type==='fields'?[3,2,1,3]:[0,1,2,3]
  const objective=pick(cross>=10?[...options,4]:options.filter(v=>v!==4))
  const extra=Math.max(0,Math.floor((a.elev-2000)/1200))*50
  const target=Math.min(a.len-180,1450+extra+(wet?200:0)+pick([0,100,200,300,400]))
  // Use all three wind and light slots independently of the previous edition.
  return {...c,seed:salt?1000000+salt:seed+370000,side,cross:cross?cross*(draw()<.5?-1:1):0,head:short?(high?5:6+Math.floor(draw()*5)):c.head,
    time,wet,vis,objective,target}
}
