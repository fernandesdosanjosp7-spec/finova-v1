import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';


// Optional interface check. Uses the installed Edge and Node built-ins only.
const root=fileURLToPath(new URL('../',import.meta.url));
const capturesOnly=process.argv.includes('--captures');
const interfaceOnly=process.argv.includes('--interface');
const out=path.join(root,'test-results',capturesOnly?'finova-simple-final':interfaceOnly?'finova-simple-interface':'finova-simple');
const profile=path.join(root,'.sites',`qa-finova-simple-${process.pid}`);
const base=process.env.QA_BASE_URL||'http://127.0.0.1:4173';
const edge=process.env.QA_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port=Number(process.env.QA_CDP_PORT)||19449;
const smokeOnly=process.argv.includes('--smoke');
const downloads=path.join(out,`downloads-${process.pid}`);
const report={browser:'Microsoft Edge headless / CDP',base,checks:[],screenshots:[],errors:[],networkFailures:[],httpErrors:[]};
const pending=new Map();
let browser,ws,sequence=0,viewportWidth=1440;
let detailsSequence=0;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const financialFiles=['dist/life-engine.js','dist/life-data.js'];
async function financialHashes(){return Object.fromEntries(await Promise.all(financialFiles.map(async file=>[file,createHash('sha256').update(await readFile(path.join(root,file))).digest('hex')])));}

async function until(fn,label,limit=12000){
  const start=Date.now();let last;
  while(Date.now()-start<limit){try{const value=await fn();if(value)return value;}catch(error){last=error;}await pause(80);}
  throw new Error(`Timed out: ${label}${last?` (${last.message})`:''}`);
}
function check(condition,label,detail){
  if(!condition)throw new Error(`FAIL: ${label}${detail?` ${JSON.stringify(detail)}`:''}`);
  report.checks.push({label,passed:true});console.log(`PASS ${label}`);
}
function command(method,params={}){
  return new Promise((resolve,reject)=>{
    const id=++sequence;
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error(`CDP timeout: ${method}`));},15000);
    pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));
  });
}
async function evaluate(expression){
  const result=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
  return result.result.value;
}
const query=(selector,expression='!!el')=>evaluate(`(()=>{const candidates=[...document.querySelectorAll(${JSON.stringify(selector)})];const el=candidates.find(item=>item.getClientRects().length&&getComputedStyle(item).visibility==='visible')||candidates[0];return ${expression}})()`);
const waitFor=selector=>until(()=>query(selector),selector);
async function revealDetails(selector){
  for(let attempt=0;attempt<10;attempt++){
    const token=`qa-details-${++detailsSequence}`;
    const summary=await query(selector,`(()=>{if(!el)return null;const closed=[];for(let parent=el.parentElement;parent;parent=parent.parentElement)if(parent.matches('details:not([open])'))closed.push(parent);const details=closed.at(-1);if(!details)return null;details.dataset.qaDetails=${JSON.stringify(token)};return '[data-qa-details="'+details.dataset.qaDetails+'"] > summary'})()`);
    if(!summary)return;
    await click(summary,false);
  }
  throw new Error(`Unable to reveal details containing ${selector}`);
}
async function click(selector,reveal=true){
  if(reveal)await revealDetails(selector);
  await until(()=>query(selector,`!!el&&el.isConnected&&!el.matches(':disabled,[aria-disabled="true"]')&&!el.closest('[inert],dialog:not([open])')&&el.getClientRects().length>0&&getComputedStyle(el).visibility==='visible'`),`enabled: ${selector}`);
  await query(selector,'(el.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}),true)');
  let previous,stable=0;
  const point=await until(async()=>{
    const rect=await query(selector,`(()=>{if(!el||!el.isConnected)return null;const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;const target=document.elementFromPoint(x,y);return target&&(target===el||el.contains(target))?{x,y,left:r.left,top:r.top}:null})()`);
    if(!rect){previous=null;stable=0;return false;}
    stable=previous&&Math.abs(previous.left-rect.left)<.5&&Math.abs(previous.top-rect.top)<.5?stable+1:0;
    previous=rect;return stable>=2?{x:rect.x,y:rect.y}:false;
  },`clickable: ${selector}`);
  await command('Input.dispatchMouseEvent',{type:'mouseMoved',...point});
  await command('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
  await command('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});await pause(60);
}
async function fill(selector,value){
  await waitFor(selector);
  await revealDetails(selector);
  await query(selector,`(()=>{el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
}
async function ready(){
  await until(()=>evaluate('document.readyState==="complete"&&!!document.querySelector("#main")&&!!document.querySelector("[data-total-xp]")'),'application ready');
}
async function navigate(route){
  await evaluate(`location.hash=${JSON.stringify(route)}`);
  await until(()=>evaluate(`location.hash===${JSON.stringify('#'+route)}&&!!document.querySelector('#main h1')`),route);await pause(150);
}
async function reload(){await command('Page.reload',{ignoreCache:true});await ready();await pause(150);}
const stored=()=>evaluate('JSON.parse(localStorage.getItem("finova-platform-v2")||"null")');
async function viewport(width,height){viewportWidth=width;await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600});await pause(100);}
async function overflow(label){
  const detail=await evaluate(`(()=>({width:innerWidth,document:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();return r.width&&r.right>${viewportWidth}+1&&getComputedStyle(el).position!=='fixed'&&!el.closest('dialog:not([open])')}).slice(0,8).map(el=>({tag:el.tagName,class:String(el.className),right:el.getBoundingClientRect().right}))}))()`);
  check(detail.document<=viewportWidth+1,`No horizontal overflow: ${label}`,detail);
}
async function screenshot(name){
  await until(()=>query('#toast','!el||!el.classList.contains("visible")'),'transient notification clears',6000);
  await evaluate('window.scrollTo({top:0,behavior:"instant"})');await pause(200);
  const {data}=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(path.join(out,name),Buffer.from(data,'base64'));report.screenshots.push(name);
}

const life=async()=>(await stored())?.life;
const xp=async()=>Object.values((await stored())?.awards||{}).reduce((total,reward)=>total+reward.xp,0);
const sum=(items,key)=>items.reduce((total,item)=>total+(item[key]||0),0);
const wealth=state=>state.cash+state.reserve+state.goalSaved+sum(state.investments,'value')+sum(state.assets,'value')-sum(state.debts,'balance')-sum(state.arrears,'amount')-sum(state.pendingExpenses,'amount');
async function visit(place){
  if(await query('[data-life-back]'))await click('[data-life-back]');
  await click(`[data-life-place="${place}"]`);await pause(100);
}
async function chooseEvent(choice){
  const selector=`[data-life-event="${choice}"]`;
  if(!await query(selector)&&await query('[data-life-back]'))await click('[data-life-back]');
  await click(selector);
}
async function confirmPreview(){
  await waitFor('dialog[open] [data-life-confirm]');await click('dialog[open] [data-life-confirm]');
}
async function moveMoney(amount,target='reserve',direction='save'){
  await fill('[data-life-form="transfer"] [name="amount"]',amount);
  await fill('[data-life-form="transfer"] [name="target"]',target);
  await click(`[data-life-form="transfer"] [name="direction"][value="${direction}"]`);
}
async function key(value,modifiers=0){
  const windowsVirtualKeyCode={Escape:27,Tab:9,Enter:13,Space:32}[value]||0;
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:value==='Space'?' ':value,code:value,modifiers,windowsVirtualKeyCode,...(value==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})});
  await command('Input.dispatchKeyEvent',{type:'keyUp',key:value==='Space'?' ':value,code:value,modifiers,windowsVirtualKeyCode});await pause(80);
}
async function upload(file){
  const target=await command('Runtime.evaluate',{expression:'document.querySelector("#import-file")'});
  await command('DOM.setFileInputFiles',{objectId:target.result.objectId,files:[file]});await pause(100);
}

async function verifySimpleHome(){
  await navigate('dashboard');
  check(await evaluate('document.querySelectorAll("#sidebar [data-page]").length>=9'),'Original sidebar still exposes the learning sections');
  check(await evaluate('document.querySelectorAll(".simple-entry").length===2'),'Home offers two clear learning and Life entries');
  check(await query('.simple-progress'),'Home preserves a compact educational progress summary');
  for(const [width,height,label] of [[1440,1000,'desktop'],[390,844,'mobile'],[320,740,'narrow-mobile']]){
    await viewport(width,height);await overflow(`simple dashboard ${label}`);await screenshot(`dashboard-${label}.png`);
  }
  await click('#menu-toggle');
  check(await query('#menu-toggle','el.getAttribute("aria-expanded")==="true"'),'The mobile menu still opens');
  await key('Escape');
  check(await query('#menu-toggle','el.getAttribute("aria-expanded")==="false"&&document.activeElement===el'),'Escape closes the mobile menu and restores keyboard focus');
  await viewport(1440,1000);
}

async function verifySimpleCity(){
  check(await evaluate('[...document.querySelectorAll(".life-stat")].filter(el=>!el.closest("details:not([open])")&&el.getClientRects().length&&getComputedStyle(el).visibility==="visible").length===2'),'City prioritizes only available cash and emergency reserve');
  check(await query('[data-life-cash]')&&await query('[data-life-reserve]'),'The two visible financial priorities keep their live values');
  const extras=await evaluate('[...document.querySelectorAll("details.life-extra")].map(el=>({open:el.open,label:el.querySelector("summary")?.textContent.trim()}))');
  check(extras.length>=3&&extras.every(item=>!item.open),'Chart, history and learning details start collapsed',extras);
  for(const [width,height,label] of [[390,844,'mobile'],[320,740,'narrow-mobile']]){
    await viewport(width,height);await overflow(`initial city ${label}`);await screenshot(`initial-city-${label}.png`);
  }
  await viewport(1440,1000);
}

async function verifySimpleBank(){
  check(await evaluate('document.querySelectorAll(".life-tool").length===4&&document.querySelectorAll(".life-tool[open]").length===1'),'Bank starts with one of its four operations expanded');
  for(const [width,height,label] of [[1440,1000,'desktop'],[390,844,'mobile'],[320,740,'narrow-mobile']]){
    await viewport(width,height);await overflow(`initial bank ${label}`);await screenshot(`initial-bank-${label}.png`);
  }
  await viewport(1440,1000);
}

async function verifyCatalogAccordions(){
  for(const place of ['market','mall','university','careers']){
    await visit(place);
    check(await evaluate('document.querySelectorAll(".life-tool").length>=3&&document.querySelectorAll(".life-tool[open]").length===0'),`${place}: catalog starts with all choices collapsed`);
    await overflow(`${place}: collapsed desktop catalog`);
    await screenshot(`catalog-${place}-desktop.png`);
    const before=await life();
    if(place==='market'){
      await click('[data-life-basket="essential"]');
      check((await life()).cash===before.cash-25000,`${place}: choosing an expanded item registers the exact price`);
    }else if(place==='mall'){
      await click('[data-life-buy="headphones"][data-life-payment="cash"]');
      check(await query('dialog[open] [data-life-confirm]'),`${place}: the expanded purchase still requests confirmation`);
      await click('dialog[open] [data-life-cancel]');
      check((await life()).cash===before.cash,`${place}: cancellation preserves the balance`);
    }else if(place==='university'){
      await click('[data-life-course="finance"]');
      check(await query('dialog[open] [data-life-confirm]'),`${place}: the expanded course still requests confirmation`);
      await click('dialog[open] [data-life-cancel]');
      check((await life()).courses.length===0,`${place}: cancellation does not enroll or charge`);
    }else{
      await click('[data-life-job="analyst"]');
      check((await life()).job===before.job&&await query('.life-feedback-error'),`${place}: expanded vacancies retain their qualification requirements`);
    }
    check(await evaluate('document.querySelectorAll(".life-tool[open]").length===1'),`${place}: only the selected item remains expanded`);
    await viewport(390,844);await overflow(`${place}: expanded mobile catalog`);await screenshot(`catalog-${place}-mobile.png`);
    await viewport(1440,1000);
  }
  await click('[data-life-back]');
  if(await query('[data-life-dismiss]'))await click('[data-life-dismiss]');
  await viewport(390,844);await screenshot('life-city-clean-mobile.png');await viewport(1440,1000);await screenshot('life-city-clean-desktop.png');
}

async function verifyLife(){
  await navigate('life');await waitFor('.life-shell');
  check(await query('.life-onboarding'),'A new journey starts at character creation');
  check(await evaluate('document.querySelectorAll("[data-life-setup] [name=avatar]").length')===4,'Four local illustrated avatars are available');
  check(await evaluate('document.querySelectorAll("[data-life-setup] [name=trajectory]").length')===3,'Three trajectories have different initial conditions');
  check(await evaluate('document.querySelectorAll("[data-life-setup] [name=goal] option").length')===6,'Six financial goals are selectable');
  await overflow('character creation desktop');await screenshot('life-onboarding-desktop.png');
  await viewport(390,844);await overflow('character creation mobile');await screenshot('life-onboarding-mobile.png');
  await viewport(320,740);await overflow('character creation narrow mobile');await screenshot('life-onboarding-narrow-mobile.png');await viewport(1440,1000);
  await fill('[data-life-setup] [name="name"]','Joana');await fill('[data-life-setup] [name="goal"]','motorcycle');
  await click('[data-life-setup] [name="avatar"][value="maya"]');
  await click('[data-life-setup] [name="trajectory"][value="apprentice"]');await click('[data-life-start]');
  let state=await life();
  check(state.name==='Joana'&&state.avatar==='maya'&&state.trajectory==='apprentice'&&state.goal==='motorcycle','Character choices are saved in the shared local state');
  check(state.cash===130000&&state.month===1&&state.year===2026,'Initial R$300 plus salary R$1600 minus fixed R$600 is credited once');
  check(state.history.filter(item=>item.kind==='income'&&item.month===1).length===1,'The starting month contains exactly one salary');
  check(await query('.life-month','el.textContent.includes("Janeiro de 2026")'),'Character dashboard shows virtual month and year');
  check(await evaluate('new Set([...document.querySelectorAll("[data-life-place]")].map(el=>el.dataset.lifePlace)).size')===6,'The city exposes all six interactive establishments');
  await overflow('city desktop');
  if(await query('[data-life-dismiss]'))await click('[data-life-dismiss]');
  await screenshot('life-city-desktop.png');
  await verifySimpleCity();
  if(smokeOnly)return;

  report.keyboardBefore=await query('[data-life-place="bank"]','(el.focus(),({active:document.activeElement?.outerHTML.slice(0,400),focused:document.activeElement===el,inert:!!el.closest("[inert]"),disabled:el.disabled}))');
  await evaluate('window.qaKeys=[];document.addEventListener("keydown",event=>window.qaKeys.push({key:event.key,code:event.code,target:event.target.outerHTML.slice(0,250),defaultPrevented:event.defaultPrevented}))');
  await key('Enter');
  report.keyboardAfter=await evaluate('({keys:window.qaKeys,active:document.activeElement?.outerHTML.slice(0,300),panels:[...document.querySelectorAll("[data-life-place-panel]")].map(el=>el.dataset.lifePlacePanel)})');
  check(await query('[data-life-place-panel="bank"]'),'City establishments can be entered with the keyboard',{before:report.keyboardBefore,after:report.keyboardAfter});
  await verifySimpleBank();
  if(capturesOnly)return;
  if(interfaceOnly){await verifyCatalogAccordions();return;}
  await visit('home');
  const beforeBudget=state.cash;
  await fill('[data-life-form="budget"] [name="leisure"]','100,00');await fill('[data-life-form="budget"] [name="saving"]','200,00');
  await click('[data-life-form="budget"] button[type="submit"]');state=await life();
  check(state.monthly.budget.leisure===10000&&state.monthly.budget.saving===20000&&state.cash===beforeBudget,'Budget planning records cents without moving money');
  check((await stored()).awards['life-mission-budget']?.xp===45,'Organizing a viable budget earns a unique learning reward');

  await visit('bank');
  await fill('[data-life-form="credit"] [name="principal"]','1000,00');await fill('[data-life-form="credit"] [name="months"]','3');await fill('[data-life-form="credit"] [name="rate"]','200');
  let before=await life();await click('[data-life-credit-compare]');state=await life();
  check(state.cash===before.cash&&state.debts.length===0&&state.learning.creditCompared,'Comparing two loans explains interest without borrowing money');
  check(await query('[data-life-form="credit"] [name="months"]','el.value==="3"'),'Loan comparison preserves the selected term');
  const comparisonXP=await xp();await click('[data-life-credit-compare]');check(await xp()===comparisonXP,'Repeating a credit comparison does not duplicate XP');
  await click('[data-life-form="credit"] button[type="submit"]');
  check(await query('[data-life-dialog]','el.open&&el.textContent.includes("1.040,27")'),'Loan preview shows the total cost including monthly interest');
  check((await life()).debts.length===0,'Opening a loan preview does not create debt');
  await click('dialog[open] [data-life-cancel]');check((await life()).cash===before.cash&&(await life()).debts.length===0,'Cancelling credit leaves finances unchanged');
  await click('[data-life-form="credit"] button[type="submit"]');await confirmPreview();state=await life();
  check(state.cash===230000&&sum(state.debts,'balance')===100000,'Authorized credit adds an equal amount of cash and debt principal');
  check(wealth(state)===wealth(before)&&state.debts[0].nextDue===2,'A loan never inflates net worth and first matures next month');
  await fill('[data-life-form="credit"] [name="principal"]','999999999,00');await click('[data-life-form="credit"] button[type="submit"]');
  check(await query('.life-feedback-error')&&(await life()).cash===state.cash&&!await query('dialog[open]'),'Out-of-range loan input is rejected without an exception or transaction');

  await visit('market');before=await life();await click('[data-life-basket="essential"]');state=await life();
  check(state.cash===before.cash-25000&&state.monthly.groceries==='essential','A supermarket purchase deducts the displayed essential basket price');
  check(state.learning.wants&&(await stored()).awards['life-mission-wants']?.xp===35,'Choosing planned essentials verifies the conscious-consumption mission');
  check(await query('[data-life-basket="essential"]','el.disabled'),'Essential groceries cannot be purchased twice in one month');

  await visit('mall');before=await life();await click('[data-life-buy="headphones"][data-life-payment="installment"]');
  check((await life()).debts.length===1,'An installment comparison waits for explicit confirmation');
  await confirmPreview();state=await life();
  check(state.cash===before.cash&&sum(state.debts,'balance')===124000&&state.purchases.includes('headphones'),'An authorized installment purchase records principal without a cash charge today');
  check(wealth(state)===wealth(before)-12000&&state.assets.find(item=>item.id==='product-headphones')?.value===12000,'The product enters assets at its stated resale value rather than its store price');

  await visit('university');before=await life();await click('[data-life-course="finance"]');
  check((await life()).cash===before.cash,'Reviewing a course does not charge tuition');await confirmPreview();state=await life();
  check(state.cash===before.cash-18000&&state.courses[0].remaining===2&&!state.skills.includes('finance')&&state.job==='assistant','Enrollment has a real cost and duration without granting an automatic raise');
  const beforeWrong=await xp();await click('[data-life-compound="12000"]');
  check(!(await life()).learning.compound&&await xp()===beforeWrong&&await query('.life-feedback-error'),'An incorrect compound-interest answer teaches without granting XP');
  await click('[data-life-compound="12100"]');
  check((await life()).learning.compound&&(await stored()).awards['life-mission-compound']?.xp===50,'A correct compound-interest activity earns its one-time mission');

  await visit('bank');before=await life();
  await moveMoney('400,00');await moveMoney('100,00','goal');
  state=await life();check(state.reserve===40000&&state.goalSaved===10000&&wealth(state)===wealth(before),'Reserve and goal transfers preserve total wealth');
  await fill('[data-life-form="invest"] [name="fund"]','stable');await fill('[data-life-form="invest"] [name="amount"]','100,00');await click('[data-life-form="invest"] button[type="submit"]');
  await fill('[data-life-form="invest"] [name="fund"]','risky');await fill('[data-life-form="invest"] [name="amount"]','100,00');await click('[data-life-form="invest"] button[type="submit"]');
  state=await life();check(state.investments.length===2&&state.cash===117000&&wealth(state)===wealth(before),'Investing allocates cash into positions without creating wealth');
  before=state;await moveMoney('9999999,00');state=await life();
  check(state.cash===before.cash&&state.reserve===before.reserve&&await query('.life-feedback-error'),'Insufficient funds cannot be saved or turned into an implicit loan');

  await visit('mall');before=await life();await click('[data-life-buy="laptop"][data-life-payment="cash"]');await confirmPreview();state=await life();
  check(state.cash===before.cash&&state.debts.length===before.debts.length&&!state.purchases.includes('laptop'),'An unaffordable cash purchase is refused without creating debt');
  await visit('careers');before=await life();await click('[data-life-job="analyst"]');state=await life();
  check(state.job==='assistant'&&state.cash===before.cash&&await query('.life-feedback-error'),'A candidate missing qualifications and experience is not hired');

  await chooseEvent('defer');state=await life();
  check(state.event.resolved&&sum(state.pendingExpenses,'amount')===45000&&state.cash===before.cash,'Deferring the repair records a visible future obligation without moving cash');
  check(wealth(state)===wealth(before)-45000,'A deferred obligation is included in net worth immediately');
  await click('[data-life-action="advance"]');
  check((await life()).month===1&&await query('[data-life-dialog]','el.open'),'Month advance is reviewable before the clock changes');await confirmPreview();state=await life();
  check(state.month===2&&state.year===2026&&state.cash===129003,'Month two processes one salary, fixed costs, deferred repair and the correct installments');
  check(sum(state.debts,'balance')===83483&&state.pendingExpenses.length===0,'Monthly installments amortize principal and deferred obligations are cleared once');
  check(state.investments.find(item=>item.fund==='stable')?.value===10050&&state.investments.find(item=>item.fund==='risky')?.value===9200,'Monthly investment scenarios expose both compound growth and an actual loss');
  check(state.history.filter(item=>item.kind==='income'&&item.month===2).length===1&&state.summaries.length===1,'Month two contains one salary and exactly one closed-month summary');
  check(state.courses[0].remaining===1&&!state.skills.includes('finance'),'A two-month course remains incomplete after the first advance');
  before=state;await click('[data-life-action="advance"]');state=await life();
  check(state.month===2&&state.cash===before.cash&&!await query('dialog[open]'),'The new month cannot advance again until its activities are handled');

  await visit('market');await click('[data-life-basket="essential"]');await chooseEvent('keep');
  await click('[data-life-action="advance"]');await confirmPreview();state=await life();
  check(state.month===3&&state.skills.includes('finance')&&state.courses[0].completedMonth===3&&state.job==='assistant','Two advances finish the qualification while retaining the existing job');
  await visit('careers');before=await life();await click('[data-life-job="analyst"]');state=await life();
  check(state.job==='analyst'&&state.cash===before.cash&&state.monthly.income===160000,'A qualified applicant can change jobs without receiving an extra current-month salary');
  check(await query('.life-feedback','el.textContent.includes("transporte")&&el.textContent.includes("próximo mês")'),'Career feedback explains transport costs and the future salary effect');
  await screenshot('life-career-desktop.png');
  await visit('market');await click('[data-life-basket="essential"]');await chooseEvent('keep');
  await click('[data-life-action="advance"]');await confirmPreview();state=await life();
  check(state.month===4&&state.monthly.income===340000&&state.debts.every(debt=>debt.balance===0),'The approved salary starts next month and three installments settle both short loans');
  await visit('bank');before=await life();const risky=state.investments.find(item=>item.fund==='risky');await click(`[data-life-redeem="${risky.id}"]`);state=await life();
  check(state.cash===before.cash+risky.value&&!state.investments.some(item=>item.id===risky.id)&&wealth(state)===wealth(before),'Redeeming a fluctuating position returns its actual value without duplicating capital');
  await moveMoney('1000,00');state=await life();
  check(state.completedMissions.includes('reserve')&&(await stored()).awards['life-mission-reserve']?.xp===100,'A reserve covering current essential costs completes its verified mission');
  const reserveXP=await xp();await moveMoney('500,00','reserve','withdraw');state=await life();
  check(state.completedMissions.includes('reserve')&&await xp()===reserveXP,'Using a reserve does not erase its achievement or duplicate XP');
  await screenshot('life-bank-desktop.png');

  for(let month=4;month<=6;month++){
    await visit('market');await click('[data-life-basket="essential"]');
    state=await life();const choice={reserve:'plan',community:'learn',repair:'cash',career:'keep',qualification:'keep',course:'later',debt:'keep'}[state.event.kind];
    await chooseEvent(choice);await click('[data-life-action="advance"]');await confirmPreview();
  }
  state=await life();
  check(state.month===7&&state.summaries.length===6&&state.completedMissions.includes('six-months'),'Six completed months create six summaries and a planning achievement');
  await visit('bank');await moveMoney('5900,00','goal');state=await life();
  check(state.goalSaved===600000,'Long-term goal funding uses saved resources rather than virtual XP or coins');
  await visit('home');before=await life();await click('[data-life-action="buyGoal"]');await confirmPreview();state=await life();
  check(state.goalAchieved&&state.goalSaved===0&&state.assets.some(asset=>asset.id==='goal-motorcycle'&&asset.value===600000)&&wealth(state)===wealth(before),'A funded motorcycle goal converts savings into a tracked asset without inflating net worth');
  const beforeReload=JSON.stringify(state);await reload();
  check(JSON.stringify(await life())===beforeReload,'Character finances, qualification, career and decisions persist after reload');

  for(const place of ['bank','market','mall','university','careers','home']){await visit(place);await overflow(`${place} desktop`);}
  await click('[data-life-back]');if(await query('[data-life-dismiss]'))await click('[data-life-dismiss]');
  await screenshot('life-city-progress-desktop.png');
  await viewport(390,844);await overflow('city mobile');await screenshot('life-city-mobile.png');
  for(const place of ['bank','market','mall','university','careers','home']){await visit(place);await overflow(`${place} mobile`);}
  await click('[data-life-back]');await viewport(320,740);await overflow('city narrow mobile');
  await visit('bank');await overflow('bank narrow mobile');await viewport(1440,1000);
  await verifyBackupAndRestart();
}

async function verifyBackupAndRestart(){
  const expected=await stored();
  await click('#profile-button');await click('[data-export]');
  const exported=await until(async()=>{const names=await readdir(downloads);return names.find(name=>name.endsWith('.json'));},'Life backup download');
  const file=path.join(downloads,exported),backup=JSON.parse(await readFile(file,'utf8'));
  check(backup.format==='finova-backup'&&JSON.stringify(backup.state.life)===JSON.stringify(expected.life),'Profile export includes the entire Life journey');
  await click('#profile-dialog [data-close-dialog]');await upload(file);await until(()=>query('#confirm-dialog','el.open'),'Life restore confirmation');await click('#confirm-dialog [data-confirm]');
  check(JSON.stringify((await stored()).life)===JSON.stringify(expected.life),'A confirmed backup restores the complete Life state');
  const oldLife=await life(),oldXP=await xp();await click('[data-life-new]');await click('dialog[open] [data-life-cancel]');
  check((await life()).id===oldLife.id,'Cancelling a new journey protects the current character');
  await click('[data-life-new]');await confirmPreview();
  check((await stored()).life===null&&await query('.life-onboarding')&&await xp()===oldXP,'Starting a new journey clears only character finances and preserves educational rewards');
  await fill('[data-life-setup] [name="name"]','Caio');await fill('[data-life-setup] [name="goal"]','stability');
  await click('[data-life-setup] [name="avatar"][value="leo"]');await click('[data-life-setup] [name="trajectory"][value="worker"]');await click('[data-life-start]');
  let state=await life();
  check(state.id!==oldLife.id&&state.cash===179000&&state.skills.includes('service'),'Another trajectory has its own salary, fixed costs, skills and starting resources');
  check(await query('.life-goal [role="progressbar"]','el.getAttribute("aria-valuenow")==="45"'),'The stability goal includes available cash in its displayed progress');
  await visit('home');await fill('[data-life-form="budget"] [name="leisure"]','100,00');await fill('[data-life-form="budget"] [name="saving"]','200,00');await click('[data-life-form="budget"] button[type="submit"]');
  check(await xp()===oldXP,'Restarting a character cannot farm the same educational mission reward');
}

try{
  await mkdir(out,{recursive:true});await mkdir(profile,{recursive:true});await mkdir(downloads,{recursive:true});
  report.financialHashesBefore=await financialHashes();
  check(report.financialHashesBefore['dist/life-engine.js']==='5c7d64c9d437b7324a32c256db16c1bbf1402ad66914f005b53ae1f84d8109bd'&&report.financialHashesBefore['dist/life-data.js']==='2fc3117365c39b7401fe7386c71320f1fa4828f9e49d4f8d9cf18882ebad1fea','Financial engine and catalog retain their verified baseline hashes');
  await until(async()=>{const response=await fetch(base);return response.ok;},'local HTTP server',5000);
  browser=spawn(edge,[`--remote-debugging-port=${port}`,`--user-data-dir=${profile}`,'--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-extensions','about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
  let launchError;browser.once('error',error=>launchError=error);
  browser.stderr.on('data',chunk=>report.browserLog=((report.browserLog||'')+String(chunk)).slice(-3000));
  const targets=await until(async()=>{if(launchError)throw launchError;return fetch(`http://127.0.0.1:${port}/json/list`).then(response=>response.json());},'Edge debugger');
  ws=new WebSocket(targets.find(target=>target.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  ws.addEventListener('message',event=>{
    const message=JSON.parse(String(event.data));
    if(message.id){const item=pending.get(message.id);if(!item)return;clearTimeout(item.timer);pending.delete(message.id);if(message.error)item.reject(new Error(JSON.stringify(message.error)));else item.resolve(message.result);return;}
    if(message.method==='Runtime.exceptionThrown')report.errors.push(message.params.exceptionDetails);
    if(message.method==='Runtime.consoleAPICalled'&&message.params.type==='error')report.errors.push(message.params.args);
    if(message.method==='Network.loadingFailed')report.networkFailures.push(message.params);
    if(message.method==='Network.responseReceived'&&message.params.response.status>=400)report.httpErrors.push({url:message.params.response.url,status:message.params.response.status});
  });
  await command('Page.enable');await command('Runtime.enable');await command('Network.enable');
  await command('Emulation.setTimezoneOverride',{timezoneId:'America/Fortaleza'});
  await command('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
  await viewport(1440,1000);await command('Page.navigate',{url:base});await ready();
  await evaluate('localStorage.clear()');await reload();
  await verifySimpleHome();
  await verifyLife();
  report.financialHashesAfter=await financialHashes();
  check(JSON.stringify(report.financialHashesAfter)===JSON.stringify(report.financialHashesBefore),'Financial engine and catalog remain byte-for-byte unchanged');
  check(report.errors.length===0,'No JavaScript runtime or console errors',report.errors);
  check(report.httpErrors.length===0,'No HTTP asset failures',report.httpErrors);
  check(report.networkFailures.length===0,'No failed local asset requests',report.networkFailures);
  report.success=true;
}catch(error){
  report.success=false;report.failure=error.stack;console.error(error.stack);process.exitCode=1;
  if(ws?.readyState===WebSocket.OPEN){try{await screenshot('failure.png');report.page=await evaluate('({url:location.href,text:document.body.innerText.slice(0,16000)})');}catch{}}
}finally{
  await mkdir(out,{recursive:true});await writeFile(path.join(out,'browser-report.json'),JSON.stringify(report,null,2));
  if(ws?.readyState===WebSocket.OPEN){try{await command('Browser.close');}catch{}ws.close();}
  if(browser&&!browser.killed)browser.kill();
  console.log(`Report: ${path.join(out,'browser-report.json')}`);
}


