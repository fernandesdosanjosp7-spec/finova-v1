import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';


// Optional interface check. Uses the installed Edge and Node built-ins only.
const root=fileURLToPath(new URL('../',import.meta.url));
const out=path.join(root,'test-results','finova-life-redesign');
const profile=path.join(root,'.sites',`qa-finova-life-redesign-${process.pid}`);
const base=process.env.QA_BASE_URL||'http://127.0.0.1:4173';
const edge=process.env.QA_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port=Number(process.env.QA_CDP_PORT)||19449;
const smokeOnly=process.argv.includes('--smoke');
const downloads=path.join(out,`downloads-${process.pid}`);
const report={browser:'Microsoft Edge headless / CDP',base,checks:[],screenshots:[],errors:[],networkFailures:[],httpErrors:[]};
const pending=new Map();
let browser,ws,sequence=0,viewportWidth=1440,explanationVerified=false;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));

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
async function click(selector){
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
  await query(selector,`(()=>{el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
}
async function ready(){
  await until(()=>evaluate('document.readyState==="complete"&&!!document.querySelector("#main h1")'),'application ready');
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

async function verifyLife(){
  const links=await evaluate('[...document.querySelectorAll("#sidebar a[data-page]")].map(el=>({page:el.dataset.page,text:el.textContent.trim()}))');
  check(links.length===4&&links.map(item=>item.page).join(',')==='dashboard,life,missoes,conquistas','Only four primary areas remain',links);
  await navigate('dashboard');
  check(!await query('#main .stats-grid,#main .dashboard-columns,#main .welcome-hero'),'Home no longer opens an administrative dashboard');
  await screenshot('home-new-desktop.png');await overflow('new home desktop');
  await click('#sidebar [data-page="life"]');await waitFor('[data-life-setup]');
  check(await query('[data-life-setup] [name="name"]'),'Character creation begins with the character only');
  check(!await query('[data-life-setup] [name="trajectory"]','el&&!!el.getClientRects().length'),'Trajectory choices are not shown before their step');
  await screenshot('setup-step1-desktop.png');
  await viewport(390,844);await screenshot('setup-step1-mobile.png');await overflow('setup mobile');
  await viewport(320,740);await overflow('setup narrow mobile');await viewport(1440,1000);
  await fill('[data-life-setup] [name="name"]','Joana');
  await click('[data-life-setup] [name="avatar"][value="maya"]');await click('[data-life-setup-next]');
  await waitFor('[data-life-setup] [name="trajectory"]');
  check(await evaluate('document.querySelectorAll("[data-life-setup] [name=trajectory]").length')===3,'Three original trajectories are preserved');
  await click('[data-life-setup] [name="trajectory"][value="apprentice"]');await click('[data-life-setup-next]');
  await waitFor('[data-life-setup] [name="goal"]');
  check(await evaluate('document.querySelectorAll("[data-life-setup] [name=goal] option").length')===6,'All six financial goals remain available');
  await fill('[data-life-setup] [name="goal"]','motorcycle');await click('[data-life-start]');await continueOutcome();
  let state=await life();
  check(state.name==='Joana'&&state.avatar==='maya'&&state.trajectory==='apprentice'&&state.goal==='motorcycle','Wizard choices persist in the existing local save');
  check(state.cash===130000&&state.month===1&&state.year===2026,'Redesign preserves initial salary and fixed-expense calculations');
  await openCity();
  check(await evaluate('new Set([...document.querySelectorAll("[data-life-place]")].map(el=>el.dataset.lifePlace)).size')===6,'All six establishments remain reachable');
  check(!await query('#main .life-stat-grid,#main .life-aside,#main .life-chart'),'City shows the map without simultaneous finances, narratives or graphs');
  await screenshot('city-desktop.png');await overflow('city desktop');
  await query('[data-life-place="bank"]','(el.focus(),true)');await key('Enter');await waitFor('[data-life-place-panel="bank"]');
  check(await query('[data-life-place-panel="bank"]'),'The map remains keyboard operable');
  await click('#sidebar [data-page="life"]');await waitFor('.life-city-map');
  check(await query('.life-city-map'),'Clicking the active City navigation returns from a place to the map');
  if(smokeOnly)return;

  await openTask('home','budget','[data-life-form="budget"]');
  const beforeBudget=await life();
  await fill('[data-life-form="budget"] [name="leisure"]','0,00');await fill('[data-life-form="budget"] [name="saving"]','200,00');
  await click('[data-life-form="budget"] button[type="submit"]');
  check((await life()).monthly.budget.leisure===0&&(await life()).monthly.budget.saving===20000&&(await life()).cash===beforeBudget.cash,'Planning remains separate from money movements and accepts zero leisure');
  await verifyOutcome();await continueOutcome();
  await openTask('home','budget','[data-life-form="budget"]');
  check(await query('[data-life-form="budget"] [name="leisure"]','Number(el.value.replace(",","."))===0'),'A zero-value budget is not replaced by a default after reopening');
  await openTask('bank','credit','[data-life-form="credit"]');
  let before=await life();
  await fill('[data-life-form="credit"] [name="principal"]','1000,00');await fill('[data-life-form="credit"] [name="months"]','3');await fill('[data-life-form="credit"] [name="rate"]','200');
  await click('[data-life-credit-compare]');await continueOutcome();
  state=await life();
  check(state.learning.creditCompared&&state.cash===before.cash&&state.debts.length===0,'Comparing loans is educational and never silently borrows');
  await ensureTask('bank','credit','[data-life-form="credit"]');
  check(await query('[data-life-form="credit"] [name="months"]','el.value==="3"'),'Comparison preserves the selected term');
  const compareXP=await xp();await click('[data-life-credit-compare]');await continueOutcome();
  check(await xp()===compareXP,'Repeating an educational comparison cannot farm XP');
  await ensureTask('bank','credit','[data-life-form="credit"]');
  await click('[data-life-form="credit"] button[type="submit"]');
  check(await query('[data-life-dialog]','el.open&&el.textContent.includes("1.040,27")'),'Credit preview still displays total cost before authorization');
  check((await life()).debts.length===0,'Opening the preview has no financial consequence');
  await click('dialog[open] [data-life-cancel]');
  check((await life()).cash===before.cash&&(await life()).debts.length===0,'Cancelling a loan preserves cash and debts');
  await click('[data-life-form="credit"] button[type="submit"]');await confirmPreview();state=await life();
  check(state.cash===230000&&sum(state.debts,'balance')===100000&&wealth(state)===wealth(before),'Authorized credit adds matching cash and liability without creating wealth');
  await verifyOutcome();await continueOutcome();

  await openTask('market',null,'[data-life-basket="essential"]');before=await life();
  await click('[data-life-basket="essential"]');state=await life();
  check(state.cash===before.cash-25000&&state.monthly.groceries==='essential','The essential basket keeps its original cost and monthly limit');
  await verifyOutcome();await continueOutcome();
  await openTask('mall',['product-headphones','headphones'],'[data-life-buy="headphones"][data-life-payment="installment"]');before=await life();
  await click('[data-life-buy="headphones"][data-life-payment="installment"]');
  check((await life()).debts.length===1,'Product payment choices still wait for explicit confirmation');
  await confirmPreview();state=await life();
  check(state.cash===before.cash&&sum(state.debts,'balance')===124000&&state.purchases.includes('headphones'),'Installment purchase preserves its real principal and future schedule');
  check(wealth(state)===wealth(before)-12000,'Product depreciation is preserved by the UI redesign');
  await continueOutcome();

  await openTask('university',['course-finance','finance'],'[data-life-course="finance"]');before=await life();
  await click('[data-life-course="finance"]');check((await life()).cash===before.cash,'Reviewing tuition does not charge it');
  await confirmPreview();state=await life();
  check(state.cash===before.cash-18000&&state.courses[0].remaining===2&&state.job==='assistant','Courses retain their cost, duration and no automatic raise');
  await continueOutcome();
  await openTask('university',['compound','interest'],'[data-life-compound="12100"]');
  const beforeWrong=await xp();await click('[data-life-compound="12000"]');
  check(!(await life()).learning.compound&&await xp()===beforeWrong,'An incorrect response cannot earn the learning reward');await continueOutcome();
  await ensureTask('university',['compound','interest'],'[data-life-compound="12100"]');await click('[data-life-compound="12100"]');
  check((await life()).learning.compound&&(await stored()).awards['life-mission-compound']?.xp===50,'The interest activity remains functional and rewards once');await continueOutcome();

  await openTask('bank','transfer','[data-life-form="transfer"]');before=await life();
  await moveMoney('300,00');await continueOutcome();
  check((await life()).reserve===30000&&wealth(await life())===wealth(before),'Saving moves existing resources instead of generating money');
  await openTask('bank','invest','[data-life-form="invest"]');
  await fill('[data-life-form="invest"] [name="amount"]','100,00');await fill('[data-life-form="invest"] [name="fund"]','stable');await click('[data-life-form="invest"] button[type="submit"]');await continueOutcome();
  await ensureTask('bank','invest','[data-life-form="invest"]');
  await fill('[data-life-form="invest"] [name="amount"]','100,00');await fill('[data-life-form="invest"] [name="fund"]','risky');await click('[data-life-form="invest"] button[type="submit"]');await continueOutcome();
  state=await life();check(state.investments.length===2&&state.cash===137000,'Both investment scenarios allocate the original amounts');

  await openMonthlySituation();
  const options=await evaluate('document.querySelectorAll(".zen-story-options [data-life-event]").length');
  check(options>=2&&options<=3,'The monthly narrative presents only two or three immediate choices',options);
  await screenshot('decision-desktop.png');before=await life();await click('[data-life-event="cash"]');state=await life();
  check(state.event.resolved&&state.cash===before.cash-45000,'A narrative decision applies the original financial consequence');
  await verifyOutcome();await screenshot('consequence-desktop.png');await continueOutcome();
  await advanceMonth();state=await life();
  check(state.month===2&&state.cash===149003&&state.debts.reduce((total,d)=>total+d.balance,0)===83483,'Monthly advance keeps the original salary, expenses and amortization');
  check(state.history.filter(item=>item.kind==='income'&&item.month===2).length===1&&state.courses[0].remaining===1,'Salary is not duplicated and education advances exactly one month');
  check(state.investments.find(item=>item.fund==='stable')?.value===10050&&state.investments.find(item=>item.fund==='risky')?.value===9200,'Investments still expose an actual hypothetical loss and gain');
  await continueOutcome();
  await openTask('market',null,'[data-life-basket="essential"]');await click('[data-life-basket="essential"]');await continueOutcome();
  await openMonthlySituation();await click('[data-life-event="keep"]');await continueOutcome();await advanceMonth();await continueOutcome();state=await life();
  check(state.month===3&&state.skills.includes('finance')&&state.job==='assistant','Qualification completes after two periods without changing jobs automatically');
  await openTask('careers',['job-analyst','analyst'],'[data-life-job="analyst"]');before=await life();await click('[data-life-job="analyst"]');state=await life();
  check(state.job==='analyst'&&state.cash===before.cash&&state.monthly.income===160000,'Career eligibility and next-month salary timing are preserved');await continueOutcome();

  const saved=JSON.stringify(await life());await reload();
  check(JSON.stringify(await life())===saved,'A reload preserves finances, career, skills and decisions');
  await click('#sidebar [data-page="dashboard"]');
  check(await query('.zen-home-continue','el.textContent.includes("Continuar minha vida")'),'Home has the requested single primary action');
  check(!await query('#main .life-chart,#main .life-stat-grid,#main .stats-grid'),'Home keeps detailed financial graphs and indicators out of the way');
  await screenshot('home-desktop.png');await overflow('home desktop');
  await click('#sidebar [data-page="missoes"]');
  const challengeCount=await evaluate('[...document.querySelectorAll(".zen-challenge")].filter(el=>el.getClientRects().length).length');
  check(challengeCount>0&&challengeCount<=3,'Challenges show at most three missions at once',challengeCount);
  await screenshot('challenges-desktop.png');
  await click('#sidebar [data-page="conquistas"]');await waitFor('#main h1');
  check(!await query('#main .stats-grid,#main .dashboard-columns'),'Progress is focused on learning and an optional financial summary');
  await screenshot('progress-desktop.png');await overflow('progress desktop');
  for(const width of [390,320]){
    await viewport(width,width===390?844:740);
    for(const page of ['dashboard','life','missoes','conquistas']){await click(`#sidebar [data-page="${page}"]`);await pause(120);await overflow(`${page} ${width}px`);}
    if(width===390){await click('#sidebar [data-page="dashboard"]');await screenshot('home-mobile.png');await openCity();await screenshot('city-mobile.png');}
  }
  await viewport(1440,1000);await openCity();
  for(const [place,task,selector] of [['bank','transfer','[data-life-form="transfer"]'],['market',null,'[data-life-basket]'],['mall',['product-phone','phone'],'[data-life-buy="phone"]'],['university',['course-digital','digital'],'[data-life-course="digital"]'],['careers',['job-support','support'],'[data-life-job="support"]'],['home','budget','[data-life-form="budget"]']]){
    await openTask(place,task,selector);await overflow(`${place} task desktop`);
    await viewport(390,844);await overflow(`${place} task mobile`);await viewport(1440,1000);
  }
  await verifyBackup();
}

async function continueOutcome(){if(await query('[data-life-continue]')){await click('[data-life-continue]');await pause(80);}}
async function verifyOutcome(){
  check(await query('[data-life-continue]'),'A consequence has one clear Continue action');
  const detail=await query('.zen-explanation','el?.tagName==="DETAILS"?{present:true,open:el.open}:el?{present:true,open:!!el.querySelector("details[open]")}:null');
  check(detail?.present&&!detail.open,'Pedagogical explanations stay collapsed until requested',detail);
  if(!explanationVerified){
    const previous=JSON.stringify(await stored());
    await click('.zen-explanation summary');
    check(await query('.zen-explanation summary','el.closest("details").open'),'The explanation opens when explicitly requested');
    await click('.zen-explanation summary');
    check(JSON.stringify(await stored())===previous,'Opening an explanation cannot repeat its financial transaction');
    explanationVerified=true;
  }
}
async function openCity(){
  await continueOutcome();await click('#sidebar [data-page="life"]');await waitFor('.life-city-map');
}
async function openTask(place,task,selector){
  await openCity();await click(`[data-life-place="${place}"]`);await waitFor(`[data-life-place-panel="${place}"]`);
  if(selector&&await query(selector,'el&&!!el.getClientRects().length'))return;
  if(task){
    const choices=Array.isArray(task)?task:[task];
    for(const id of choices){if(await query(`[data-life-task="${id}"]`)){await click(`[data-life-task="${id}"]`);if(selector)await waitFor(selector);return;}}
  }
  if(selector)await waitFor(selector);
}
async function ensureTask(place,task,selector){if(!await query(selector,'el&&!!el.getClientRects().length'))await openTask(place,task,selector);}
async function openMonthlySituation(){
  await openCity();
  if(await query('[data-life-next]'))await click('[data-life-next]');
  else if(await query('[data-life-story]'))await click('[data-life-story]');
  await waitFor('[data-life-event]');
}
async function advanceMonth(){
  await openCity();
  if(await query('[data-life-next]'))await click('[data-life-next]');
  else await click('[data-life-action="advance"]');
  if(await query('dialog[open] [data-life-confirm]'))await confirmPreview();
  await waitFor('[data-life-continue]');
}
async function verifyBackup(){
  const expected=await stored();await click('#profile-button');await click('[data-export]');
  const exported=await until(async()=>{const names=await readdir(downloads);return names.find(name=>name.endsWith('.json'));},'backup download');
  const file=path.join(downloads,exported),backup=JSON.parse(await readFile(file,'utf8'));
  check(backup.format==='finova-backup'&&JSON.stringify(backup.state.life)===JSON.stringify(expected.life),'Profile backup still contains the complete existing journey');
  await click('#profile-dialog [data-close-dialog]');await upload(file);await until(()=>query('#confirm-dialog','el.open'),'restore confirmation');await click('#confirm-dialog [data-confirm]');
  check(JSON.stringify((await stored()).life)===JSON.stringify(expected.life),'Confirmed import restores the journey without financial changes');
  for(const route of ['modulos','quizzes','historias','tutor','financeiro','investir']){await navigate(route);check(await query('#main h1'),`Existing feature remains available: ${route}`);}
}

try{
  await mkdir(out,{recursive:true});await mkdir(profile,{recursive:true});await mkdir(downloads,{recursive:true});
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
  await verifyLife();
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


