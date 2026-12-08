import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';


// Optional interface check. Uses the installed Edge and Node built-ins only.
const root=fileURLToPath(new URL('../',import.meta.url));
const capturesOnly=process.argv.includes('--captures');
const interfaceOnly=process.argv.includes('--interface');
const out=path.join(root,'test-results',capturesOnly?'finova-simple-final':interfaceOnly?'finova-simple-interface':'finova-bottom-navigation');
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

async function verifyTrail(){
 const {nodes}=await import('../dist/trail-content.js');const {questionsFor}=await import('../dist/trail-engine.js');
 await navigate('financeiro');
 const arrival=await evaluate(`new Promise(resolve=>{addEventListener('hashchange',()=>{const positions=[scrollY];let count=0;function sample(){positions.push(scrollY);if(++count<8)requestAnimationFrame(sample);else{const r=document.querySelector('[aria-current="step"]').getBoundingClientRect();resolve({positions,top:r.top,bottom:r.bottom,height:innerHeight});}}requestAnimationFrame(sample);},{once:true});location.hash='modulos';})`);
 check(Math.max(...arrival.positions)-Math.min(...arrival.positions)<1,'Journey opens without animated scrolling');check(arrival.top>100&&arrival.bottom<arrival.height-100,'Current activity is immediately visible');
 check(await evaluate('document.querySelectorAll("[data-node]").length===96'),'96 steps preserved');
 await click('[data-node="s1u1-lesson"]');await click('[data-finish]');await click('[data-proceed]');
 check(await query('[data-question-title]','el.textContent.includes("primeiro passo")'),'Concept leads directly into practice');
 check(await query('.trail-question-counter','el.textContent.includes("DE 5")'),'Five questions in one practice lesson');
 const prompt=await query('[data-question-title]','el.textContent');
 await click('[data-option="1"]');check(await query('.is-retry','el.textContent.includes("Tudo bem errar")'),'Wrong answer gives supportive inline feedback');
 check(await query('[data-question-title]',`el.textContent===${JSON.stringify(prompt)}`),'Question stays visible after a mistake');
 await click('[data-option="0"]');check(await query('.is-correct','el.textContent.includes("tentou de novo")'),'Correct retry recognizes persistence');
 check(await query('[data-question-title]',`el.textContent===${JSON.stringify(prompt)}`),'Correct answer stays on the same question');
 check(!((await stored()).awards['trail-s1u1-practice']),'Intermediate answer does not complete the lesson');
 await screenshot('answer-inline.png');await click('[data-proceed]');
 check(await query('[data-question-title]',`el.textContent!==${JSON.stringify(prompt)}`),'One continue advances to the next question');
 async function answerQuestion(q){if(q.numeric){await fill('#trail-value',String(q.answer));await evaluate('document.querySelector("[data-answer-form]").requestSubmit()');}else await click('[data-option="'+q.answer+'"]');await waitFor('.is-correct');}
 const qs=questionsFor(nodes[1]);
 for(let i=1;i<4;i++){await answerQuestion(qs[i]);await click('[data-proceed]');}
 check((await stored()).trail.drafts['s1u1-practice'].step===4,'Fourth answer persists');
 await reload();await waitFor('.trail-shell');await click('[data-node="s1u1-practice"]');
 check(await query('.trail-question-counter','el.textContent.includes("QUESTÃO 5 DE 5")'),'Reload resumes at the fifth question');
 await answerQuestion(qs[4]);
 check(!!(await stored()).awards['trail-s1u1-practice'],'Final answer saves completion and rewards automatically');
 check(await query('.trail-inline-reward','el.textContent.includes("Lição concluída")'),'Completion appears inside the same feedback');
 check(!await query('.trail-completion'),'No second celebration page');
 await viewport(390,844);await overflow('inline feedback mobile');await screenshot('answer-inline-mobile.png');await viewport(1440,1000);
 await click('[data-proceed]');
 check(await query('.trail-question-counter','el.textContent.includes("QUESTÃO 1 DE 3")'),'One continue goes directly to the three-question simulation');
 const sims=questionsFor(nodes[2]);for(let i=0;i<sims.length;i++){await answerQuestion(sims[i]);await click('[data-proceed]');}
 check(await query('.trail-question-counter','el.textContent.includes("QUESTÃO 1 DE 5")'),'Simulation goes directly to the five-question review');
 await click('[data-back]');
 for(const width of [1440,768,390,320]){await viewport(width,900);await overflow(String(width));}
 await viewport(1440,1000);await screenshot('trail-desktop.png');await click('#trail-theme');await screenshot('trail-dark.png');await viewport(390,844);await screenshot('trail-mobile.png');
 await click('[data-node="s1u1-review"]');await overflow('mobile lesson');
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
  await verifyTrail();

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


