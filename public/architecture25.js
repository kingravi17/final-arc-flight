import plans from './forms25.js'
import {parcelKey} from './district23.js'

// An airport has 48 independently selected three-wing plan drawings.
// Use a deterministic spatial index. Each building checks earlier neighbours,
// without adding an O(n²) pass or work during camera movement.
export function urbanPlanner(kit) {
  const map = new Map(), pitch=120, used=new Uint32Array(3)
  const xy=(x,z)=>x*65536+z
  return (item,profile)=>{
    const [x,z,,w,h,d]=item
    if(!plans[kit.id]||item.civic||item.crown||item.annex||item.podium||
       profile===35||Math.min(d,w)<5.2||h<4.5) return -1
    const key=parcelKey(x,z,kit.seed^0x650bb)
    // Keep historic landmarks and some simpler buildings for contrast.
    const bx=Math.floor(x/pitch),bz=Math.floor(z/pitch)
    const group=h<15?0:h<39?1:2
    let repeated=false, crowded=0
    for(let m=bx-1;m<=bx+1;m++)for(let n=bz-1;n<=bz+1;n++){
      const near=map.get(xy(m,n))
      if(!near)continue
      for(const p of near){
        const dx=p.x-x,dz=p.z-z,sq=dx*dx+dz*dz
        if(sq>pitch*pitch) continue
        if(p.chosen<0&&p.profile===profile)repeated=true
        if(p.band===group&&p.chosen>=0)crowded|=1<<p.chosen
      }
    }
    let chosen=-1
    if(repeated||(key&255)<(group===2?197:group===1?141:116)){
      const stride=((key>>>19)&15)|1
      chosen=(key>>>10)&15
      // Spread model selection across the whole kit, even at sparse airports.
      const exclude = (crowded|used[group])===65535 ? crowded : crowded|used[group]
      if(exclude!==65535)for(let i=0;i<16&&((1<<chosen)&exclude);i++)chosen=(chosen+stride)&15
      used[group]|=1<<chosen
      if(used[group]===65535)used[group]=0
    }
    const cell=xy(bx,bz)
    if(!map.has(cell))map.set(cell,[])
    map.get(cell).push({x,z,band:group,chosen,profile})
    return chosen<0?-1:group*16+chosen
  }
}

export function kitShape(kit,slot,building,merge) {
  const band=slot>>4, plan=plans[kit.id][band][slot%16]
  const parts=[]
  for(const [i,cell] of plan.entries()){
    const [x,z,w,d,h]=cell.slice(0,5).map(n=>n*.001)
    const cap=cell[5]
    // Commercial lobbies, residential slabs and lift cores can face each
    // other on the same plot. Previously 12 out of 16 high-rise plans put
    // reflective blue glass on all three wings, hiding their silhouettes.
    const family=band===2?[
      [1,0,3],[0,3,1],[3,1,0],[1,3,0],
      [0,1,3],[3,0,1],[1,0,1],[0,3,3],
      [3,1,3],[0,0,1],[1,3,1],[3,0,0],
      [0,1,1],[3,3,0],[1,1,0],[0,1,0],
    ][slot%16][i]:((slot+i)%6===2?3:0)
    const prism=(lo,hi,width=w,depth=d,X=x,Z=z,type=family)=>building([[lo,width,depth,X,Z],[hi,width,depth,X,Z],[hi,0,0,X,Z]],type)
    if(band===2 && i===0 && (slot&3)===2){
      // Receding residential terraces. Each plate stays inside its wing.
      const split=.53+((slot>>2)%4)*.056
      parts.push(prism(0,split))
      parts.push(prism(split,.89,w*.79,d*.82,x+w*.09,z-d*.07,0))
      parts.push(prism(.89,1,w*.41,d*.59,x+w*.21,z-d*.135,1))
    } else if(band===2 && i===0 && (slot&3)===3){
      parts.push(prism(0,.88))
      parts.push(prism(.88,1,w*.33,d*.87,x-w*.27,z,3))
    } else if(cap===2 && band<2) {
      const y=h*(band===0?.78:.86)
      parts.push(building([[0,w,d,x,z],[y,w,d,x,z],[h,w*.69,0,x,z]],6))
    } else if(cap===3 && band>0) {
      // Stepped tower with offset penthouse facing a terrace.
      const y=h*(.68+.053*(slot%4))
      parts.push(prism(0,y))
      parts.push(prism(y,h,w*.66,d*.81,x+w*.14,z-d*.066,1))
    } else if(cap===1 && i===0) {
      const y=h*(band===0?.82:.92)
      parts.push(prism(0,y))
      parts.push(prism(y,h,w*.39,d*.55,x-w*.22,z+d*.16,0))
    } else parts.push(prism(0,h))
  }
  const g=merge(parts)
  // Flag multi-wing stock for the bounded, per-instance floor profile.
  const uv=g.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setY(i,uv.getY(i)+32)
  g.name=kit.id+'-parcel-'+slot
  return g
}


// Art direction for individual stock plots in the approach corridors.
// Keys are metre grid addresses relative to the runway, never camera or
// elapsed flight time. These are original designs, not surveyed landmarks.
// The collision envelope, runway clearances and plot orientation stay fixed.
const sites26={
 DEL:{
  '-1315,-1972':['terraces',0xceac85],
  '-1382,-1818':['atrium',0x637f8e],
  '-1274,-1923':['lantern',0x758585],
  '-470,-2276':['rowCourt',0xba7656],
  '-384,-2363':['workshop',0xc4b092],
  '-357,-2362':['sunCourt',0xd8caa7],
 },
 BOM:{
  '-569,-844':['awning',0xb8b9ad],
  '-558,-808':['market',0xcd8251],
  '-532,-762':['steps',0xe7c6a2],
  '910,-1867':['verandahs',0xe4c28e],
  '922,-1890':['lantern',0x46818a],
  '1026,-1900':['sunCourt',0xd8d6c5],
  '894,-1738':['brickPier',0xb46846],
  '833,-1511':['atrium',0x8fabad],
  '967,-1778':['terraces',0xe3d8bb],
  '1496,-1255':['obelisk',0x8d7660],
  '683,-1933':['workshop',0xb69074],
  '648,-1950':['rowCourt',0xd5cba6],
  '1151,-1239':['slant',0xb9c7c4],
  '1490,-1219':['twin',0x638594],
  '1031,-1784':['gallery',0xe4c49a],
 },
 INN:{
  '266,-732':['hayloft',0x93795c],
  '326,-644':['lodge',0xddd1ad],
  '412,-601':['clockRoof',0xe0c196],
  '175,-1478':['farmhouse',0xd5a774],
  '210,-1516':['crossGable',0xe4ddca],
 }
}
export function siteDesign26(id,x,z) {
  return sites26[id]?.[Math.round(x)+','+Math.round(z)]
}

export function siteModel26(name,building,merge) {
  const parts=[]
  // A plan is measured in fractions of its actual road-facing lot.
  const box=(x,z,w,d,lo,hi,f=0)=>parts.push(building(
    [[lo,w,d,x,z],[hi,w,d,x,z],[hi,0,0,x,z]],f))
  const ridge=(x,z,w,d,lo,hi,f=6)=>parts.push(building(
    [[0,w,d,x,z],[lo,w,d,x,z],[hi,w*.93,0,x,z]],f))
  const chamfer=[[-.61,-1],[.61,-1],[1,-.61],[1,.61],[.61,1],[-.61,1],[-1,.61],[-1,-.61]]
  switch(name){
    case 'verandahs': // Stacked shaded balconies and an exposed stair tower
      box(0,0,.98,.95,0,.17,1)
      box(-.08,.01,.69,.73,.17,.83,0)
      box(.326,-.19,.24,.59,.17,1,3)
      for(let i=0;i<8;i++)box(-.08,0,.83,.91,.222+i*.084,.237+i*.084,3)
      box(-.11,-.1,.49,.50,.83,.917,1)
      break
    case 'lantern': // Octagonal office tower, bronze collar, glazed lantern
      parts.push(building([[0,.98],[.165,.98],[.165,.86],[.69,.86],[.85,.67],[.85,0,0]],1,chamfer))
      box(0,0,.75,.75,.68,.716,3)
      box(0,0,.43,.43,.85,.969,0)
      box(0,0,.18,.18,.969,1,1)
      break
    case 'sunCourt':
      box(-.314,0,.36,.97,0,.68)
      box(.142,.247,.67,.49,0,1,3)
      box(.283,-.17,.39,.61,0,.42,1)
      break
    case 'brickPier':
      box(-.11,0,.71,.94,0,.73,3)
      box(.259,-.13,.35,.68,0,1,0)
      for(const x of [-.38,-.13,.12])box(x,0,.066,.99,0,.78,0)
      break
    case 'atrium':
      box(-.37,-.02,.25,.89,0,1,0)
      box(.347,0,.27,.95,0,.82,3)
      box(0,.17,.52,.47,0,.46,1)
      box(.025,0,.66,.34,.719,.794,1)
      break
    case 'terraces':
      for(let i=0;i<5;i++)box(.038*i,-.057*i,.98-.104*i,.96-.142*i,i*.2,(i+1)*.2,i%2?3:0)
      box(-.292,.087,.329,.42,0,.54,1)
      break
    case 'obelisk':
      parts.push(building([[0,.94],[.2,.94],[.2,.77],[.78,.66],[.96,.32],[1,0,0]],1,chamfer))
      for(const x of [-.258,.258])box(x,0,.079,.72,0,.796,3)
      break
    case 'workshop':
      ridge(-.18,0,.63,.94,.71,1)
      box(.256,.112,.41,.67,0,.534,1)
      break
    case 'rowCourt':
      box(0,.204,.95,.58,0,.78)
      box(-.22,-.152,.49,.595,0,1,3)
      box(.218,-.238,.454,.49,0,.32,1)
      break
    case 'slant':
      parts.push(building([[0,.94,.96],[.62,.94,.96],[.965,.16,.96,.383,0],[.965,0,0,.383,0]],1))
      box(.361,-.31,.167,.28,0,1,3)
      break
    case 'twin':
      box(0,0,.96,.94,0,.186,0)
      box(-.279,.037,.402,.79,.186,.817,1)
      box(.225,-.069,.415,.832,.186,1,1)
      box(.018,0,.42,.57,.36,.58,3)
      break
    case 'gallery':
      box(-.14,0,.711,.81,0,.926,0)
      box(.287,.155,.36,.63,0,1,1)
      for(let i=1;i<=5;i++)box(-.077,0,.832,.956,.157*i,.157*i+.037,3)
      break
    case 'awning':
      box(-.119,0,.74,.88,0,.76,1)
      box(.309,.117,.297,.7,0,1,0)
      box(-.072,0,.837,.97,.66,.719,3)
      break
    case 'market':
      ridge(0,.25,.98,.47,.48,.813)
      ridge(-.082,-.222,.774,.48,.677,1)
      box(.387,-.192,.178,.49,0,.37,3)
      break
    case 'steps':
      box(0,0,.965,.948,0,.47,0)
      box(-.141,.061,.682,.752,.47,.798,3)
      box(-.267,.18,.332,.482,.798,1,0)
      break
    case 'hayloft':
      ridge(-.13,0,.711,.938,.448,1)
      box(.312,.007,.31,.968,0,.316,3)
      break
    case 'lodge':
      ridge(0,0,.94,.94,.796,1)
      for(const p of [.32,.575])box(0,0,.994,.992,p,p+.044,3)
      break
    case 'clockRoof':
      ridge(0,.18,.972,.588,.407,.722)
      box(-.223,-.238,.348,.404,0,.79,3)
      parts.push(building([[.79,.407,.453,-.223,-.238],[1,0,0,-.223,-.238]],6))
      break
    case 'farmhouse':
      ridge(0,.071,.976,.83,.583,1)
      box(-.123,-.355,.709,.263,0,.405,3)
      box(.257,.224,.112,.145,.69,.962,0)
      break
    case 'crossGable':
      ridge(0,.174,.962,.61,.677,1)
      parts.push(building([[0,.526,.684,.127,-.147],[.51,.526,.684,.127,-.147],[.816,0,.657,.127,-.147]],6))
      box(-.285,-.265,.342,.438,0,.455,3)
      break
    default: throw new Error('Unknown plot '+name)
  }
  const g=merge(parts)
  g.name='court26-'+name
  return g
}
