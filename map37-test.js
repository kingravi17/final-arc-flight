import test from 'node:test'
import assert from 'node:assert/strict'
import ports from './public/ports.js'
import {mapBoards, mapFields, requiredTiles} from './map37.mjs'
import {readFileSync} from 'node:fs'

test('Every airport has a dated, offline, bounded map overlay and matching published source',async()=>{
  const kinds=new Set(['farm','park','wood','water','grass','sand'])
  const covered=new Set()
  let boards=0,info=0,farms=0
  for(const {id} of ports){
    const {default:s}=await import('./public/site-'+id+'.js')
    const {fields37,boards37,source37}=s.osm
    assert.equal(s.id,id)
    assert.match(source37.openfreemap,/^\d{8}_\d{6}_pt$/)
    assert.match(source37.overpass,/^\d{4}-\d{2}-\d{2}$/)
    assert.ok(fields37.length>0&&fields37.length<=80,id)
    assert.ok(boards37.length<=64,id)
    assert.ok(JSON.stringify({fields37,boards37,source37}).length<64000,id)
    const tiles=requiredTiles(s)
    assert.ok(tiles.length>=1&&tiles.length<=24,id)
    assert.equal(new Set(tiles).size,tiles.length)
    for(const [kind,p] of fields37){
      assert.ok(kinds.has(kind),kind)
      if(kind==='farm')farms++
      assert.ok(p.length>=6&&p.length<=160&&p.length%2===0)
      const points=new Set()
      let min=Infinity,max=-Infinity
      for(let i=0;i<p.length;i+=2){
        assert.ok(Number.isInteger(p[i])&&Number.isInteger(p[i+1]))
        points.add(p[i]+','+p[i+1])
        min=Math.min(min,p[i]);max=Math.max(max,p[i])
      }
      assert.equal(points.size,p.length/2)
      assert.ok(min>=85||max<=-85,'runway clear in '+id)
    }
    for(const [x,z,normal,width,kind] of boards37){
      assert.ok(Number.isInteger(x)&&Math.abs(x)>=90&&Math.abs(x)<=3200)
      assert.ok(Number.isInteger(z)&&Math.abs(z)<=5200)
      assert.ok(normal===null||Number.isFinite(normal)&&Math.abs(normal)<=3.142)
      assert.ok(width===null||Number.isFinite(width)&&width>=.5&&width<=30)
      if(kind==='billboard'){boards++;covered.add(id)}
      else {assert.equal(kind,'information');info++}
    }
  }
  assert.ok(boards>0&&info>0&&farms>0)
  assert.ok(covered.size>1&&covered.size<ports.length)
  const credits=readFileSync('public/credits.html','utf8')
  assert.match(credits,/OpenStreetMap contributors/)
  assert.match(credits,/ODbL 1\.0/)
  assert.match(credits,/billboard/)
  assert.match(credits,/site-.*\.js/)
})

test('Board conversion retains real coordinates and orientation and never invents unmapped signs',()=>{
  const s={id:'TEST',lat:0,lon:0,ang:Math.PI/2}
  const raw={id:s.id,rows:[
    [-.002,.001,90,9,'billboard'],
    [-.002,.001,null,null,'information'],
    [0,.004,90,9,'billboard'],
    [1,1,90,9,'billboard'],
    [-.003,.001,null,null,'information']
  ]}
  assert.deepEqual(mapBoards(s,raw),[[223,111,0,9,'billboard'],[334,111,null,null,'information']])
  assert.deepEqual(mapBoards(s,{id:s.id,rows:[]}),[])
  assert.throws(()=>mapBoards(s,{...raw,id:'OTHER'}),/Incorrect board cache/)
  assert.throws(()=>mapFields(s,[],{}),/No cached zoom-13 map tiles/)
})
