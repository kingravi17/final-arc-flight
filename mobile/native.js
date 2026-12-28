// Installed builds use the local game. Only score/log requests go to the cloud.
(() => {
  'use strict'
  const origin = '__HOST__'
  const fetchWeb = window.fetch.bind(window)
  window.fetch = function(resource,init) {
    const url = new URL(resource instanceof Request ? resource.url : resource,document.baseURI)
    const here = new URL(document.baseURI)
    if (url.host === here.host && url.protocol === here.protocol && /^\/api(?:\/|$)/.test(url.pathname)) {
      const dst=origin+url.pathname+url.search
      const req=resource instanceof Request ? new Request(dst,resource) : dst
      return fetchWeb(req,{...init,mode:'cors',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'})
    }
    return fetchWeb(resource,init)
  }
  function post(type,value) {
    const body=JSON.stringify({type,value})
    if (window.FinalArcHost) window.FinalArcHost.post(body)
    else if(window.webkit?.messageHandlers?.finalarc) window.webkit.messageHandlers.finalarc.postMessage(body)
    else throw Error('Native host unavailable')
  }
  const set=(name,fn)=>{try{ Object.defineProperty(navigator,name,{value:fn,configurable:true}) }catch{}}
  set('share',async ({text})=>post('text',String(text||'').slice(0,4096)))
  set('vibrate',pattern=>{
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      post('haptic',Array.isArray(pattern)?'warning':pattern>=200?'crash':'touchdown')
    return true
  })
  const click=HTMLAnchorElement.prototype.click
  HTMLAnchorElement.prototype.click=function() {
    if (this.download && this.href.startsWith('data:image/png;base64,')) {
      post('card',this.href.split(',')[1])
    } else if(this.download && this.href.startsWith('blob:')) {
      const blobURL=this.href
      fetchWeb(blobURL).then(r=>r.text()).then(json=>{
        if (json.length>5_000_000) throw Error('Export is too large')
        JSON.parse(json)
        post('log',json)
      }).catch(()=>alert('Flight data could not be shared. Please try fewer flights.'))
    } else click.call(this)
  }
  document.addEventListener('click',event=>{
    const link=event.target.closest?.('a')
    if(!link)return
    const url=new URL(link.href,document.baseURI)
    if(url.host===location.host && url.protocol===location.protocol){
      link.removeAttribute('target')
      return
    }
    if (url.protocol==='https:'||url.protocol==='mailto:') {
      event.preventDefault()
      post('external',url.href)
    }
  },true)
  const routes=['carrier','crosswind','storm','wave','drop','turn','scan','glide','energy','qualify','emergency','gear','engine','brakes','flaps','reserve','reject','tower']
  window.arcMission=code=>{
    if(!routes.includes(code))return false
    const active=document.querySelector('#game:not([hidden])')
    if(active){
      window.dispatchEvent(new Event('blur'))
      alert('Finish or exit the current flight before opening a different mission.')
      return false
    }
    if(document.querySelector('dialog[open]')){
      alert('Close the current panel before opening a different mission.')
      return false
    }
    if(window.arcBrief)return window.arcBrief(code)
    location.replace('/#'+code)
    return true
  }
  window.arcBack=()=>{
    const dialog=document.querySelector('dialog[open]')
    if (dialog) { dialog.close(); return true }
    for(const id of ['closeReview','resume','pause','home']) {
      const button=document.getElementById(id)
      if(button?.getClientRects().length && (id!=='home'||document.getElementById('play')===null)){
        button.click()
        return true
      }
    }
    return false
  }
})()
