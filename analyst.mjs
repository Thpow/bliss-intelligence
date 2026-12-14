import { readFileSync } from 'node:fs'

const {role,brief,market,desk,memory,graph,findings}=JSON.parse(readFileSync('input.json'))
const {symbol,points,window,drawdown,trades,fees}=market
const last=points.at(-1)
const pct=x=>(x*100).toFixed(2)+'%'
const perf=`${symbol} / ${window}-day trend, ${points[0].date} to ${last.date}: ${pct(last.equity/10000-1)} vs buy & hold ${pct(last.benchmark/10000-1)}. Max drawdown ${pct(drawdown)}. ${trades.length} fills; $${fees.toFixed(2)} costs.`
const signal=desk.signals.find(s=>s.startsWith(symbol+' '))||'No matching signal.'
const scope=`${brief}\n\nHistorical scenario only. ${perf}`
const reports={
  Research:`${scope}\n\nDesk archive ${desk.date||'unavailable'}: ${signal}\nDo not extrapolate an archived signal. Verify its catalyst against fresh data before use.`,
  Strategy:`${scope}\n\nAt last close: ${market.held?'invested':'cash'}. Compare on a new holdout period before selecting a window. Latest fills:\n${trades.slice(-4).map(t=>`${t.date} ${t.side} at $${t.close.toFixed(2)}`).join('\n')}`,
  Editorial:`Draft / The ${symbol} trend test\n\n${scope}\n\n${last.equity>last.benchmark?'The rule finished ahead in this sample.':'A passive holding finished at least as high.'} Results include 5 bps per fill but exclude taxes. Would the difference survive another year?`,
  Product:`Experiment / ${symbol} weekly monitor\n\n${scope}\n\nTest a paid email comparing drawdowns to the benchmark. Interview 10 ${symbol} readers; stop if fewer than 3 request a second issue. At $9 per month and $45 fixed cost, break-even is 5 subscribers before fees and labor.`,
  Builder:`Build plan / ${brief}\n\n${scope}\n\nFiles: define the smallest interface, implementation and regression-test files before editing. Interface: local-first, explicit inputs and outputs, no live authority. Verification: run the narrow test, inspect the resulting artifact, then stop if evidence or ownership is missing. Risk: scope creep; no live action.`,
  Distribution:`Distribution experiment / ${brief}\n\n${scope}\n\nAudience: one narrow operator segment. Message: evidence first, no return promise. Metric: qualified replies per 20 outreach attempts. Next test one channel for one week. Stop if fewer than 10% respond or evidence contradicts the claim.`,
  Ops:`Operating checklist / ${brief}\n\n${scope}\n\nInterface: owner, inputs, outputs, restart path and rollback. Verification: one-command startup plus stale-heartbeat check. Risk: missing runtime evidence; keep autonomy off and stop on contradictory ledger state.`,
  Ledger:`Ledger review / ${brief}\n\n${scope}\n\nEvidence: revenue, cost, net, provider spend and break-even must reconcile to the ledger. Verification: compare cents against source rows before any budget change. Risk: unattributed cost or stale input; stop spending until resolved.`,
  Risk:`${scope}\n\n${drawdown>.1?'Flag: peak drawdown exceeded 10%.':'Drawdown within 10% in sample only.'} ${last.equity<=last.benchmark?'No excess return.':''} ${findings.length} upstream reports reviewed for availability. No live action. Validate on unseen data.`
}
console.log(`${reports[role]}\n\nGraphify references: ${graph.join('; ')}\nRelated memory: ${memory.map(m=>`[[${m.name}]]`).join(' ')||'None yet'}`)
