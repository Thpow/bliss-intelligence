import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {appendEntry} from '../corpus/sealed.mjs'
import {updateLivingNoteFile,updateLivingNoteText,verifyLivingNote} from '../corpus/living.mjs'

function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'bliss-living-'))
 return {dir,cleanup:()=>rmSync(dir,{recursive:true,force:true})}
}

test('living sections regenerate with resolvable citations while human lines survive',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const corpusDir=join(dir,'corpus')
 const first=appendEntry(corpusDir,{body:'SPY regime note: volatility compressed after CPI.',provenance:'human',sourceRefs:['vault/SPY.md']})
 const second=appendEntry(corpusDir,{body:'Pulse found a new agent memory paper.',provenance:'machine',sourceRefs:['pulse:arxiv']})
 const original=[
  '# Living research',
  '',
  'Human thesis must stay verbatim.',
  '',
  '<!-- bliss:generated key="research" query="memory" limit="5" -->',
  'stale generated text',
  '<!-- /bliss:generated -->',
  '',
  'Trailing human line.'
 ].join('\n')
 const updated=updateLivingNoteText(original,[first,second])
 assert.match(updated,/Human thesis must stay verbatim\./)
 assert.match(updated,/Trailing human line\./)
 assert.doesNotMatch(updated,/stale generated text/)
 assert.match(updated,new RegExp(`Pulse found a new agent memory paper\\. \\[entry:${second.id}\\]`))
 assert.doesNotMatch(updated,new RegExp(`SPY regime note.*\\[entry:${first.id}\\]`))
 assert.deepEqual(verifyLivingNote(updated,[first,second]).errors,[])
})

test('generated markers whose attributes span lines still regenerate',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const entry=appendEntry(join(dir,'corpus'),{body:'multiline marker fact'})
 const original=[
  '<!-- bliss:generated',
  '  key="research"',
  '  limit="5"',
  '-->',
  'stale generated text',
  '<!-- /bliss:generated -->'
 ].join('\n')
 const updated=updateLivingNoteText(original,[entry])
 assert.doesNotMatch(updated,/stale generated text/)
 assert.match(updated,new RegExp(`multiline marker fact \\[entry:${entry.id}\\]`))
 assert.deepEqual(verifyLivingNote(updated,[entry]).errors,[])
})

test('new corpus entries are incorporated on regeneration and files update atomically',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const corpusDir=join(dir,'corpus')
 const note=join(dir,'Living.md')
 writeFileSync(note,'# Note\n\n<!-- bliss:generated key="all" limit="10" -->\n<!-- /bliss:generated -->\n\noperator-owned line\n')
 const first=appendEntry(corpusDir,{body:'first fact',provenance:'machine'})
 let result=updateLivingNoteFile(note,[first])
 assert.equal(result.changed,true)
 assert.match(readFileSync(note,'utf8'),new RegExp(`first fact \\[entry:${first.id}\\]`))
 const second=appendEntry(corpusDir,{body:'second fact',provenance:'machine'})
 result=updateLivingNoteFile(note,[first,second])
 const text=readFileSync(note,'utf8')
 assert.equal(result.changed,true)
 assert.match(text,new RegExp(`second fact \\[entry:${second.id}\\]`))
 assert.match(text,/operator-owned line/)
 assert.deepEqual(verifyLivingNote(text,[first,second]).errors,[])
})

test('an unclosed generated section cannot swallow the next section or human text',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const entry=appendEntry(join(dir,'corpus'),{body:'fresh fact'})
 const broken=[
  '<!-- bliss:generated key="broken" -->',
  'stale broken section',
  '',
  'Human text between sections.',
  '',
  '<!-- bliss:generated key="closed" limit="5" -->',
  'stale closed section',
  '<!-- /bliss:generated -->'
 ].join('\n')
 const updated=updateLivingNoteText(broken,[entry])
 assert.match(updated,/Human text between sections\./)
 assert.match(updated,/stale broken section/)
 assert.doesNotMatch(updated,/stale closed section/)
 assert.match(updated,new RegExp(`fresh fact \\[entry:${entry.id}\\]`))
})

test('an unfinished opener cannot borrow an unrelated comment ending',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const entry=appendEntry(join(dir,'corpus'),{body:'fresh fact'})
 const broken=[
  '<!-- bliss:generated key="broken"',
  'operator text that must survive',
  '<!-- unrelated comment -->',
  'more operator text',
  '<!-- /bliss:generated -->'
 ].join('\n')
 assert.equal(updateLivingNoteText(broken,[entry]),broken)
})

test('verification rejects missing and unresolved citations',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const entry=appendEntry(join(dir,'corpus'),{body:'fact'})
 const missing='<!-- bliss:generated key="x" -->\n- uncited generated line\n<!-- /bliss:generated -->'
 assert.match(verifyLivingNote(missing,[entry]).errors[0],/lacks an entry citation/)
 const unresolved=`<!-- bliss:generated key="x" -->\n- stale [entry:${'0'.repeat(64)}]\n<!-- /bliss:generated -->`
 assert.match(verifyLivingNote(unresolved,[entry]).errors[0],/unresolved citation/)
})
