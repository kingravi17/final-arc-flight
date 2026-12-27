import test from 'node:test'
import assert from 'node:assert/strict'
import {skyline} from './public/skyline.js'
import ports from './public/ports.js'

const seenSites={
 BOM:[[910,-1867],[922,-1890],[1026,-1900],[894,-1738],[833,-1511],[967,-1778],[1496,-1255],[683,-1933],[648,-1950],[1151,-1239],[1490,-1219],[1031,-1784]],
 INN:[[175,-1478],[210,-1516]]
}
test('Every reported approach plot has a distinct building, checked at day and night with original annex flags',()=>{
  for(const time of ['Day','Night']){
    const profiles=new Set(), shapes=new Set()
    for (const [id,sites] of Object.entries(seenSites)){
      const lots=sites.map(([x,z],i)=>Object.assign([x,z,-2,16,42,22,0,.1],{annex:[175,648,683].includes(x)}))
      skyline({a:ports.find(p=>p.id===id),time},lots,(rows,g,m)=>{
        if(g.type!=='BufferGeometry')return
        assert.match(g.name,/^court26-/)
        assert.equal(rows.length,1)
        const {position,normal}=g.attributes
        for(const x of position.array)assert.ok(Number.isFinite(x)&&Math.abs(x)<=.50001,g.name+' outside lot '+x)
        g.computeBoundingBox()
        assert.ok(g.boundingBox.max.y>=.49999 && g.boundingBox.min.y<=-.49999)
        for(let i=0;i<normal.count;i++)assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.999)
        profiles.add(g.name)
        shapes.add(Array.from(position.array).join(','))
        g.dispose()
        m.dispose()
      })
    }
    assert.equal(profiles.size,14)
    assert.equal(shapes.size,14)
  }
})
test('Same-size stock buildings in all 36 cities never reuse a geometry and paint pair',()=>{
  for(const a of ports){
    const lots=Array.from({length:420},(_,i)=>[i%21*27,Math.floor(i/21)*31-1100,0,14,[9,21,72][i%3],18])
    const paint=new Map()
    let count=0
    skyline({a,time:'Day'},lots,(rows,g,m)=>{
      if(g.type!=='BufferGeometry')return
      if(!paint.has(g))paint.set(g,new Set())
      const used=paint.get(g)
      for(const row of rows){
        assert.ok(!used.has(row[6]),a.id+' reused geometry and paint')
        used.add(row[6]);count++
      }
    })
    assert.equal(count,lots.length)
  }
})
