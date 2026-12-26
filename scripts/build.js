import {copyFileSync, readFileSync, mkdirSync, writeFileSync} from 'node:fs'
import {build} from 'esbuild'

const read = file => readFileSync(file,'utf8').replaceAll('\r\n','\n').trim()
const font = readFileSync('node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2','base64')
const headingFont = readFileSync('node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2','base64')
const bundle = await build({
  entryPoints: ['web/app.js'], write: false, bundle: true, minify: true,
  format:'iife', target:'es2022', legalComments:'none', charset:'utf8'
})
const logo = read('web/logo.svg')
const fill = text => text.replace('%%FONT%%',font)
  .replace('<!--CHAI-->',()=>read('web/chai.svg')).replace('<!--LOGO-->',()=>logo)
  .replace('%%FAVICON%%',()=>encodeURIComponent(logo))
const notices = ['fflate','@noble/hashes','@fontsource-variable/dm-sans']
  .map(name=>'## '+name+'\n\n'+read('node_modules/'+name+'/LICENSE')).join('\n\n')
const supportFontLicense = '## @fontsource-variable/fraunces\n\n'+read('node_modules/@fontsource-variable/fraunces/LICENSE')
writeFileSync('THIRD_PARTY.md','# Bundled software and font licenses\n\n'+notices+'\n\n'+supportFontLicense+'\n')
const footer = '\n<!--\n'+read('LICENSE')+'\n\n'+notices.replaceAll('--','—')+'\n-->\n'
mkdirSync('docs',{recursive:true})
const index = fill(read('web/index.html').replace('/*STYLE*/',()=>read('web/style.css'))
  .replace('/*APP*/',()=>bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))) + footer
writeFileSync('docs/index.html',index)
const support = fill(read('web/support.html'))
  .replace('%%SERIF%%',headingFont)
  .replace('<!--SNACKS-->',()=>read('web/snacks.svg'))
mkdirSync('docs/assets',{recursive:true})
copyFileSync('web/assets/qr.png','docs/assets/qr.png')
writeFileSync('docs/support.html',support + footer + '<!--\n'+supportFontLicense.replaceAll('--','—')+'\n-->\n')
// The movable single-file edition uses the embedded support dialog.
const single = index.replace(/<a id="support"[^>]+>/,'<button id="support" data-action="support">')
  .replace('Maggi</a>','Maggi</button>')
writeFileSync('Sparemap-offline.html',single)
