import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'
const root=process.argv[2]
fs.mkdirSync(path.join(root,'listing'),{recursive:true})
const source=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 108 108"><defs><linearGradient id="sky" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#143553"/><stop offset="1" stop-color="#06121f"/></linearGradient></defs><path fill="url(#sky)" d="M0,0 H108 V108 H0Z"/><g transform="translate(-10.8,-10.8) scale(1.2)"><path fill="#ffa659" d="M26,66 L82,26 L62,82 L51,60 Z"/><path fill="#ff783a" d="M82,26 L62,82 L51,60Z"/><path fill="#102942" d="M51,60 L82,26 L54,65Z"/></g></svg>')
await sharp(source).removeAlpha().png().toFile(path.join(root,'ios/FinalArc/Assets.xcassets/AppIcon.appiconset/AppIcon.png'))
await sharp(source).resize(512,512).ensureAlpha().png().toFile(path.join(root,'listing/Play-icon.png'))
