export function moneyInput(value){
 let text=String(value??'').trim().replace(/R\$|\s/g,'');
 if(text.includes(','))text=text.replace(/\./g,'').replace(',','.');
 return /^(?:\d+)(?:\.\d{1,2})?$/.test(text)?Number(text):NaN;
}
const bounded=(value,min,max)=>Number.isFinite(Number(value))?Math.min(max,Math.max(min,Number(value))):min;
const cents=value=>Math.round(value*100);
export function planBudget(values){
 const income=cents(bounded(values.income,0,99999999));
 const essentials=cents(bounded(values.essentials,0,99999999));
 const percent=bounded(values.percent,0,100);
 const months=bounded(values.months,1,24);
 const saved=cents(bounded(values.saved,0,999999999));
 const targetSaving=Math.round(income*percent/100);
 const available=Math.max(0,income-essentials);
 const saving=Math.min(targetSaving,available);
 const spending=Math.max(0,available-saving);
 const target=Math.round(essentials*months);
 const remaining=Math.max(0,target-saved);
 return {income:income/100,essentials:essentials/100,percent,months,saved:saved/100,targetSaving:targetSaving/100,saving:saving/100,spending:spending/100,deficit:Math.max(0,essentials-income)/100,goalShortfall:(targetSaving-saving)/100,target:target/100,remaining:remaining/100,progress:target?Math.min(100,saved/target*100):0,monthsToGoal:remaining===0&&target>0?0:saving>0?Math.ceil(remaining/saving):null,reserveContribution:Math.min(saving,remaining)/100};
}
export function simulateGrowth(values){
 const initial=bounded(values.initial,0,10000000),monthly=bounded(values.monthly,0,1000000);
 const months=Math.round(bounded(values.months,1,360)),annual=bounded(values.annual,-30,30);
 const rate=Math.expm1(Math.log1p(annual/100)/12);
 const points=[{month:0,deposited:initial,balance:initial}];
 let balance=initial;
 for(let month=1;month<=months;month++){
  balance=balance*(1+rate)+monthly;
  points.push({month,deposited:initial+monthly*month,balance});
 }
 const deposited=initial+monthly*months;
 return {initial,monthly,months,annual,deposited:Math.round(deposited*100)/100,total:Math.round(balance*100)/100,result:Math.round((balance-deposited)*100)/100,points};
}
