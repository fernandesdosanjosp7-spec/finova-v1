import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {modules,stories} from '../dist/academy-content.js';

// Optional interface check. Uses the installed Edge and Node built-ins only.
const root=fileURLToPath(new URL('../',import.meta.url));
const out=path.join(root,'test-results','finova-v2');
const profile=path.join(root,'.sites',`qa-finova-v2-${process.pid}`);
const base=process.env.QA_BASE_URL||'http://127.0.0.1:4173';
const edge=process.env.QA_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port=Number(process.env.QA_CDP_PORT)||19447;
const supplemental=process.argv.includes('--supplemental');
const downloads=path.join(out,`downloads-${process.pid}`);
const report={browser:'Microsoft Edge headless / CDP',base,checks:[],screenshots:[],errors:[],networkFailures:[],httpErrors:[]};
const pending=new Map();
let browser,ws,sequence=0,viewportWidth=1440;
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
const query=(selector,expression='!!el')=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});return ${expression}})()`);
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
  await evaluate('window.scrollTo({top:0,behavior:"instant"})');await pause(200);
  const {data}=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(path.join(out,name),Buffer.from(data,'base64'));report.screenshots.push(name);
}

async function transfer(amount,target='savings',direction='save'){
  await fill('[data-sim-transfer] [name="amount"]',amount);
  await fill('[data-sim-transfer] [name="target"]',target);
  await click(`[data-sim-transfer] [name="direction"][value="${direction}"]`);
}
async function verifySimulator(){
  await navigate('simulador');await waitFor('[data-sim-action="salary"]');
  await click('[data-sim-action="salary"]');
  check((await stored()).simulator.cash===200000,'Salary credits exactly R$ 2.000 virtual');
  check(!await query('[data-sim-action="salary"]'),'Salary cannot be received twice in one month');
  await click('[data-sim-bill="rent"]');
  check(await query('[data-sim-bill="rent"]','el.disabled'),'A paid essential bill cannot be charged twice');
  await click('[data-sim-bill="food"]');await click('[data-sim-bill="transport"]');
  check((await stored()).simulator.cash===75000,'Three essential bills deduct R$ 1.250');
  await click('[data-sim-event="cash"]');
  check((await stored()).simulator.cash===57000,'Unexpected event deducts its displayed cost');
  await fill('[data-sim-invest] [name="amount"]','100,00');
  await click('[data-sim-invest] [name="risk"][value="risky"]');
  await click('[data-sim-invest] button[type="submit"]');
  check((await stored()).simulator.cash===55800&&await query('.sim-loss'),'Risky investment exposes a real simulated loss');
  await transfer('500,00');
  let state=await stored();
  check(state.simulator.cash===5800&&state.simulator.savings===50000,'Saving transfers money without inflating assets');
  await transfer('9999,00');state=await stored();
  check(state.simulator.cash===5800&&state.simulator.savings===50000&&await query('.sim-feedback.error'),'Insufficient transfer is rejected with feedback');
  await click('[data-sim-action="next"]');state=await stored();
  check(state.simulator.month===2&&state.simulator.monthsCompleted===1&&state.simulator.cash===5800,'Month close preserves balances and advances the calendar');
  check(state.awards['sim-month-1']?.xp===80&&state.awards['sim-month-1']?.coins===25,'Month completion earns its advertised reward once');
  check(await query('.sim-diagnosis'),'Month close shows an educational diagnosis');
  await reload();state=await stored();
  check(state.simulator.month===2&&state.simulator.savings===50000,'Simulator progress persists after reload');
  await click('[data-sim-action="salary"]');await click('[data-sim-purchase="headphones"]');
  check((await stored()).simulator.cash===180800,'An optional purchase has a visible financial consequence');
  for(const id of ['rent','food','transport'])await click(`[data-sim-bill="${id}"]`);
  await transfer('220,00','reserve');await click('[data-sim-event="reserve"]');state=await stored();
  check(state.simulator.reserve===0&&state.simulator.cash===33800&&state.simulator.eventResolved,'Emergency reserve pays an unexpected expense without charging cash twice');
  await screenshot('simulator-desktop.png');
  const before=Object.keys(state.awards).length;
  await navigate('dashboard');await navigate('simulador');
  check(Object.keys((await stored()).awards).length===before,'Revisiting activities does not create duplicate rewards');
}

async function answerQuiz(module,wrongFirst=false,allWrong=false){
  for(const [index,question] of module.questions.entries()){
    await until(()=>query('[data-academy-focus]',`el.textContent===${JSON.stringify(question.prompt)}`),`question ${question.id}`);
    check(await query('[data-academy-next]','el.disabled'),`Quiz requires an answer: ${question.id}`);
    const wrong=allWrong||(wrongFirst&&index===0);
    await click(`[data-academy-option="${wrong?(question.answer+1)%question.options.length:question.answer}"]`);
    check(await query(`.academy-feedback.${wrong?'attention':'good'}`),`Quiz explains ${wrong?'incorrect':'correct'} choice: ${question.id}`);
    check(await query('[data-academy-option]','el.disabled'),`Answered alternatives cannot be changed: ${question.id}`);
    await click('[data-academy-next]');
  }
  await waitFor('.academy-result');
}
async function verifyAcademy(){
  const module=modules[0];
  await navigate('modulos');await waitFor('[data-academy-module="0"]');
  check(await evaluate('document.querySelectorAll("[data-academy-module]").length')===5,'Learning path contains five progressive modules');
  check(await query('[data-academy-module="1"]','el.disabled'),'The next module starts locked');
  await click('[data-academy-module="0"]');
  check(await query('[data-academy-exercise]','el.disabled'),'Practical exercise requires both lessons');
  await click('[data-academy-complete-lesson]');
  await click('[data-academy-complete-lesson]');
  let state=await stored();
  check(state.learning.lessons.includes('steps:0')&&state.learning.lessons.includes('steps:1'),'Finishing lessons records real reading progress');
  await click(`[data-academy-exercise-option="${(module.exercise.answer+1)%module.exercise.options.length}"]`);
  check(!((await stored()).learning.exercises.includes(module.id))&&await query('.academy-feedback.attention'),'Incorrect exercise explains the choice without completing it');
  await click('[data-academy-exercise-retry]');await click(`[data-academy-exercise-option="${module.exercise.answer}"]`);
  check((await stored()).learning.exercises.includes(module.id),'Correct practical exercise earns completion');
  await click('[data-academy-quiz="0"]');await answerQuiz(module,true);
  state=await stored();
  check(state.learning.quizResults[module.id]?.score===3&&state.learning.answers.length===3,'Quiz records score and rewards only correct answers');
  await screenshot('quiz-result-desktop.png');
  await click('[data-academy-result-back]');
  check(await query('[data-academy-module="1"]','!el.disabled'),'Lessons, exercise and a passing quiz unlock the next module');
  const before=Object.keys((await stored()).awards).length;
  await click('[data-academy-module="0"]');await click('[data-academy-complete-lesson]');
  check(Object.keys((await stored()).awards).length===before,'Reviewing a lesson never duplicates XP');
  await click('[data-academy-quiz="0"]');await answerQuiz(module);
  state=await stored();
  check(state.learning.quizResults[module.id].score===4&&state.learning.answers.length===4,'Retry improves the best result and records the previously missed answer');
  check(await query('.academy-result-stats','el.textContent.includes("+10")'),'Quiz retry reports XP only for the new correct answer');
  const masteredRewards=Object.keys(state.awards).filter(id=>id.startsWith('answer-')).length;
  await click('[data-academy-quiz="0"]');await answerQuiz(module,false,true);
  state=await stored();
  check(state.learning.quizResults[module.id].score===4&&Object.keys(state.awards).filter(id=>id.startsWith('answer-')).length===masteredRewards,'A weaker retry preserves the best score and adds no answer rewards');
  await reload();state=await stored();
  check(state.learning.quizResults[module.id].score===4&&state.learning.lessons.length===2,'Lesson and quiz progress survive reload');
}

async function verifyStoriesAndTutor(){
  await navigate('historias');await click(`[data-academy-story="${stories[0].id}"]`);
  await click('[data-story-choice="0"]');
  let state=await stored();
  check(state.learning.stories[stories[0].id]?.choice===0&&await query('.academy-feedback'),'Story choice produces an explanation and persistent progress');
  const consequence=await query('.academy-feedback','el.textContent');
  const award=state.awards[`story-${stories[0].id}`];
  await click('[data-story-choice="1"]');state=await stored();
  check(await query('.academy-feedback',`el.textContent!==${JSON.stringify(consequence)}`),'Different story choices show different consequences');
  check(JSON.stringify(state.awards[`story-${stories[0].id}`])===JSON.stringify(award),'Exploring another story ending does not duplicate rewards');
  await screenshot('story-desktop.png');
  await navigate('tutor');
  check(await query('.tutor-header','el.textContent.includes("Respostas programadas")&&el.textContent.includes("sem IA")'),'Tutor clearly identifies its programmed answers');
  await fill('#tutor-input','O que é inflação?');await click('[data-tutor-form] button[type="submit"]');
  check(await query('.tutor-log .tutor-answer:last-child','el.textContent.includes("nível geral de preços")&&el.querySelector("a")?.hash==="#modulos"'),'Tutor matches accented concepts and suggests related content');
  await fill('#tutor-input','<img src=x onerror="window.qaInjection=true">');await click('[data-tutor-form] button[type="submit"]');
  check(!await query('.tutor-question img')&&!await evaluate('!!window.qaInjection'),'Tutor safely renders user input as text');
  check(await query('.tutor-log .tutor-answer:last-child','el.textContent.includes("Ainda não tenho uma resposta programada")'),'Tutor gives an honest fallback for unknown questions');
  await screenshot('tutor-desktop.png');
}

async function key(value,modifiers=0){
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:value,code:value,modifiers,windowsVirtualKeyCode:value==='Escape'?27:value==='Tab'?9:0});
  await command('Input.dispatchKeyEvent',{type:'keyUp',key:value,code:value,modifiers});await pause(80);
}
async function upload(file){
  const target=await command('Runtime.evaluate',{expression:'document.querySelector("#import-file")'});
  await command('DOM.setFileInputFiles',{objectId:target.result.objectId,files:[file]});await pause(100);
}
async function verifyShellAndLegacy(){
  await navigate('dashboard');await click('#profile-button');
  await fill('#profile-dialog [name="name"]','<b>Pedro</b>');await fill('#profile-dialog [name="goal"]','5');
  await click('#profile-form button[type="submit"]');
  check((await stored()).profile.name==='<b>Pedro</b>'&&!await query('#main h1 b')&&await query('#main h1','el.textContent.includes("<b>Pedro</b>")'),'Personalized greeting renders names as safe text');
  await click('#profile-button');await fill('#profile-dialog [name="name"]','Pedro');await click('#profile-form button[type="submit"]');
  check((await stored()).profile.goal===5&&await query('#profile-button','el.textContent==="PE"'),'Profile name and daily goal are saved');
  await navigate('modulos');await click('[data-academy-module="0"]');await click('[data-academy-complete-lesson]');
  await navigate('dashboard');
  const expected=await stored();
  await click('#profile-button');await click('[data-export]');
  const exported=await until(async()=>{const names=await readdir(downloads);return names.find(name=>name.endsWith('.json'));},'backup download');
  const backup=JSON.parse(await readFile(path.join(downloads,exported),'utf8'));
  check(backup.format==='finova-backup'&&backup.version===2&&JSON.stringify(backup.state)===JSON.stringify(expected),'Exported JSON contains the complete saved platform progress');
  await fill('#profile-dialog [name="name"]','Nome temporário');await click('#profile-form button[type="submit"]');
  await upload(path.join(downloads,exported));await until(()=>query('#confirm-dialog','el.open'),'restore confirmation');
  await click('#confirm-dialog [data-cancel]');
  check((await stored()).profile.name==='Nome temporário','Cancelling backup restore preserves existing progress');
  await upload(path.join(downloads,exported));await until(()=>query('#confirm-dialog','el.open'),'restore confirmation');
  await click('#confirm-dialog [data-confirm]');
  check(JSON.stringify(await stored())===JSON.stringify(expected),'Confirmed backup restore recovers profile, lessons and rewards exactly');
  await writeFile(path.join(out,'invalid-backup.json'),'not a json document');await upload(path.join(out,'invalid-backup.json'));
  check(await query('#toast','el.textContent.includes("não é um JSON válido")')&&JSON.stringify(await stored())===JSON.stringify(expected),'Malformed backup is rejected without losing progress');
  await click('#activity-button');
  check(await query('#activity-dialog','el.open&&el.textContent.includes("Lição:")'),'Notification history includes completed activities');
  await key('Escape');check(await query('#activity-dialog','!el.open'),'Dialogs close with Escape');

  await viewport(390,844);await navigate('dashboard');
  check(await query('#sidebar','el.inert'),'Closed mobile navigation is excluded from keyboard focus');
  await click('#menu-toggle');
  check(await query('#menu-toggle','el.getAttribute("aria-expanded")==="true"')&&await query('#main','el.inert')&&await query('#sidebar','!el.inert'),'Mobile menu exposes its state and isolates page content');
  await evaluate('document.querySelector("#sidebar a:last-of-type");[...document.querySelectorAll("#sidebar a")].at(-1).focus()');
  await key('Tab');
  check(await evaluate('document.activeElement===document.querySelector("#sidebar a")'),'Mobile menu wraps keyboard focus');
  await key('Escape');
  check(await query('#menu-toggle','el.getAttribute("aria-expanded")==="false"&&document.activeElement===el')&&await query('#sidebar','el.inert'),'Escape closes mobile menu and returns focus');
  await click('#menu-toggle');await click('#sidebar [data-page="modulos"]');
  check(await query('#sidebar','el.inert')&&await query('#main','!el.inert')&&await evaluate('location.hash==="#modulos"'),'Choosing a mobile navigation item closes the drawer');
  await navigate('dashboard');await overflow('updated dashboard mobile');await screenshot('dashboard-mobile.png');
  await viewport(320,740);await overflow('updated dashboard narrow mobile');
  await viewport(1440,1000);await overflow('updated dashboard desktop');await screenshot('dashboard-desktop.png');
  for(const route of ['financeiro','investir']){
    await navigate(route);await waitFor(route==='financeiro'?'[data-finance-action="add"]':'[data-invest-step="0"]');
    await overflow(`preserved ${route} desktop`);await screenshot(`${route}-desktop.png`);
    await viewport(390,844);await overflow(`preserved ${route} mobile`);await screenshot(`${route}-mobile.png`);await viewport(1440,1000);
  }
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
  check(await query('#main h1'),'Dashboard heading renders');
  check(await query('[data-total-xp]','el.textContent.includes("0")'),'A new student starts with zero XP');
  await overflow('dashboard desktop');await screenshot('dashboard-desktop.png');

  // Activity-flow checks are below; the dedicated browser profile protects user data.
  if(!supplemental){await verifySimulator();await verifyAcademy();await verifyStoriesAndTutor();}

  const routes=['modulos','simulador','quizzes','missoes','historias','ranking','conquistas','tutor','dashboard'];
  if(!supplemental){
    for(const route of routes){await navigate(route);check(await query('#main h1'),`Route opens: ${route}`);await overflow(`${route} desktop`);}
    await viewport(390,844);await navigate('dashboard');await screenshot('dashboard-mobile.png');
    for(const route of routes){await navigate(route);await overflow(`${route} mobile`);}
    await viewport(320,740);await navigate('dashboard');await overflow('dashboard narrow mobile');await viewport(1440,1000);
  }
  await verifyShellAndLegacy();
  check(report.errors.length===0,'No JavaScript runtime or console errors',report.errors);
  check(report.httpErrors.length===0,'No HTTP asset failures',report.httpErrors);
  report.success=true;
}catch(error){
  report.success=false;report.failure=error.stack;console.error(error.stack);process.exitCode=1;
  if(ws?.readyState===WebSocket.OPEN){try{await screenshot('failure.png');report.page=await evaluate('({url:location.href,text:document.body.innerText.slice(0,12000)})');}catch{}}
}finally{
  const reportFile=supplemental?'supplemental-report.json':'browser-report.json';
  await mkdir(out,{recursive:true});await writeFile(path.join(out,reportFile),JSON.stringify(report,null,2));
  if(ws?.readyState===WebSocket.OPEN){try{await command('Browser.close');}catch{}ws.close();}
  if(browser&&!browser.killed)browser.kill();
  console.log(`Report: ${path.join(out,reportFile)}`);
}
