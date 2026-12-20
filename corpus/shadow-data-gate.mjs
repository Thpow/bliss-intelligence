import {existsSync,readFileSync,statSync} from 'node:fs'

const MAX_AGE_MS=5*60*1000
const MAX_ROWS=600
const MAX_BYTES=1024*1024
const MAX_DATES=64
const ratio=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1
const ratioOrNull=value=>value===null||ratio(value)
const stringList=value=>Array.isArray(value)&&value.length<=MAX_DATES&&value.every(item=>typeof item==='string'&&item.length<=32)
const boolKeys=(object,keys)=>object&&keys.every(key=>typeof object[key]==='boolean')
const dayCount=value=>Number.isSafeInteger(value)&&value>=0&&value<10000
const healthCount=value=>Number.isSafeInteger(value)&&value>=0&&value<=1e15
const nullableLabel=value=>value===null||(typeof value==='string'&&value.length<=120)
const nullableIsoTime=value=>value===null||(typeof value==='string'&&value.length<=40&&!Number.isNaN(Date.parse(value)))
const nullableBool=value=>value===null||typeof value==='boolean'
const optionalBool=value=>value===undefined||typeof value==='boolean'
const optionalCount=value=>value===undefined||dayCount(value)
const optionalStringList=value=>value===undefined||stringList(value)
const optionalNullableLabel=value=>value===undefined||nullableLabel(value)
const HEALTH_COUNTERS=['cyclesStarted','cyclesCompleted','cycleFailures','cycleConsecutiveFailures','overlapSkips','decisionEventsInserted','decisionDuplicates','decisionWriteFailures','decisionWriteConsecutiveFailures','measurementObservationsEnqueued','measurementObservationsWritten','measurementObservationsDroppedFull','measurementObservationsDroppedClosed','measurementWriteFailures','measurementWriteConsecutiveFailures']
const HEALTH_ERROR_KINDS=['lastCycleErrorKind','lastDecisionWriteErrorKind','lastMeasurementWriteErrorKind']
const HEALTH_FAILURE_TIMES=['lastCycleFailureAt','lastDecisionWriteFailureAt','lastMeasurementWriteFailureAt']

function validCoverageRow(row){
 return row&&typeof row==='object'&&!Array.isArray(row)
  &&typeof row.theoryId==='string'&&row.theoryId.length>0&&row.theoryId.length<=160
  &&typeof row.inputKind==='string'&&['market','chain','book'].includes(row.inputKind)
  &&dayCount(row.expectedCompletedDays)&&dayCount(row.measuredDays)&&dayCount(row.capturedDays)&&dayCount(row.unmeasuredDays)
  &&ratioOrNull(row.measurementCoverageRatio)&&ratioOrNull(row.capturedCoverageRatio)
  &&nullableBool(row.measurementSufficient)&&nullableBool(row.capturedSufficient)
  &&optionalBool(row.notYetApplicable)
  &&optionalNullableLabel(row.firstEligibleDay)
}

function projectRow(row){
 return {
  theoryId:row.theoryId,
  inputKind:row.inputKind,
  expectedCompletedDays:row.expectedCompletedDays,
  measuredDays:row.measuredDays,
  capturedDays:row.capturedDays,
  unmeasuredDays:row.unmeasuredDays,
  measurementCoverageRatio:row.measurementCoverageRatio,
  capturedCoverageRatio:row.capturedCoverageRatio,
  measurementSufficient:row.measurementSufficient,
  capturedSufficient:row.capturedSufficient,
  notYetApplicable:row.notYetApplicable===true,
  firstEligibleDay:typeof row.firstEligibleDay==='string'?row.firstEligibleDay:null,
 }
}

function validRuntimeHealth(health){
 return health&&typeof health==='object'&&!Array.isArray(health)
  &&health.schemaVersion===1
  &&health.scope==='current-runtime'
  &&['unknown','ok','degraded'].includes(health.status)
  &&boolKeys(health,['currentlyDegraded','coverageLossObserved','degraded'])
  &&HEALTH_COUNTERS.every(key=>healthCount(health[key]))
  &&HEALTH_ERROR_KINDS.every(key=>nullableLabel(health[key]))
  &&HEALTH_FAILURE_TIMES.every(key=>nullableIsoTime(health[key]))
}

function projectRuntimeHealth(health){
 const projected={
  schemaVersion:1,
  scope:health.scope,
  status:health.status,
  currentlyDegraded:health.currentlyDegraded,
  coverageLossObserved:health.coverageLossObserved,
  degraded:health.degraded,
 }
 for(const key of HEALTH_COUNTERS)projected[key]=health[key]
 for(const key of HEALTH_ERROR_KINDS)projected[key]=health[key]
 for(const key of HEALTH_FAILURE_TIMES)projected[key]=health[key]
 return projected
}

export function projectShadowDataGate(raw){
 const measurement=raw?.measurement
 const gate=raw?.rungOneDataGate
 const inputCoverage=measurement?.inputCoverage
 if(!measurement||!gate
  ||!ratioOrNull(measurement.inputMeasurementCoverageRatio)
  ||!ratioOrNull(measurement.inputCapturedCoverageRatio)
  ||!optionalCount(measurement.expectedInputSlots)
  ||!optionalCount(measurement.measuredInputSlots)
  ||!optionalCount(measurement.capturedInputSlots)
  ||!optionalCount(measurement.unmeasuredInputSlots)
  ||!optionalStringList(measurement.neverMeasuredTheoryIds)
  ||!optionalStringList(measurement.notYetExpectedTheoryIds)
  ||!stringList(measurement.sparseCoverageDates)
  ||!stringList(measurement.unmeasuredDates)
  ||!Array.isArray(inputCoverage)
  ||inputCoverage.length>MAX_ROWS
  ||!inputCoverage.every(validCoverageRow)
  ||!boolKeys(gate,['hiddenGateReady','inputCoverageSufficient','theoryCoverageSufficient','dataLayerReady'])
  ||!optionalCount(gate.notYetExpectedTheoryCount)
  ||!ratioOrNull(gate.zeroEvaluableRatio)
  ||(raw.runtimeHealth!=null&&!validRuntimeHealth(raw.runtimeHealth))){
  return null
 }
 return {
  measurement:{
   inputMeasurementCoverageRatio:measurement.inputMeasurementCoverageRatio,
   inputCapturedCoverageRatio:measurement.inputCapturedCoverageRatio,
   ...(measurement.expectedInputSlots===undefined?{}:{expectedInputSlots:measurement.expectedInputSlots}),
   ...(measurement.measuredInputSlots===undefined?{}:{measuredInputSlots:measurement.measuredInputSlots}),
   ...(measurement.capturedInputSlots===undefined?{}:{capturedInputSlots:measurement.capturedInputSlots}),
   ...(measurement.unmeasuredInputSlots===undefined?{}:{unmeasuredInputSlots:measurement.unmeasuredInputSlots}),
   ...(measurement.neverMeasuredTheoryIds===undefined?{}:{neverMeasuredTheoryIds:[...measurement.neverMeasuredTheoryIds]}),
   ...(measurement.notYetExpectedTheoryIds===undefined?{}:{notYetExpectedTheoryIds:[...measurement.notYetExpectedTheoryIds]}),
   sparseCoverageDates:[...measurement.sparseCoverageDates],
   unmeasuredDates:[...measurement.unmeasuredDates],
   inputCoverage:inputCoverage.map(projectRow),
  },
  rungOneDataGate:{
   hiddenGateReady:gate.hiddenGateReady,
   inputCoverageSufficient:gate.inputCoverageSufficient,
   theoryCoverageSufficient:gate.theoryCoverageSufficient,
   dataLayerReady:gate.dataLayerReady,
   zeroEvaluableRatio:gate.zeroEvaluableRatio,
   ...(gate.notYetExpectedTheoryCount===undefined?{}:{notYetExpectedTheoryCount:gate.notYetExpectedTheoryCount}),
  },
  runtimeHealth:raw.runtimeHealth==null?null:projectRuntimeHealth(raw.runtimeHealth),
 }
}

export function shadowDataGateSnapshot(file='runtime/sas-shadow-data-gate.json',{now=Date.now(),maxAgeMs=MAX_AGE_MS,provenance='fixture'}={}){
 if(!existsSync(file))return {state:'unavailable',source:provenance,ageMs:null,data:null}
 try{
  const stat=statSync(file)
  if(stat.size>MAX_BYTES)return {state:'unavailable',source:provenance,ageMs:null,data:null}
  const rawAgeMs=now-stat.mtimeMs
  if(rawAgeMs<-30000)return {state:'unavailable',source:provenance,ageMs:null,data:null}
  const ageMs=Math.max(0,rawAgeMs)
  const raw=JSON.parse(readFileSync(file,'utf8'))
  const data=projectShadowDataGate(raw)
  if(!data)return {state:'unavailable',source:provenance,ageMs,data:null}
  return {
   state:ageMs>maxAgeMs?'stale':provenance==='replicated-service-evidence'?'current':'fixture',
   source:provenance,
   ageMs,
   data,
  }
 }catch{
  return {state:'unavailable',source:provenance,ageMs:null,data:null}
 }
}
