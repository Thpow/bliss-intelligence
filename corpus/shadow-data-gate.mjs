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

function validCoverageRow(row){
 return row&&typeof row==='object'&&!Array.isArray(row)
  &&typeof row.theoryId==='string'&&row.theoryId.length>0&&row.theoryId.length<=160
  &&typeof row.inputKind==='string'&&['market','chain','book'].includes(row.inputKind)
  &&dayCount(row.expectedCompletedDays)&&dayCount(row.measuredDays)&&dayCount(row.capturedDays)&&dayCount(row.unmeasuredDays)
  &&ratio(row.measurementCoverageRatio)&&ratio(row.capturedCoverageRatio)
  &&typeof row.measurementSufficient==='boolean'&&typeof row.capturedSufficient==='boolean'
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
 }
}

export function projectShadowDataGate(raw){
 const measurement=raw?.measurement
 const gate=raw?.rungOneDataGate
 const inputCoverage=measurement?.inputCoverage
 if(!measurement||!gate
  ||!ratio(measurement.inputMeasurementCoverageRatio)
  ||!ratio(measurement.inputCapturedCoverageRatio)
  ||!stringList(measurement.sparseCoverageDates)
  ||!stringList(measurement.unmeasuredDates)
  ||!Array.isArray(inputCoverage)
  ||inputCoverage.length>MAX_ROWS
  ||!inputCoverage.every(validCoverageRow)
  ||!boolKeys(gate,['hiddenGateReady','inputCoverageSufficient','theoryCoverageSufficient','dataLayerReady'])
  ||!ratioOrNull(gate.zeroEvaluableRatio)){
  return null
 }
 return {
  measurement:{
   inputMeasurementCoverageRatio:measurement.inputMeasurementCoverageRatio,
   inputCapturedCoverageRatio:measurement.inputCapturedCoverageRatio,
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
  },
 }
}

export function shadowDataGateSnapshot(file='runtime/sas-shadow-data-gate.json',{now=Date.now(),maxAgeMs=MAX_AGE_MS}={}){
 if(!existsSync(file))return {state:'unavailable',source:'fixture',ageMs:null,data:null}
 try{
  const stat=statSync(file)
  if(stat.size>MAX_BYTES)return {state:'unavailable',source:'fixture',ageMs:null,data:null}
  const rawAgeMs=now-stat.mtimeMs
  if(rawAgeMs<-30000)return {state:'unavailable',source:'fixture',ageMs:null,data:null}
  const ageMs=Math.max(0,rawAgeMs)
  const raw=JSON.parse(readFileSync(file,'utf8'))
  const data=projectShadowDataGate(raw)
  if(!data)return {state:'unavailable',source:'fixture',ageMs,data:null}
  return {
   state:ageMs>maxAgeMs?'stale':'fixture',
   source:'fixture',
   ageMs,
   data,
  }
 }catch{
  return {state:'unavailable',source:'fixture',ageMs:null,data:null}
 }
}
