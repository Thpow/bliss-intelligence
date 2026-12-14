import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createTeam} from './team.mjs'

const event={user:'U1',channel:'C1',ts:'123.45',text:'<@B1> run research,risk: Test the strategy'}
function setup(){
  const sent=[],runs=[],threads={},jobs=[]
  const client=createTeam({user:'U1',channel:'C1',bot:'B1',threads,save(){},
    post:async(root,text)=>sent.push({root,text}),
    desk:async(path,data)=>{
      if(path==='jobs')return {jobs,symbol:'SPY'}
      if(data)runs.push(data)
      return {batch:'batch'+runs.length}
    }})
  return {...client,sent,runs,jobs}
}
test('ignore bots, non-operators, other channels and other bots’ mentions',async()=>{
  const s=setup()
  for(const patch of [{user:'U2'},{bot_id:'B2'},{channel:'C2'},{text:'<@B2> status'}])await s.handle({...event,...patch})
  assert.equal(s.sent.length+s.runs.length,0)
})
test('threaded delivery, replay protection, unrelated jobs and follow-up handoff',async()=>{
  const s=setup()
  await s.handle(event)
  await s.handle(event)
  assert.equal(s.runs.length,1)
  assert.deepEqual(s.runs[0].team,['Research','Risk'])
  s.jobs.push({id:'1',batch:'batch1',role:'Research',symbol:'SPY',status:'complete',output:'Report'},
    {id:'2',batch:'another',status:'complete',output:'private'})
  await s.flush()
  await s.flush()
  assert.equal(s.sent.length,2)
  assert.equal(s.sent[1].root,event.ts)
  assert.match(s.sent[1].text,/Research.*\nReport/)
  await s.handle({...event,ts:'127.34',thread_ts:event.ts,text:'<@B1> ask editorial: Draft a brief'})
  assert.equal(s.runs[1].parent,'batch1')
  assert.deepEqual(s.runs[1].team,['Editorial'])
})

test('approval decisions are gated through the desk and approvals flush into a thread',async()=>{
  const decisions=[],approval={
    id:'ap-0123456789',kind:'live-order',title:'Test live order',detail:'human gate fixture',expiresAt:'2026-12-14T12:30:00.000Z',status:'pending',decision:null
  }
  const sent=[]
  const client=createTeam({user:'U1',channel:'C1',bot:'B1',threads:{},save(){},
    post:async(root,text)=>({ts:'root'+sent.push({root,text})}),
    desk:async(path,data)=>{
      if(path==='jobs')return {jobs:[],symbol:'SPY'}
      if(path==='approvals')return {approvals:[approval]}
      if(path==='approvals/decide'){decisions.push(data);approval.status=data.decision;approval.decision={operator:data.operator,corpusEntryId:'abc123'};return {ok:true}}
      return {batch:'batch'}
    }})
  await client.handle({...event,text:'<@B1> approve ap-0123456789: verified'})
  assert.equal(decisions.length,1)
  assert.equal(decisions[0].decision,'approved')
  assert.equal(decisions[0].operator,'slack:U1')
  assert.match(sent.at(-1).text,/approved; decision sealed/)
  approval.status='pending'
  await client.flush()
  assert.equal(sent.at(-1).text.includes('APPROVAL REQUIRED · ap-0123456789'),true)
})

test('slack mission provider can fall back through the container router',async()=>{
  const s=setup()
  process.env.MERIDIAN_SLACK_PROVIDER='omni'
  try{
    await s.handle({...event,ts:'128.45'})
    assert.equal(s.runs[0].provider,'omni')
  }finally{delete process.env.MERIDIAN_SLACK_PROVIDER}
})
