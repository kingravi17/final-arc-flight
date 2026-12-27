(() => {
   const send=window.fetch.bind(window)
   window.fetch=(resource,init)=>{
     const path=new URL(resource instanceof Request?resource.url:resource,document.baseURI)
     if(path.origin===location.origin&&/^\/api(?:\/|$)/.test(path.pathname))
       return Promise.resolve(new Response('{}',{status:503}))
     return send(resource,init)
   }
 })()