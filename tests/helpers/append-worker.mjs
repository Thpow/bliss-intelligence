import {appendEntry} from '../../corpus/sealed.mjs'

const [dir,label,countText]=process.argv.slice(2)
for(let index=0;index<Number(countText);index++){
 appendEntry(dir,{body:`${label}-${index}`,provenance:'machine',sourceRefs:['test:concurrent']})
}
