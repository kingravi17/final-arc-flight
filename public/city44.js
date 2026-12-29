import ports from './ports.js'
import {centres45 as centres} from './metro45.js'
const $=id=>document.getElementById(id)
const selected=new URLSearchParams(location.search).get('airport')
const current=ports.find(a=>a.id===selected)||ports.find(a=>a.id==='HYD')
for(const a of ports.slice().sort((a,b)=>a.city.localeCompare(b.city)))
  $('airport').add(new Option(a.city+' · '+a.id,a.id,false,a===current))
let map,airport=current,view='town',ticket=0
function label(a){
  $('flyCity').href='index.html#city-'+a.id
  $('back').href='survey44.html?airport='+a.id
  $('title').textContent=a.city+' · '+a.id
  $('osm').hidden=true
}
label(current)
const tip='Tap a building for its model height. Drag to pan. Heights and coverage vary by area.'
function town(a){
  const [lat,lon]=centres[a.id]
  return [lon,lat]
}
async function move(key){
  view=key
  const t=++ticket
  $('note').textContent='Loading map…'
  $('osm').hidden=true
  const target=town(airport), field=key==='field'
  if(field){
    const {default:s}=await import('./site-'+airport.id+'.js')
    if(t!==ticket)return
    const dz=airport.len*.47/111319.4908
    target[0]=s.lon+dz*Math.sin(s.ang)/Math.cos(s.lat*Math.PI/180)
    target[1]=s.lat+dz*Math.cos(s.ang)
  }
  map.jumpTo({center:target,zoom:field?14.15:15.6,bearing:field?26:-33,pitch:field?49:58})
  $('flat').textContent='Top view'
}
$('airport').onchange=()=>{
  airport=ports.find(a=>a.id===$('airport').value)
  label(airport)
  history.replaceState(null,'','?airport='+airport.id)
  if(map)move(view)
}
const extrusion=['to-number',['get','render_height'],['get','height'],7]
const base=['to-number',['get','render_min_height'],0]
function style(tiles){
  const from=name=>({id:name,type:'fill',source:'open','source-layer':name})
  const cls=['get','class']
  return {
    version:8,sources:{open:{type:'vector',tiles,minzoom:0,maxzoom:14}},
    light:{anchor:'map',color:'#fff4da',intensity:.52,position:[1.5,202,41]},
    layers:[
      {id:'base',type:'background',paint:{'background-color':'#e5decc'}},
      {...from('landuse'),paint:{'fill-color':['match',cls,
        ['commercial','industrial'],'#d1c9bf','residential','#ded8ca',
        ['cemetery','recreation_ground','grass','park'],'#a1ba8a','farmland','#cdc290','runway','#bfc2bf','#e1d6bc']}},
      {...from('landcover'),paint:{'fill-color':['match',cls,'wood','#658970','grass','#9db581','sand','#edd5a2','farmland','#cabe91','#b0bc96']}},
      {...from('park'),paint:{'fill-color':'#92b787','fill-opacity':.82}},
      {...from('water'),paint:{'fill-color':'#4a8faa'}},
      {...from('waterway'),type:'line',paint:{'line-color':'#4a8faa','line-width':2.2}},
      {...from('aeroway'),filter:['==',['geometry-type'],'Polygon'],paint:{'fill-color':['match',cls,'runway','#6d757a','taxiway','#999d9c','#c1beb5']}},
      {...from('aeroway'),id:'strip',type:'line',filter:['==',['geometry-type'],'LineString'],paint:{'line-color':['match',cls,'runway','#657177','#999d9c'],
        'line-width':['interpolate',['exponential',2],['zoom'],10,1,17,['match',cls,'runway',70,26]]}},
      {...from('transportation'),type:'line',paint:{'line-color':['match',cls,['motorway','trunk','primary'],'#e4b77a','rail','#9a9c92','#f8f5ed'],
        'line-width':['interpolate',['exponential',2],['zoom'],10,.5,17,['match',cls,['motorway','trunk','primary'],23,'secondary',16,'minor',9,4]]}},
      {...from('building'),type:'fill-extrusion',minzoom:13,paint:{
        'fill-extrusion-height':['max',extrusion,base],
        'fill-extrusion-base':base,
        'fill-extrusion-color':['interpolate',['linear'],extrusion,0,'#eee7d9',18,'#e1dace',50,'#b9d2cf',130,'#7dabae',300,'#426977'],
        'fill-extrusion-opacity':.99,'fill-extrusion-vertical-gradient':true}},
    ]
  }
}
async function open(){
  $('start').disabled=true
  $('note').textContent='Connecting to OpenFreeMap…'
  try{
    const [lib,response]=await Promise.all([import('./maplibre-gl.mjs'),
      fetch('https://tiles.openfreemap.org/planet',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)})])
    if(!response.ok)throw Error('Tile index unavailable')
    const url=(await response.json()).tiles[0]
    if(!/^https:\/\/tiles\.openfreemap\.org\/planet\/\d{8}_\d{6}_pt\/\{z\}\/\{x\}\/\{y\}\.pbf$/.test(url))throw Error('Tile source changed')
    lib.setWorkerCount(2)
    map=new lib.Map({container:'map',style:style([url]),center:town(airport),
      zoom:15.6,maxZoom:19,minZoom:11.5,pitch:58,maxPitch:72,bearing:-33,
      maxTileCacheSize:55,pixelRatio:Math.min(devicePixelRatio,1.65),attributionControl:false,
      transformRequest:url=>({url,credentials:'omit',referrerPolicy:'no-referrer'})})
    map.addControl(new lib.NavigationControl({visualizePitch:true}),'top-right')
    let failed=false
    map.on('error',e=>{failed=true;console.warn(e.error?.message);$('note').textContent='Some map tiles could not load. The local airport survey remains available.'})
    map.on('movestart',()=>{failed=false;$('osm').hidden=true})
    map.on('idle',()=>{
      if(!failed&&$('osm').hidden)$('note').textContent=map.getZoom()<13?'Zoom closer to see buildings.':tip
      $('map').dataset.ready=failed?'partial':'yes'
    })
    map.on('click',e=>{
      const hit=map.queryRenderedFeatures(e.point,{layers:['building']})[0]
      const {lat,lng}=e.lngLat
      const height=hit?.properties?.render_height??hit?.properties?.height
      const where=lat.toFixed(5)+', '+lng.toFixed(5)
      $('note').textContent=hit?where+' · '+(Number(height)>0?Math.round(height)+' m model height':'Default model height')+'. Heights can be estimates.':where+' · No mapped building selected.'
      $('osm').href='https://www.openstreetmap.org/#map=19/'+lat.toFixed(6)+'/'+lng.toFixed(6)
      $('osm').hidden=false
    })
    $('start').hidden=true
    $('tools').hidden=false
    $('town').onclick=()=>move('town')
    $('field').onclick=()=>move('field')
    $('flat').onclick=()=>{
      const flat=map.getPitch()>5
      map.easeTo({pitch:flat?0:58,bearing:flat?0:-33,duration:350})
      $('flat').textContent=flat?'3D view':'Top view'
    }
  }catch(e){
    map?.remove();map=null
    $('note').textContent='Online map unavailable. Check your connection and WebGL support or return to the airport survey.'
    $('start').disabled=false
    console.warn(e.message)
  }
}
$('start').onclick=open
