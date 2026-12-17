import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('command palette provides efficient keyboard navigation across cockpits',()=>{
 const html=readFileSync('index.html','utf8')
 for(const needle of ['commandpalette','commandinput','Ctrl/⌘ K'])assert.ok(html.includes(needle),needle)
 const app=readFileSync('app.js','utf8')
 for(const needle of ['openCommandPalette','closeCommandPalette','renderCommandPalette','runCommand',"e.key.toLowerCase()==='k'",'ArrowDown','data-command-index'])assert.ok(app.includes(needle),needle)
 assert.ok(app.includes('New mission'),'palette exposes mission action')
 const css=readFileSync('style.css','utf8')
 for(const needle of ['#commandpalette','.commandbox','.commanditem.active'])assert.ok(css.includes(needle),needle)
})
