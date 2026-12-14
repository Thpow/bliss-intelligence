const roles=['Research','Strategy','Editorial','Product','Builder','Distribution','Ops','Ledger','Risk']
const usage='Mention me with "run all: brief", "run research,risk: brief", "steer: instruction", "approvals", "approve ap-xxxxxxxxxx" or "status". In a mission thread, use "ask editorial: question" to pass the last team’s reports to another agent.'

export function createTeam({channel,user,bot,desk,post,threads,save}){
  async function handle(event){
    if(!event||event.channel!==channel||event.user!==user||event.bot_id||event.subtype)return
    const prefix=`<@${bot}>`
    if(!event.text?.startsWith(prefix))return
    const root=event.thread_ts||event.ts
    const reply=text=>post(root,text)
    const text=event.text.slice(prefix.length).trim()
    const previous=threads[root]?.at(-1)
    if(text.toLowerCase()==='status'){
      const {jobs,symbol}=await desk('jobs')
      const known=new Set(Object.values(threads).flat().map(m=>m.batch))
      const selected=previous?jobs.filter(j=>j.batch===previous.batch):jobs.filter(j=>known.has(j.batch)).slice(0,5)
      return reply(`Desk: ${symbol} / local Ollama\n`+(selected.map(j=>`${j.symbol} · ${j.role}: ${j.status}`).join('\n')||'No Slack missions yet.'))
    }
    const steer=text.match(/^steer\s*:\s*([\s\S]{1,1900})$/i)
    if(steer){
      const r=await desk('steer',{text:steer[1],source:'slack'}).catch(()=>null)
      return reply(r?'Steering note filed to the operator mailbox.':'Unable to file the steering note.')
    }
    if(text.toLowerCase()==='approvals'){
      const result=await desk('approvals').catch(()=>null)
      const pending=(result?.approvals||[]).filter(item=>item.status==='pending')
      return reply(pending.map(item=>`${item.id} · ${item.kind} · ${item.title} · expires ${item.expiresAt}`).join('\n')||'No pending approvals.')
    }
    const decisionCommand=text.match(/^(approve|reject)\s+(ap-[0-9a-f]{10})(?:\s*:\s*([\s\S]{0,600}))?$/i)
    if(decisionCommand){
      const decision=decisionCommand[1].toLowerCase()==='approve'?'approved':'rejected'
      const result=await desk('approvals/decide',{id:decisionCommand[2],decision,note:decisionCommand[3]||'',operator:`slack:${event.user}`}).catch(error=>null)
      return reply(result?`${decisionCommand[2]} ${decision}; decision sealed in the corpus.`:`Unable to ${decisionCommand[1].toLowerCase()} ${decisionCommand[2]}. It may be decided, missing or expired.`)
    }
    const match=text.match(/^(run|ask)\s+([a-z, ]+):\s*([\s\S]{1,600})$/i)
    if(!match)return reply(usage)
    const [,command,selection,brief]=match
    const team=selection.trim().toLowerCase()==='all'?roles:selection.split(',').map(r=>roles.find(role=>role.toLowerCase()===r.trim().toLowerCase()))
    if(team.some(r=>!r)||new Set(team).size!==team.length)return reply(usage)
    if(threads[root]?.some(m=>m.ts===event.ts))return
    const ask=command.toLowerCase()==='ask'
    if(ask&&!previous)return reply('Reply inside an existing mission thread to hand off its reports.')
    if(!ask&&event.thread_ts)return reply('Start a new mission at channel level, or use ask in this thread.')
    const result=await desk('run',{team,brief,provider:process.env.MERIDIAN_SLACK_PROVIDER||'ollama',model:process.env.MERIDIAN_SLACK_MODEL||'qwen3.5:9b',eventId:`slack:${channel}:${event.ts}`,parent:ask?previous.batch:undefined})
      .catch(()=>null)
    if(!result)return reply('Unable to confirm the mission. Check the desk queue, prior team completion and selected ticker before retrying.')
    const mission={batch:result.batch,ts:event.ts,sent:[]}
    threads[root]??=[]
    threads[root].push(mission)
    save()
    await reply(`Queued ${team.join(' + ')}${ask?' with the previous team’s findings':''}. Research only; no live orders.`)
  }
  async function flush(){
    const pending=Object.entries(threads).flatMap(([root,list])=>Array.isArray(list)?list.filter(m=>!m.done).map(m=>[root,m]):[])
    const {jobs}=await desk('jobs')
    for(const [root,m] of pending){
      const batch=jobs.filter(j=>j.batch===m.batch).reverse()
      for(const j of batch){
        if(m.sent.includes(j.id)||['queued','waiting','running'].includes(j.status))continue
        const body=j.status==='complete'?j.output.slice(0,2500):'See the local desk for details.'
        await post(root,`${j.role} / ${j.symbol} / ${j.status}\n${body}`)
        m.sent.push(j.id)
        m.done=m.sent.length===batch.length
        save()
        return
      }
    }
    threads._approvals??={root:null,sent:[],decided:[]}
    const approvalData=await desk('approvals').catch(()=>null)
    const approvalItems=approvalData?.approvals||[]
    const pendingApprovals=approvalItems.filter(item=>item.status==='pending'&&!threads._approvals.sent.includes(item.id))
    const decidedApprovals=approvalItems.filter(item=>['approved','rejected'].includes(item.status)&&!threads._approvals.decided.includes(item.id))
    if(pendingApprovals.length||decidedApprovals.length){
      if(!threads._approvals.root){
        const res=await post(undefined,'Approval inbox — live orders, publishes and clamp changes require an unexpired approval. Reply: approve ap-xxxxxxxxxx or reject ap-xxxxxxxxxx.')
        if(res?.ts)threads._approvals.root=res.ts
      }
      if(threads._approvals.root){
        const item=pendingApprovals[0]
        if(item){
          await post(threads._approvals.root,`APPROVAL REQUIRED · ${item.id}\n${item.kind} · ${item.title}\n${item.detail||'No detail.'}\nExpires ${item.expiresAt}. Reply: approve ${item.id} or reject ${item.id}`)
          threads._approvals.sent.push(item.id)
          save()
          return
        }
        const decided=decidedApprovals[0]
        if(decided){
          await post(threads._approvals.root,`${decided.id} ${decided.status} by ${decided.decision?.operator||'operator'} · sealed ${decided.decision?.corpusEntryId?.slice(0,12)||''}`)
          threads._approvals.decided.push(decided.id)
          save()
          return
        }
      }
    }
    threads._pulse??={root:null,sent:[]}
    const next=jobs.find(j=>/^(pulse|sweep):/.test(j.eventId||'')&&j.status==='complete'&&!threads._pulse.sent.includes(j.id))
    if(!next)return
    if(!threads._pulse.root){
      const res=await post(undefined,'Research pulse + revenue sweep feed — automatic missions file reports here.')
      if(!res?.ts)return
      threads._pulse.root=res.ts
    }
    const tag=next.eventId.startsWith('sweep:')?`sweep → ${next.outlet||'outlet'}`:'pulse'
    await post(threads._pulse.root,`${next.role} / ${next.symbol} / ${tag}\n${next.output.slice(0,2000)}`)
    threads._pulse.sent.push(next.id)
    save()
  }
  return {handle,flush}
}
