import { readFileSync } from 'node:fs'

const {role,brief,market,desk,memory,graph,findings}=JSON.parse(readFileSync('input.json'))
const {symbol,points,window,drawdown,trades,fees}=market
const last=points.at(-1)
const pct=x=>(x*100).toFixed(2)+'%'
const perf=`${symbol} / ${window}-day trend, ${points[0].date} to ${last.date}: ${pct(last.equity/10000-1)} vs buy & hold ${pct(last.benchmark/10000-1)}. Max drawdown ${pct(drawdown)}. ${trades.length} fills; $${fees.toFixed(2)} costs.`
const signal=desk.signals.find(s=>s.startsWith(symbol+' '))||'No matching signal.'
const scope=`${brief}\n\nHistorical scenario only. ${perf}`
const reports={
  Research:`${scope}\n\nDesk archive ${desk.date||'unavailable'}: ${signal}\nDo not extrapolate an archived signal. Re-check its catalyst against new data.`,
  Strategy:`${scope}\n\nAt last close: ${market.held?'invested':'cash'}. Compare on a new holdout period before selecting a window. Latest fills:\n${trades.slice(-4).map(t=>`${t.date} ${t.side} at $${t.close.toFixed(2)}`).join('\n')}`,
  Editorial:`Draft / The ${symbol} trend test\n\n${scope}\n\n${last.equity>last.benchmark?'The rule finished ahead in this sample.':'A passive holding finished at least as high.'} Results include 5 bps per fill but exclude taxes. Would the difference survive another year?`,
  Product:`Experiment / ${symbol} weekly monitor\n\n${scope}\n\nTest a paid email comparing drawdowns to the benchmark. Interview 10 ${symbol} readers; stop if fewer than 3 request a second issue. At $9 per month and $45 fixed cost, break-even is 5 subscribers before fees and labor.`,
  Risk:`${scope}\n\n${drawdown>.1?'Flag: peak drawdown exceeded 10%.':'Drawdown within 10% in sample only.'} ${last.equity<=last.benchmark?'No excess return.':''} ${findings.length} upstream reports reviewed for availability. No live action. Validate on unseen data.`
}
console.log(`${reports[role]}\n\nGraphify references: ${graph.join('; ')}\nRelated memory: ${memory.map(m=>`[[${m.name}]]`).join(' ')||'None yet'}`)
