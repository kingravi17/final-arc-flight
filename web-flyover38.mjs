// Only verified MP4 and WebP files go into web/. All other files stay private.
// node web-flyover38.mjs [C:/ArcLive/daily/flyovers] [YYYY-MM-DD or YYYY-MM-DD-AIRPORT]
import {readdirSync,renameSync,writeFileSync,lstatSync,unlinkSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
import {digest,readLocal,privateOutput,ffmpegPath,validateMission,defaultOutput39,encodeThreads39} from './render39.mjs'

const width=320,height=180,size=width*height
function ff(binary,args){
 const result=spawnSync(binary,['-nostdin','-hide_banner','-nostats','-xerror','-filter_threads','1','-y',...args],{
  windowsHide:true,timeout:90000,maxBuffer:64*1024*1024
 })
 if(result.error)throw result.error
 if(result.status!==0)throw Error('FFmpeg failed: '+result.stderr.toString().slice(-420))
 return result
}
// Analyse decoded luma above the titles. A changing overlay on a blank scene
// must not count as camera movement. Use both adjacent and quarter-second deltas.
export function checkFrames(data,frames,fps){
 assert.equal(data.length,frames*size,'Wrong decoded frame count')
 let lowContrast=255,lowMotion=255,lowInk=Infinity
 const step=Math.max(2,Math.round(fps/4))
 for(let i=0;i<frames;i++){
   const offset=i*size
   let sum=0,sum2=0,count=0,bright=0,delta=0,longDelta=0
   for(let y=6;y<128;y++)for(let x=6;x<314;x++){
     const k=offset+y*width+x,v=data[k]
     sum+=v
     sum2+=v*v
     count++
     if(i)delta+=Math.abs(v-data[k-size])
     if(i>=step)longDelta+=Math.abs(v-data[k-step*size])
   }
   const contrast=Math.sqrt(Math.max(0,sum2/count-(sum/count)**2))
   assert(contrast>=2.0,'Blank scene at frame '+i)
   lowContrast=Math.min(lowContrast,contrast)
   if(i){
     assert(delta/count>.017,'Frozen frame '+i)
     if(i>=step)assert(longDelta/count>.11,'Stalled camera at frame '+i)
     lowMotion=Math.min(lowMotion,delta/count)
   }
   // Measure the central 16 px of the bold 20 px credits at 1/4 scale.
   // The same test runs on the first captured image and both encodes.
   for(let y=172;y<176;y++)for(let x=12;x<130;x++)
     if(data[offset+y*width+x]>128)bright++
   assert(bright>24,'Missing or unreadable attribution at frame '+i+' ('+bright+' bright pixels)')
   lowInk=Math.min(lowInk,bright)
 }
 return {frames,contrastMin:+lowContrast.toFixed(3),motionMin:+lowMotion.toFixed(3),creditPixelsMin:lowInk}
}
export function decodeQA(binary,file,source,poster=false){
 const blob=readLocal(file,poster?2000000:80000000)
 const {stdout,stderr}=ff(binary,['-v','info','-threads','2','-protocol_whitelist','file','-i',file,'-an',
   '-vf','showinfo,scale=320:180:flags=area','-fps_mode','passthrough','-pix_fmt','gray','-f','rawvideo','pipe:1'])
 const logs=stderr.toString(),frames=poster?1:source.frames
 const times=[...logs.matchAll(/\bn:\s*(\d+) pts:\s*(-?\d+) pts_time:([\d.e+-]+).*?\bs:(\d+)x(\d+)/g)]
 assert.equal(times.length,frames,'Decoded frame count mismatch')
 for(const [i,row] of times.entries()){
   assert(+row[1]===i&&+row[4]===(poster?768:source.width)&&+row[5]===(poster?432:source.height),'Unexpected decoded resolution or index')
   if(!poster)assert(Math.abs(+row[3]-i/source.fps)<.0001,'Incorrect frame timestamp')
 }
 if(poster)assert(blob.toString('ascii',8,12)==='WEBP','Invalid poster')
 else{
   const duration=logs.match(/Duration: (\d+):(\d+):([\d.]+)/)
   assert(duration&&+duration[1]===0&&+duration[2]===0&&+duration[3]===10,'Wrong video duration')
   assert(logs.includes('Video: h264')&&logs.includes('frame_rate: '+source.fps+'/1')&&!logs.includes('Audio:'),'Wrong video format or rate')
   assert(blob.indexOf('moov')>0&&blob.indexOf('moov')<blob.indexOf('mdat'),'Missing fast start')
 }
 return {sha256:digest(blob),bytes:blob.length,...checkFrames(stdout,frames,source.fps)}
}
function compress(root,web,file,binary){
 const source=JSON.parse(readLocal(join(root,file),65536))
 const base=file.slice(0,-5)
 assert.equal(base,source.date+'-'+source.airport)
 validateMission(source)
 assert(source.length===10&&source.frames===source.fps*10&&Number.isInteger(source.fps)&&source.fps>=6&&source.fps<=60,'Bad master metadata')
 const input=join(root,base+'.mp4'),output=join(web,base+'.mp4'),poster=join(web,base+'.webp')
 const master=decodeQA(binary,input,source)
 const temp=join(root,base+'-'+process.pid+'.encode')
 const clip=temp+'.mp4',image=temp+'.webp',report=temp+'.json'
 assert(![clip,image,report].some(p=>existsSync(p)),'Temporary output already exists')
 try{
   const run=args=>ff(binary,['-v','error','-threads','2','-protocol_whitelist','file','-i',input,...args])
   run(['-an','-c:v','libx264','-threads',String(encodeThreads39),'-preset',process.platform==='linux'?'fast':'medium','-crf','22','-maxrate','2150k','-bufsize','3800k','-movflags','+faststart','-pix_fmt','yuv420p',clip])
   run(['-ss','0.5','-frames:v','1','-vf','scale=768:432','-quality','84',image])
   const video=decodeQA(binary,clip,source)
   const still=decodeQA(binary,image,source,true)
   assert(video.bytes<25000000,'Web video exceeds upload budget')
   const qa={status:'verified',date:source.date,airport:source.airport,draw:source.draw,stageId:source.stageId,
    credits:source.credits,width:source.width,height:source.height,fps:source.fps,seconds:source.length,master,video,poster:still}
   writeFileSync(report,JSON.stringify(qa,null,2)+'\n',{flag:'wx'})
   renameSync(clip,output)
   renameSync(image,poster)
   renameSync(report,join(root,base+'.qa.json'))
   console.log(base,source.frames+' frames',video.bytes+' bytes')
 }finally{
   for(const p of [clip,image,report])if(existsSync(p))unlinkSync(p)
 }
}
if(import.meta.main){
 const root=privateOutput(process.argv[2]||defaultOutput39)
 const web=privateOutput(join(root,'web'))
 assert(!lstatSync(web).isSymbolicLink(),'Web folder cannot be a symlink')
 const files=readdirSync(root).filter(v=>/^20\d\d-\d\d-\d\d-[A-Z]{3}\.json$/.test(v)&&v.startsWith(process.argv[3]||''))
 assert.ok(files.length,'No complete masters found')
 const binary=ffmpegPath()
 for(const file of files)compress(root,web,file,binary)
}
