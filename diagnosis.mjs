import {groups, questions, departments} from './data.mjs';
export {groups, questions, departments};
const index = new Map(questions.map(q => [q.id, Number(q.groupId.slice(1))-1]));
export function cosineSimilarity(a,b) {
  if(a.length!==15 || b.length!==15 || [...a,...b].some(x=>!Number.isFinite(x)||x<0)) throw new RangeError('15個の非負の数値が必要です');
  const denominator=Math.hypot(...a)*Math.hypot(...b);
  return denominator ? Math.min(1,a.reduce((sum,x,i)=>sum+x*b[i],0)/denominator) : 0;
}
export function calculateDiagnosis(selectedIds) {
  if(!Array.isArray(selectedIds)) throw new TypeError('質問IDの配列が必要です');
  const selected=[...new Set(selectedIds)];
  if(!selected.length) throw new RangeError('1問以上選択してください');
  const groupScores=Array(15).fill(0);
  for(const id of selected){if(!index.has(id)) throw new RangeError('不明な質問ID: '+id);groupScores[index.get(id)]++;}
  const rankedDepartments=departments.map(d=>{
    const similarity=cosineSimilarity(groupScores,d.weights);
    return {...d,similarity,matchPercent:Math.round(similarity*100)};
  }).sort((a,b)=>b.similarity-a.similarity);
  return {selectedIds:selected,groupScores,interests:groups.map((g,i)=>({...g,score:groupScores[i]})),rankedDepartments,top5:rankedDepartments.slice(0,5)};
}
