// Screenshot harness for autonomous UI iteration.
// Usage: node shots.mjs [view ...]   (views: overview atlas outlets agents markets memory)
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'

const base='http://127.0.0.1:4317'
const wanted=process.argv.slice(2)
const views=(wanted.length?wanted:['overview','atlas','outlets','agents','markets','memory'])
mkdirSync('shots',{recursive:true})
const browser=await chromium.launch()
const errors=[]
for(const view of views){
  for(const mobile of [false,true]){
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1600,height:900}})
    page.on('pageerror',e=>errors.push(`[${view}${mobile?'-m':''}] ${e.message}`))
    page.on('console',m=>{if(m.type()==='error')errors.push(`[${view}${mobile?'-m':''}] ${m.text()}`)})
    await page.goto(`${base}/${view==='overview'?'':'#'+view}`,{waitUntil:'networkidle',timeout:30000}).catch(e=>errors.push(`[${view}] goto ${e.message}`))
    await page.waitForTimeout(2500)
    await page.screenshot({path:`shots/${view}${mobile?'-mobile':''}.png`})
    await page.close()
  }
}
await browser.close()
console.log(errors.length?errors.join('\n'):'clean')
