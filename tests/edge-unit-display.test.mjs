import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'

test('edge verdict parser and cockpit preserve native units',()=>{
 const server=readFileSync('server.mjs','utf8')
 const app=readFileSync('app.js','utf8')
 for(const needle of ['oosNetUnit:metrics?.[3]||null','expectancyUnit:metrics?.[5]||null','drawdownUnit:metrics?.[7]||null'])assert.ok(server.includes(needle),needle)
 assert.ok(app.includes('edge.oosNetUnit'))
 assert.ok(app.includes('edge.expectancyUnit'))
 assert.ok(app.includes('edge.drawdownUnit'))
 const body='OOS trades 1467, net -428.71 USD-model, expectancy -0.292236 USD-model/trade, drawdown 988.55 USD-model; stress x'
 const metrics=body.match(/OOS trades ([\d.]+), net (-?[\d.]+)(?: ([^,]+))?, expectancy (-?[\d.]+)(?: ([^,]+))?, drawdown ([\d.]+)(?: ([^,;]+))?/)
 assert.deepEqual(metrics.slice(1,8),['1467','-428.71','USD-model','-0.292236','USD-model/trade','988.55','USD-model'])
})
