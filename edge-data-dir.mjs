import {existsSync} from 'node:fs'

export function resolveEdgeLabDataDir({configured=process.env.EDGE_LAB_DATA_DIR,localDir='runtime/edge-lab',defaultDir='/edge-data',exists=existsSync}={}){
 if(configured)return configured
 return exists(localDir)?localDir:defaultDir
}
