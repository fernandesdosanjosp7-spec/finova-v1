export const STORAGE_KEY = 'flora-learning-v1';
export const emptyProgress = () => ({mastered:[],practiceDays:[]});
export function localDay(date=new Date()) {
 return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
function validDay(value) {
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const [year,month,day]=value.split('-').map(Number);
 const parsed=new Date(0);
 parsed.setFullYear(year,month-1,day);
 parsed.setHours(12,0,0,0);
 return parsed.getFullYear()===year&&parsed.getMonth()===month-1&&parsed.getDate()===day;
}
export function normalizeProgress(value,levels) {
 const ids = new Set(levels.flatMap(l=>l.questions.map(q=>q.id)));
 const supplied = new Set(Array.isArray(value?.mastered)?value.mastered.filter(id=>ids.has(id)):[]);
 const mastered=[];
 // A saved later level is only valid after every question of the previous level.
 for(const level of levels) {
  const answered=level.questions.filter(q=>supplied.has(q.id));
  mastered.push(...answered.map(q=>q.id));
  if(answered.length<level.questions.length) break;
 }
 return {mastered,practiceDays:[...new Set(Array.isArray(value?.practiceDays)?value.practiceDays.filter(validDay):[])].sort()};
}
export function countLevel(progress,level) {return level.questions.filter(q=>progress.mastered.includes(q.id)).length;}
export function isUnlocked(progress,levels,index) {return index===0||levels.slice(0,index).every(l=>countLevel(progress,l)===l.questions.length);}
export function currentLevel(progress,levels) {return levels.find(l=>countLevel(progress,l)<l.questions.length)||levels.at(-1);}
export function recordAnswer(progress,levels,questionId,choice,date=new Date()) {
 const index=levels.findIndex(l=>l.questions.some(q=>q.id===questionId));
 const question=levels[index]?.questions.find(q=>q.id===questionId);
 if(!question||!isUnlocked(progress,levels,index)||choice!==question.answer) return {progress,correct:false,earned:0};
 const fresh=!progress.mastered.includes(questionId);
 return {progress:{mastered:fresh?[...progress.mastered,questionId]:[...progress.mastered],practiceDays:[...new Set([...progress.practiceDays,localDay(date)])].sort()},correct:true,earned:fresh?10:0};
}
export function streak(progress,date=new Date()) {
 const days=new Set(progress.practiceDays);
 const cursor=new Date(date.getFullYear(),date.getMonth(),date.getDate(),12);
 if(!days.has(localDay(cursor))) cursor.setDate(cursor.getDate()-1);
 let count=0;
 while(days.has(localDay(cursor))){count++;cursor.setDate(cursor.getDate()-1);}
 return count;
}
export function bestStreak(progress) {
 const days=[...new Set(progress.practiceDays.filter(validDay))].sort();
 let best=0,current=0,previous;
 for(const day of days){
  const [year,month,date]=day.split('-').map(Number);
  const stamp=Date.UTC(year,month-1,date);
  current=previous!==undefined&&stamp-previous===86400000?current+1:1;
  best=Math.max(best,current);previous=stamp;
 }
 return best;
}
