import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {DUMMY_SLACK_TOKENS,runtimeServiceReady,slackCredentialMode,slackCredentialModeWithContainerFallback} from '../infra/runtime-evidence.mjs'

const read=(path)=>readFileSync(path,'utf8').replace(/\r\n/g,'\n')
const compose=read('infra/docker-compose.yml')
const dockerfile=read('Dockerfile')
const docs=read('docs/runtime-stack.md')
const entrypoint=read('infra/stack.sh')
const bridge=read('slack/bridge.mjs')

test('runtime stack starts every required service with restart policy',()=>{
 for(const service of ['postgres','wwv-server','underlying-bars','mooney-paper','mooney-recorder','desk-sync','bliss-server','slack-bridge']){
  assert.match(compose,new RegExp(`^  ${service}:`,'m'))
 }
 assert.equal((compose.match(/restart: unless-stopped/g)||[]).length,10)
 assert.match(entrypoint,/up --build -d/)
 assert.match(compose,/networks:\n  runtime-internal:\n  bliss-net:\n  wwv-api:/)
})



test('required runtime services have truthful healthchecks',()=>{
 const sections={
  'wwv-server':compose.slice(compose.indexOf('  wwv-server:'),compose.indexOf('  underlying-bars:')),
  'underlying-bars':compose.slice(compose.indexOf('  underlying-bars:'),compose.indexOf('  mooney-recorder:')),
  'mooney-recorder':compose.slice(compose.indexOf('  mooney-recorder:'),compose.indexOf('  mooney-paper:')),
  'mooney-paper':compose.slice(compose.indexOf('  mooney-paper:'),compose.indexOf('  desk-sync:')),
  'desk-sync':compose.slice(compose.indexOf('  desk-sync:'),compose.indexOf('  bliss-server:')),
  'bliss-server':compose.slice(compose.indexOf('  bliss-server:'),compose.indexOf('  cloudflared:')),
  'cloudflared':compose.slice(compose.indexOf('  cloudflared:'),compose.indexOf('  slack-bridge:')),
  'slack-bridge':compose.slice(compose.indexOf('  slack-bridge:'),compose.indexOf('\nnetworks:')),
 }
 for(const [service,section] of Object.entries(sections))assert.ok(section.includes('healthcheck:'),service)
 assert.match(sections['wwv-server'],/\/healthcheck-wwv\.sh/)
 assert.match(sections['underlying-bars'],/\/healthcheck-underlying-bars\.py/)
 assert.match(sections['underlying-bars'],/start_period: 600s/)
 assert.match(sections['mooney-recorder'],/\/healthcheck-mooney\.py/)
 assert.match(sections['mooney-paper'],/\/healthcheck-mooney\.py/)
 assert.match(sections['slack-bridge'],/slack-bridge-heartbeat\.json/)
 assert.match(sections['slack-bridge'],/start_period: 60s/)
 assert.match(sections['desk-sync'],/healthcheck-desk-sync\.py/)
 assert.match(sections['desk-sync'],/desk_sync\.py/)
 assert.match(sections['desk-sync'],/DESK_SYNC_OUTPUT_ROOT: \/data/)
 assert.match(sections['desk-sync'],/sas-geo-intelligence:\/sas:ro/)
 assert.match(sections['bliss-server'],/SAS_DESK_PRODUCER_MINUTES: \$\{DESK_SYNC_LOOP_MINUTES:-1\}/)
 assert.match(sections['bliss-server'],/PULSE_MS: \$\{PULSE_MS:-1800000\}/)
 assert.match(sections.cloudflared,/cloudflared.*tunnel.*ready/)
 assert.match(compose,/WWV_DISABLE_AI_INTELLIGENCE: "false"/)
 assert.match(compose,/WWV_DISABLE_DESK_LOOP: "false"/)
})

test('slack bridge writes a truthful socket-state heartbeat without claiming delivery validation',()=>{
 assert.match(bridge,/slack-bridge-heartbeat\.json/)
 assert.match(bridge,/lastHeartbeatAt/)
 assert.match(bridge,/socketModeConnected/)
 assert.match(bridge,/writeHeartbeat/)
 assert.match(bridge,/socket\.websocket\?\.isActive\(\)===true/)
 assert.match(bridge,/Slack event delivery is not proven/)
 assert.match(compose,/--require-true=socketModeConnected/)
 assert.doesNotMatch(bridge,/socketModeConnected: true/)
})

test('runtime evidence recovers required compose env in process without persisting secrets',()=>{
 const evidence=read('infra/runtime-evidence.mjs')
 for(const needle of ['recoverRequiredRuntimeEnv','containerEnvValue','bliss-runtime-slack-bridge-1','WWV_PASSWORD','process.env[name]=value'])assert.ok(evidence.includes(needle),needle)
 assert.ok(evidence.includes('without persisting or printing them'))
 assert.ok(!evidence.includes('console.log(process.env)'))
})

test('runtime evidence recovers slack credential mode from the running container without exposing values',()=>{
 assert.equal(slackCredentialModeWithContainerFallback({},DUMMY_SLACK_TOKENS),'dummy-local-orchestration-only')
 assert.equal(slackCredentialModeWithContainerFallback({},{SLACK_BOT_TOKEN:'xoxb-real',SLACK_APP_TOKEN:'xapp-real'}),'operator-credentials')
 assert.equal(slackCredentialModeWithContainerFallback({},{}),'missing-credentials')
 assert.equal(slackCredentialModeWithContainerFallback(DUMMY_SLACK_TOKENS,{}),'dummy-local-orchestration-only')
 const evidence=read('infra/runtime-evidence.mjs')
 assert.match(evidence,/slackBridgeContainerEnv/)
 assert.match(evidence,/slackCredentialModeWithContainerFallback\(process\.env,slackBridgeContainerEnv\(\)\)/)
 assert.doesNotMatch(evidence,/slackBridgeContainerEnv\(\)[\s\S]{0,120}console\.log/)
})

test('runtime evidence scopes dummy slack tokens to orchestration rather than socket auth',()=>{
 const dummy=slackCredentialMode(DUMMY_SLACK_TOKENS)
 assert.equal(dummy,'dummy-local-orchestration-only')
 assert.equal(slackCredentialMode({SLACK_BOT_TOKEN:'xoxb-real',SLACK_APP_TOKEN:'xapp-real'}),'operator-credentials')
 assert.equal(slackCredentialMode({}),'missing-credentials')
 const restarting={present:true,running:false,restarting:true,restartCount:12,healthy:'unhealthy',restartPolicy:'unless-stopped'}
 assert.equal(runtimeServiceReady('slack-bridge',restarting,dummy),true)
 assert.equal(runtimeServiceReady('slack-bridge',restarting,'operator-credentials'),false)
 assert.equal(runtimeServiceReady('bliss-server',restarting,dummy),false)
 const healthy={...restarting,running:true,restarting:false,healthy:'healthy'}
 assert.equal(runtimeServiceReady('bliss-server',healthy,dummy),true)
})

test('json and underlying-bar health probes validate freshness truthfully',()=>{
 const probe=read('infra/healthcheck-json-freshness.mjs')
 assert.match(probe,/maxAgeSeconds/)
 assert.match(probe,/--require-true/)
 const bars=read('infra/healthcheck-underlying-bars.py')
 for(const needle of ['underlying-bars.json','options-spread.json','vertical-spreads.json','spy-rules.json','validJson','UNDERLYING_BARS_LOOP_MINUTES'])assert.ok(bars.includes(needle),needle)
 assert.match(bars,/max\(900\.0, loop_minutes \* 120\.0 \+ 300\.0\)/)
})

test('runtime stack keeps operator interfaces on host loopback',()=>{
 assert.match(compose,/127\.0\.0\.1:\$\{BLISS_PORT:-4317\}:4317/)
 assert.match(compose,/127\.0\.0\.1:\$\{WWV_PORT:-8080\}:8080/)
 assert.doesNotMatch(compose,/^\s+- ["']\d+:\d+["']/m)
})

test('runtime stack shares loop heartbeats from wwv to the slack watchdog',()=>{
 assert.match(compose,/WWV_LOOP_HEARTBEAT_FILE: \/app\/runtime\/loop-heartbeats\.json/)
 assert.match(compose,/wwv-server:[\s\S]*?- bliss-runtime:\/app\/runtime[\s\S]*?slack-bridge:[\s\S]*?- bliss-runtime:\/app\/runtime/)
 assert.match(docs,/Heartbeat watchdog/)
 assert.match(docs,/>5 minute stale heartbeat/)
})

test('bliss can consume the internal wwv api without exposing another host port',()=>{
 assert.match(compose,/wwv-server:[\s\S]*?- wwv-api[\s\S]*?bliss-server:[\s\S]*?- wwv-api/)
 assert.match(compose,/WWV_API_URL: http:\/\/wwv-server:8080/)
 assert.match(compose,/WWV_DATA_SOURCE_PROFILE: on-demand/)
 assert.match(compose,/WWV_ENABLED_SOURCES: \$\{WWV_ENABLED_SOURCES:-earth\.gdelt-global-news-events/)
 assert.match(compose,/earth\.ourairports-airports/)
 assert.match(compose,/earth\.adsb-ladd-aircraft/)
 assert.equal((compose.match(/CROSS_SERVICE_SECRET: \$\{CROSS_SERVICE_SECRET:\?set CROSS_SERVICE_SECRET in the environment\}/g)||[]).length,2)
 assert.match(docs,/Mindstream ingest/)
 assert.match(docs,/quarantine\/Signal\.jsonl/)
 assert.doesNotMatch(compose,/0\.0\.0\.0:\$\{WWV_PORT/)
})

test('slack command startup is not blocked by watchdog paging',()=>{
 assert.match(bridge,/watchdog\.tick\(\)\.catch/)
 assert.doesNotMatch(bridge,/await watchdog\.tick\(\)/)
})

test('runtime stack does not bake secrets or live trading into images',()=>{
 assert.match(dockerfile,/USER meridian/)
 assert.match(readFileSync('.dockerignore','utf8'),/infra\/stack\.env/)
 assert.match(readFileSync('.gitignore','utf8'),/infra\/stack\.env/)
 const envExample=readFileSync('infra/stack.env.example','utf8')
 assert.doesNotMatch(envExample,/PASSWORD=|TOKEN=|SECRET=/)
 assert.match(entrypoint,/Missing required environment variables/)
 assert.match(compose,/mooney paper/)
 assert.doesNotMatch(compose,/mooney live/)
 assert.doesNotMatch(compose,/wwv-local-only/)
 assert.match(compose,/X-Meridian/)
 assert.match(compose,/MERIDIAN_SLACK_PROVIDER:-omni/)
 assert.match(compose,/MERIDIAN_JOB_SECRET_ALLOWLIST: \$\{MERIDIAN_JOB_SECRET_ALLOWLIST:-\}/)
 assert.match(docs,/No live trading autonomy/)
})

test('underlying bars pipeline feeds bliss edge lab evidence read-only',()=>{
 assert.match(compose,/underlying-bars:[\s\S]*?--edge-export[\s\S]*?\/data\/options-spread\.json/)
 assert.match(compose,/underlying-bars:[\s\S]*?--vertical-export[\s\S]*?\/data\/vertical-spreads\.json/)
 assert.match(compose,/underlying-bars:[\s\S]*?--spy-rules-export[\s\S]*?\/data\/spy-rules\.json/)
 assert.match(compose,/underlying-bars-data:\/data/)
 assert.match(compose,/chain-timeseries\.sqlite3:\/seed\/chain-timeseries\.sqlite3:ro/)
 assert.match(compose,/--seed-db/)
 assert.match(compose,/underlying-bars-data:\/edge-data:ro/)
 assert.match(compose,/record-report-interval/)

 assert.match(compose,/mooney-recorder-data:\/mooney-recorder:ro/)
 assert.match(compose,/desk-sync-data:\/sas-desk-output:ro/)
 assert.match(compose,/SAS_DESK_LATEST: \/sas-desk-output\/intelligence\/latest\.md/)
 assert.match(compose,/SAS_ORDERS: \/sas-desk-output\/performance\/orders\.json/)


 assert.match(compose,/underlying-bars-data:/)
 assert.match(docs,/not complete from public bars alone/)
 const coach=readFileSync('coach.mjs','utf8')
 assert.match(coach,/EDGE_LAB_DATA_DIR/)
 assert.match(coach,/existsSync\(external\)\?external:local/)
})

test('pc4 recorder freshness uses the live recorder state before the periodic report',()=>{
 const server=readFileSync('server.mjs','utf8')
 const engines=readFileSync('engines.mjs','utf8')
 assert.match(server,/MOONEY_RECORDER_STATE/)
 assert.match(server,/liveCaptureAt/)
 assert.match(engines,/recorder\.liveCaptureAt\|\|recorder\.latestHeartbeatAt\|\|recorder\.generatedAt/)
})

test('pc3 cockpit receives read-only desk position context',()=>{
 const server=readFileSync('server.mjs','utf8')
 for(const needle of ['readSasDeskSnapshot','openCount','openPnlPct','deskSnapshot:readSasDeskSnapshot()'])assert.ok(server.includes(needle),needle)
})

test('atlas source catalog exposes category coverage truthfully',()=>{
 const server=readFileSync('server.mjs','utf8')
 const app=readFileSync('app.js','utf8')
 const css=readFileSync('style.css','utf8')
 for(const needle of ['categoryTotals','categoryCounts','active++'])assert.ok(server.includes(needle),needle)
 for(const needle of ['sourcecoverage','coveragerow','maxCategory'])assert.ok(app.includes(needle),needle)
 assert.ok(css.includes('.sourcecoverage'))
})

test('strata exposes open desk positions separately from closed round trips',()=>{
 const server=readFileSync('server.mjs','utf8')
 const app=readFileSync('app.js','utf8')
 for(const needle of ['openPositions','report.openBook','label:match[1].trim()'])assert.ok(server.includes(needle),needle)
 for(const needle of ['OPEN BOOK','openbookrow','OPEN ${position.pnlPct'])assert.ok(app.includes(needle),needle)
})


test('strata ledger sync imports mounted sas order truth continuously',()=>{
 const server=readFileSync('server.mjs','utf8')
 const compose=readFileSync('infra/docker-compose.yml','utf8')
 for(const needle of ['syncSasLedger','importSasOrders','SAS_ORDERS','/sas-desk-output/performance/orders.json','setInterval(()=>syncSasLedger(),60e3)'])assert.ok(server.includes(needle),needle)
 assert.match(compose,/desk-sync-data:\/sas-desk-output:ro/)
})

test('engines expose master-plan mission control status',()=>{
 const server=readFileSync('server.mjs','utf8')
 const app=readFileSync('app.js','utf8')
 for(const needle of ['readMissionStatus',"path==='/plan-status'"])assert.ok(server.includes(needle),needle)
 for(const needle of ['missionPanel','MASTER-PLAN GATES','engineData.plan','liveEvidence','data-plan-task'])assert.ok(app.includes(needle),needle)
 assert.ok(server.includes('missionStatusWithLiveEvidence'))
})

test('engines expose truthful edge evidence coverage',()=>{
 const server=readFileSync('server.mjs','utf8')
 const app=readFileSync('app.js','utf8')
 for(const needle of ['edgeEvidenceSummary','evidence:edgeEvidence()'])assert.ok(server.includes(needle),needle)
 for(const needle of ['Evidence engine','NO FABRICATED DATA','evidenceverdict','Sealed Edge Lab verdict','decision fields','realized outcomes','time invalid','duplicate rows','quality Δ','outcome maturity'])assert.ok(app.includes(needle),needle)
})

test('living earth renders signed entities as an interactive evidence globe',()=>{
 const html=readFileSync('index.html','utf8')
 const app=readFileSync('app.js','utf8')
 assert.match(html,/data-view="Earth"/)
 for(const needle of ['function earthView','function paintEarth','openAtlasEntity(hit.entity)','geoNaturalEarth1','willReadFrequently'])assert.ok(app.includes(needle),needle)
 for(const needle of ['earthlegend','Aurora','Airports','Buoys'])assert.ok(app.includes(needle),needle)
 for(const needle of ['earthLayerKey','filteredEarthEvents','data-earth-layer','aria-pressed','localStorage.setItem'])assert.ok(app.includes(needle),needle)
 assert.match(app,/ORTHOGRAPHIC geo-entity substrate/)
})

test('living earth layer lens controls are interactive and truthful',()=>{
 const app=readFileSync('app.js','utf8')
 const css=readFileSync('style.css','utf8')
 for(const needle of ['earth.noaa-aurora-ovation','earth.ourairports-airports','earth.noaa-ndbc-buoys','earth.naturalearth-ports','earthquakes',"return 'other'"])assert.ok(app.includes(needle),needle)
 for(const needle of ['.earthlegend button.on','pointer-events:auto','localStorage.setItem(\'earth-layer\''])assert.ok(app.includes(needle)||css.includes(needle),needle)
})

test('living earth hover inspector exposes entity provenance before corpus sealing',()=>{
 const app=readFileSync('app.js','utf8')
 const gl=readFileSync('globe/earthgl.js','utf8')
 const css=readFileSync('style.css','utf8')
 for(const needle of ['window.__updateEarthInspector','earthHitParts','click to seal exact corpus evidence','OBSERVED','COORD','entity.source'])assert.ok(app.includes(needle),needle)
 assert.ok(gl.includes('window.__updateEarthInspector?.(canvas,hover)'))
 for(const needle of ['.earthtip[hidden]','pointer-events:none','backdrop-filter'])assert.ok(css.includes(needle),needle)
})

import {readFileSync as readServerFile} from 'node:fs'
test('source constellation activation uses signed wwv service routes',()=>{
 const server=readServerFile('server.mjs','utf8')
 assert.match(server,/api\/service\/data-sources\/catalog/)
 assert.match(server,/api\/service\/data-sources\/\$\{encodeURIComponent\(data\.id\)\}\/activate/)
})

test('compose exposes explicit local artifact evidence opt-ins disabled by default',()=>{
 const compose=readFileSync(new URL('../infra/docker-compose.yml',import.meta.url),'utf8')
 const example=readFileSync(new URL('../infra/stack.env.example',import.meta.url),'utf8')
 for(const needle of ['WWV_ARTIFACT_WRITER: ${WWV_ARTIFACT_WRITER:-0}','WWV_ARTIFACT_STREAM_PATH: ${WWV_ARTIFACT_STREAM_PATH:-/app/runtime/artifact-stream.jsonl}','SAS_MIRROR_CONNECTOR: ${SAS_MIRROR_CONNECTOR:-0}','SAS_MIRROR_SYNC_MS: ${SAS_MIRROR_SYNC_MS:-60000}'])assert.ok(compose.includes(needle),needle)
 for(const needle of ['WWV_ARTIFACT_WRITER=0','SAS_MIRROR_CONNECTOR=0','never use this','production writer capture'])assert.ok(example.includes(needle),needle)
})

test('stack launcher recovers required env from existing containers without printing secrets',()=>{
 const script=readFileSync(new URL('../infra/stack.sh',import.meta.url),'utf8')
 assert.ok(script.includes('recover_required_env'))
 assert.ok(script.includes('container_env "$container" "$key"'))
 assert.ok(script.includes('bliss-runtime-desk-sync-1'))
 assert.ok(script.includes('key="WWV_PASSWORD"'))
 assert.ok(script.includes('export "$name=$value"'))
 assert.ok(!script.includes('echo "$'))
})

test('compose enables a curated multi-domain geo fabric without activating the whole catalog',()=>{
 const compose=readFileSync(new URL('../infra/docker-compose.yml',import.meta.url),'utf8')
 for(const id of ['earth.polymarket-global-recession-risk','earth.kalshi-pce-inflation-markets','earth.us-import-friction-board','earth.hackernews-cyber-threats','earth.ripe-atlas-probes','earth.guardian-world-news','earth.defenseone-security-news'])assert.ok(compose.includes(id),id)
 assert.ok(compose.includes('WWV_DATA_SOURCE_PROFILE: on-demand'))
})


test('source catalog uses the cached signed catalog and activation requires inspection',()=>{
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const route=server.slice(server.indexOf("path==='/wwv-sources'"),server.indexOf("path==='/graph'"))
 assert.ok(route.includes('await wwvCatalog()'))
 assert.ok(route.includes('!process.env.CROSS_SERVICE_SECRET'))
 assert.ok(route.includes('configured:false'))
 assert.ok(route.includes('cross-service secret required'))
 assert.ok(app.includes('data.configured===false'))
 assert.ok(!route.includes("fetchWwvService('/api/service/data-sources/catalog')"))
 assert.ok(app.includes('data-source-inspect'))
 assert.ok(app.includes('Runtime activation is one-way and persistent'))
 assert.ok(app.includes('Activate this source'))
 assert.ok(server.includes('atlas-source-activation'))
 assert.ok(server.includes('corpusEntryId:entry.id'))
})


test('slack bridge uses an explicit internal runtime url rather than container namespace coupling',()=>{
 const compose=readFileSync(new URL('../infra/docker-compose.yml',import.meta.url),'utf8')
 const bridge=readFileSync(new URL('../slack/bridge.mjs',import.meta.url),'utf8')
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 const slack=compose.slice(compose.indexOf('slack-bridge:'),compose.indexOf('\nnetworks:'))
 assert.ok(slack.includes('MERIDIAN_URL: http://bliss-server:4317'))
 assert.ok(!slack.includes('network_mode: service:bliss-server'))
 assert.ok(bridge.includes('process.env.MERIDIAN_URL'))
 assert.ok(server.includes("allowedHosts.push('bliss-server')"))
})

test('compose runtime polls mindstream fast enough for sub-two-minute evidence',()=>{
 const compose=read('infra/docker-compose.yml')
 assert.match(compose,/MINDSTREAM_INGEST_MS: \$\{MINDSTREAM_INGEST_MS:-30000\}/)
})

test('nebula responses are cached and revalidated without changing evidence semantics',()=>{
 const server=readFileSync('server.mjs','utf8')
 for(const needle of ['nebulaResponseCache','fileFingerprint','runtime/corpus/entries.jsonl',"req.headers['if-none-match']===etag",'writeHead(304,{etag})','readJsonFileCached'])assert.ok(server.includes(needle),needle)
})

test('continuous edge evidence scans run outside the blocking server event loop',()=>{
 const server=readFileSync('server.mjs','utf8')
 const worker=readFileSync('edge-lab/scan-worker.mjs','utf8')
 for(const needle of ['edge-lab/scan-worker.mjs','execFile(process.execPath','already-running','EDGE_SCAN_FORCE'])assert.ok(server.includes(needle),needle)
 for(const needle of ['scanEdgeEvidence','resolveEdgeLabDataDir','runtime/edge-runner.json'])assert.ok(worker.includes(needle),needle)
})
