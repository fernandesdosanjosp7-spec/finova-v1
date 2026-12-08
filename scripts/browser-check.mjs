import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {levels} from '../dist/questions.js';

const root=path.resolve('.');
const out=path.join(root,'test-results');
const downloads=path.join(out,'downloads',String(Date.now()));
const profile=path.join(root,'.sites','qa-browser');
const port=19337;
const base=process.env.QA_BASE_URL||'http://127.0.0.1:4173';
const edge=process.env.QA_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const report={browser:'Edge headless via CDP',base,checks:[],errors:[],networkFailures:[],screenshots:[]};
let browser,ws,sequence=0,viewportWidth=1440;
const pending=new Map();
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,label,limit=15000){const start=Date.now();let last;while(Date.now()-start<limit){try{const result=await fn();if(result)return result;}catch(error){last=error;}await pause(100);}throw new Error(`Timed out: ${label}${last?` (${last.message})`:''}`);}
function assert(condition,label,detail){if(!condition)throw new Error(`FAIL: ${label} ${detail||''}`);report.checks.push({label,passed:true,...(detail?{detail}: {})});console.log(`PASS ${label}`);}
function command(method,params={}){return new Promise((resolve,reject)=>{const id=++sequence;const timer=setTimeout(()=>{pending.delete(id);reject(new Error(`CDP timeout: ${method}`));},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});}
async function evaluate(expression){const response=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(response.exceptionDetails)throw new Error(response.exceptionDetails.exception?.description||response.exceptionDetails.text);return response.result.value;}
const query=(selector,expression='!!el')=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});return ${expression}})()`);
async function waitFor(selector){await until(()=>query(selector),selector);}
async function click(selector){
  await until(()=>query(selector,`!!el&&el.isConnected&&!el.matches(':disabled,[aria-disabled="true"]')&&!el.closest('[inert],dialog:not([open])')&&el.getClientRects().length>0&&getComputedStyle(el).visibility==='visible'&&Number(getComputedStyle(el).opacity)>0`),`visible and enabled: ${selector}`);
  await query(selector,`(()=>{el.scrollIntoView({block:'center',inline:'center',behavior:'instant'});return true})()`);
  let previous=null,stable=0;
  const point=await until(async()=>{
    const rect=await query(selector,`(()=>{
      if(!el||!el.isConnected||el.matches(':disabled,[aria-disabled="true"]')||el.closest('[inert],dialog:not([open])'))return null;
      const css=getComputedStyle(el),r=el.getBoundingClientRect();
      if(css.visibility!=='visible'||Number(css.opacity)===0||r.width<=0||r.height<=0)return null;
      if(el.checkVisibility&&!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))return null;
      const x=r.left+r.width/2,y=r.top+r.height/2;
      if(x<0||x>=innerWidth||y<0||y>=innerHeight)return null;
      const target=document.elementFromPoint(x,y);
      if(!target||(target!==el&&!el.contains(target)))return null;
      return {x,y,left:r.left,top:r.top,width:r.width,height:r.height};
    })()`);
    if(!rect){previous=null;stable=0;return false;}
    const unchanged=previous&&['left','top','width','height'].every(key=>Math.abs(rect[key]-previous[key])<0.5);
    if(unchanged)stable++;
    else{stable=0;await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:rect.x,y:rect.y});}
    previous=rect;
    return stable>=2?{x:rect.x,y:rect.y}:false;
  },`stable click target: ${selector}`);
  await command('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
  await command('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
  await pause(30);
}
async function fill(selector,value){if(selector.startsWith('[name='))selector='[data-finance-form] '+selector;await waitFor(selector);await query(selector,`(()=>{el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);}
async function interactive(){await until(()=>evaluate('document.readyState==="complete"&&!!document.querySelector("[data-page][aria-current=page]")'),'interactive application');}
async function navigate(hash='jornada'){await command('Page.navigate',{url:`${base}/#${hash}`});await interactive();await waitFor(hash==='financeiro'?'[data-finance-action="add"]':'#start-journey');}
async function reload(selector='#start-journey'){await command('Page.reload',{ignoreCache:true});await interactive();await waitFor(selector);}
async function metrics(width,height){viewportWidth=width;await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600});}
async function screenshot(name){await evaluate('window.scrollTo({top:0,behavior:"instant"})');await pause(500);const {data}=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(path.join(out,name),Buffer.from(data,'base64'));report.screenshots.push(name);}
async function overflow(label){const info=await evaluate(`(()=>({viewport:innerWidth,clientWidth:document.documentElement.clientWidth,document:document.documentElement.scrollWidth,body:document.body.scrollWidth,visualViewport:{width:visualViewport.width,offsetLeft:visualViewport.offsetLeft,offsetTop:visualViewport.offsetTop,pageTop:visualViewport.pageTop},toast:(()=>{const r=document.querySelector('#toast').getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,cssLeft:getComputedStyle(document.querySelector('#toast')).left}})(),offenders:[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();return r.width&&r.right>${viewportWidth}+1&&!el.closest('dialog:not([open])')}).slice(0,25).map(el=>({tag:el.tagName,class:el.className,right:el.getBoundingClientRect().right}))}))()`);assert(info.document<=viewportWidth+1,`No page horizontal overflow: ${label}`,JSON.stringify(info));}
async function mastered(){return evaluate('JSON.parse(localStorage.getItem("flora-learning-v1")||"{\\"mastered\\":[]}").mastered');}
async function ledger(){return evaluate('JSON.parse(localStorage.getItem("trilha-financeira-ledger-v1")||"[]")');}
async function answer(question,choice=question.answer){await until(()=>query('#lesson-title',`el?.textContent===${JSON.stringify(question.prompt)}`),question.id);await click(`[data-option="${choice}"]`);await click('#check-answer');}
async function completeLevel(level){for(const question of level.questions){await answer(question);await click('#check-answer');}await waitFor('#next-level');}
async function addEntry({type='expense',description,amount,category}){
  const before=await ledger(),existingIds=new Set(before.map(entry=>entry.id));
  try{
    await click('[data-finance-action="add"]');
    await until(()=>query('[data-finance-dialog]','el?.open&&!!el.querySelector("[data-finance-form]")'),'entry dialog opens');
    await click(`[data-finance-form-type="${type}"]`);
    await until(()=>query('[data-finance-form] input[name="type"]',`el?.value===${JSON.stringify(type)}`),'entry type selected');
    await fill('[name="description"]',description);await fill('[name="amount"]',amount);
    if(category)await fill('[name="category"]',category);
    await click('[data-finance-form] button[type="submit"]');
    await until(()=>query('[data-finance-dialog]','!el.open'),'form close');
    await until(async()=>{
      const saved=await ledger();
      return saved.length===before.length+1&&saved.some(entry=>!existingIds.has(entry.id)&&entry.type===type&&entry.description===description.trim());
    },`persisted ${type} entry: ${description}`);
  }catch(error){
    report.formFailure=await evaluate(`(()=>{const form=document.querySelector('[data-finance-form]');return {dialogOpen:!!document.querySelector('[data-finance-dialog]')?.open,data:form?[...new FormData(form)]:null,errors:form?.innerText,invalid:form?[...form.elements].filter(el=>el.validity&&!el.validity.valid).map(el=>({name:el.name,value:el.value,error:el.validationMessage})):[],ledger:JSON.parse(localStorage.getItem('trilha-financeira-ledger-v1')||'[]')}})()`);
    throw error;
  }
}
async function upload(file){const target=await command('Runtime.evaluate',{expression:'document.querySelector("[data-finance-file]")'});await command('DOM.setFileInputFiles',{objectId:target.result.objectId,files:[file]});}

try{
  await mkdir(out,{recursive:true});await mkdir(downloads,{recursive:true});await mkdir(profile,{recursive:true});
  await until(async()=>{const response=await fetch(base);return response.ok;},'HTTP server');
  browser=spawn(edge,[`--remote-debugging-port=${port}`,`--user-data-dir=${profile}`,'--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-extensions','about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
  let launchError;browser.once('error',error=>{launchError=error;});
  browser.stderr.on('data',chunk=>{report.browserLog=((report.browserLog||'')+String(chunk)).slice(-6000);});
  const targets=await until(async()=>{if(launchError)throw launchError;return fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json());},'Edge debugger');
  const target=targets.find(item=>item.type==='page');console.log(`Connected debugger target: ${target?.url}`);
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  ws.addEventListener('message',event=>{const message=JSON.parse(String(event.data));if(message.id){const item=pending.get(message.id);if(!item)return;clearTimeout(item.timer);pending.delete(message.id);if(message.error)item.reject(new Error(JSON.stringify(message.error)));else item.resolve(message.result);return;}if(message.method==='Runtime.exceptionThrown')report.errors.push(message.params.exceptionDetails);if(message.method==='Runtime.consoleAPICalled'&&message.params.type==='error')report.errors.push(message.params.args);if(message.method==='Network.loadingFailed')report.networkFailures.push(message.params);});
  ws.addEventListener('close',event=>console.log(`Debugger closed: ${event.code} ${event.reason}`));
  await command('Page.enable');await command('Runtime.enable');await command('Network.enable');
  await command('Emulation.setTimezoneOverride',{timezoneId:'America/Fortaleza'});
  await command('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads,eventsEnabled:true});
  if(process.argv.includes('--probe-mobile')){
    await metrics(390,844);await navigate('financeiro');await evaluate('localStorage.clear()');await reload('[data-finance-action="add"]');await click('[data-finance-action="demo"]');
    const bounds=()=>evaluate(`(()=>({innerWidth,clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,elements:Object.fromEntries(['.finance-shell','.finance-workspace','.finance-ledger','.finance-sidebar','.finance-table-scroll','.toast','.finance-sr-only'].map(selector=>{const el=document.querySelector(selector),r=el.getBoundingClientRect(),css=getComputedStyle(el);return [selector,{left:r.left,right:r.right,width:r.width,overflow:css.overflow,position:css.position}]}))}))()`);
    report.before=await bounds();console.log(JSON.stringify(report.before));
    await evaluate(`document.head.insertAdjacentHTML('beforeend','<style id="qa-probe">.finance-table th{position:relative}</style>')`);await pause(300);
    report.after=await bounds();console.log(JSON.stringify(report.after));await screenshot('mobile-probe-after.png');
    assert(report.after.scrollWidth<=390,'Positioned table headers contain hidden text');report.success=true;
  }else{
  await metrics(1440,1000);
  await command('Emulation.setScriptExecutionDisabled',{value:true});
  await command('Page.navigate',{url:base+'/'});
  await waitFor('#start-journey');
  assert(await query('#main','el.textContent.includes("Seu futuro. Suas regras.")'),'Root opens the home screen even before JavaScript runs');
  await screenshot('desktop-home-before-javascript.png');
  await command('Emulation.setScriptExecutionDisabled',{value:false});
  await reload();await evaluate('localStorage.clear()');await reload();
  assert(await evaluate('location.pathname==="/"&&document.querySelector("[data-page=jornada]").getAttribute("aria-current")==="page"'),'Direct root link selects the home screen');
  await screenshot('desktop-jornada.png');await overflow('desktop jornada');
  assert(await evaluate('document.title.startsWith("Finova")&&document.querySelector(".brand").textContent.includes("Finova")'),'Finova name is applied');
  assert(await query('.avatar','!el'),'Decorative profile is removed');
  assert(await query('[data-locked-level="1"]','el.tagName==="SPAN"')&&await query('[data-level="1"]','!el'),'Locked level is a clear notice, without an inactive button');
  await click('#help-button');
  assert(await query('#help-dialog','el.open&&el.textContent.includes("Finova")'),'How it works opens current help');
  await click('#close-help');
  assert(await query('#help-dialog','!el.open'),'Help closes');
  await click('#start-journey');await answer(levels[0].questions[0],0);
  assert((await mastered()).length===0,'Wrong answer adds no progress');
  assert(await query('.lesson-count','el.textContent.includes("0 de 5")'),'Wrong answer keeps same level count');
  await click('#check-answer');await completeLevel(levels[0]);
  assert((await mastered()).length===5,'Five unique answers complete level 1');
  await click('#finish-lesson');
  assert(await query('[data-level="1"]','!el.disabled'),'Five correct answers unlock level 2');
  await reload();
  assert((await mastered()).length===5&&await query('[data-level="1"]','!el.disabled'),'Progress and unlocked level persist after reload');
  await click('[data-level="1"]');
  for(let index=1;index<levels.length;index++){await completeLevel(levels[index]);if(index<levels.length-1)await click('#next-level');}
  assert((await mastered()).length===20,'All 20 questions completed through UI');
  assert(await query('#header-xp','el.textContent.includes("200 XP")'),'20 unique answers award 200 XP');
  await click('#next-level');await waitFor('.badges-grid');
  assert(await evaluate('document.querySelectorAll(".badge-card.earned").length')===5,'Completion awards first answer plus four level badges');
  await navigate();await click('[data-level="0"]');await completeLevel(levels[0]);
  assert((await mastered()).length===20&&await query('#header-xp','el.textContent.includes("200 XP")'),'Review does not duplicate progress or XP');
  await click('#next-level');
  await navigate('financeiro');await overflow('desktop finance empty');
  await screenshot('desktop-financeiro-vazio.png');
  await addEntry({type:'income',description:'Salário teste QA',amount:'3200,00',category:'Salário líquido'});
  await addEntry({description:'Mercado teste QA',amount:'125,50',category:'Supermercado'});
  assert((await ledger()).length===2,'Finance add income and expense');
  let expense=(await ledger()).find(item=>item.type==='expense');
  await click(`[data-finance-edit="${expense.id}"]`);await fill('[name="description"]','Mercado editado QA');await fill('[name="amount"]','150,00');await click('[data-finance-form] button[type="submit"]');
  expense=(await ledger()).find(item=>item.id===expense.id);
  assert(expense.amount===150&&expense.description==='Mercado editado QA','Finance edit updates saved data');
  const cards=await query('[data-finance-cards]','el.innerText');
  assert(cards.includes('3.200,00')&&cards.includes('150,00')&&cards.includes('3.050,00'),'Finance totals recalculate after edit',cards.replace(/\n/g,' '));
  await reload('[data-finance-action="add"]');assert((await ledger()).length===2,'Finance entries persist after reload');
  await click('[data-finance-filter="expense"]');assert(await evaluate('document.querySelectorAll(".finance-table tbody tr").length')===1,'Finance type filter');await click('[data-finance-filter="all"]');
  await fill('[data-finance-search]','editado');assert(await evaluate('document.querySelectorAll(".finance-table tbody tr").length')===1,'Finance search');await fill('[data-finance-search]','');
  await click('[data-finance-action="export"]');
  const csv=await until(async()=>{const files=await readdir(downloads);return files.find(file=>/^meu-plano-\d{4}-\d{2}\.csv$/.test(file));},'CSV download');
  const csvText=await readFile(path.join(downloads,csv),'utf8');assert(csvText.includes('Mercado editado QA')&&csvText.includes('"150,00"'),'Finance CSV downloads current records');
  await upload(path.join(downloads,csv));await pause(300);assert((await ledger()).length===2,'CSV reimport ignores existing duplicates');
  const fixture=path.join(out,'qa-import.csv');await writeFile(fixture,'Data;Descrição;Categoria;Tipo;Valor;Grupo\r\n2026-10-21;Importado QA;Lazer;Despesa;25,00;Não essenciais\r\n','utf8');
  await upload(fixture);await click('[data-finance-confirm-import]');assert((await ledger()).length===3,'CSV import adds confirmed entry');
  await click(`[data-finance-delete="${expense.id}"]`);assert((await ledger()).length===3,'Delete waits for confirmation');await click(`[data-finance-confirm-delete="${expense.id}"]`);assert((await ledger()).length===2,'Finance delete removes saved entry');
  const savedLedger=JSON.stringify(await ledger());await click('[data-finance-action="demo"]');assert(await query('[data-finance-demo-banner]','el.textContent.includes("demonstração")'),'Demo mode opens example');assert(await evaluate('document.querySelectorAll(".finance-table tbody tr").length')===7,'Demo includes seven entries');assert(JSON.stringify(await ledger())===savedLedger,'Demo preserves own saved records');
  await screenshot('desktop-financeiro-exemplo.png');await overflow('desktop finance example');
  await click('[data-finance-action="leave-demo"]');assert(await evaluate('document.querySelectorAll(".finance-table tbody tr").length')===2,'Leaving demo restores own records');
  await evaluate('localStorage.clear()');await navigate();await metrics(390,844);await reload();
  await screenshot('mobile-jornada.png');await overflow('mobile jornada fresh');assert((await mastered()).length===0,'Mobile screenshot uses fresh progress');
  await click('#start-journey');await screenshot('mobile-questao.png');await overflow('mobile question dialog');await click('#close-lesson');
  await navigate('financeiro');await screenshot('mobile-financeiro-vazio.png');await overflow('mobile finance empty');
  await click('[data-finance-action="add"]');await screenshot('mobile-lancamento.png');await overflow('mobile entry dialog');await click('[data-finance-action="close-dialog"]');
  await click('[data-finance-action="demo"]');await screenshot('mobile-financeiro-exemplo.png');await overflow('mobile finance example');
  assert(await query('.finance-table-scroll','(()=>{el.scrollLeft=el.scrollWidth;return el.scrollLeft>0})()'),'Mobile ledger scrolls horizontally within its panel');
  await click('[data-finance-action="leave-demo"]');
  await metrics(1440,1000);
  await click('[data-finance-action="plan"]');
  for(const [key,value] of Object.entries({income:'3000,00',essentials:'1500,00',saved:'1000,00',percent:'20',months:'6'}))await fill(`[data-plan-input="${key}"]`,value);
  assert(await query('[data-plan-saving]','el.textContent.includes("600,00")')&&await query('[data-plan-spending]','el.textContent.includes("900,00")'),'Planner allocates savings and remaining spending');
  assert(await query('[data-plan-target]','el.textContent.includes("9.000,00")'),'Planner calculates emergency reserve from essential costs');
  await fill('[data-plan-input="essentials"]','4000,00');
  assert(await query('[data-plan-saving]','el.textContent.includes("0,00")')&&await query('.plan-notice.attention','el.textContent.includes("1.000,00")'),'Planner does not spend or save money beyond income');
  await fill('[data-plan-input="income"]','abc');assert(await query('[data-plan-input="income"]','el.getAttribute("aria-invalid")==="true"'),'Planner rejects invalid money input');
  await fill('[data-plan-input="income"]','3000,00');await fill('[data-plan-input="essentials"]','1500,00');
  await addEntry({type:'income',description:'Renda para planejar QA',amount:'2000,00',category:'Salário líquido'});
  await addEntry({description:'Essenciais para planejar QA',amount:'600,00',category:'Supermercado'});
  await addEntry({description:'Aporte para planejar QA',amount:'200,00',category:'Investimentos'});
  await fill('[data-plan-input="income"]','abc');await fill('[data-plan-input="essentials"]','abc');
  assert(await query('[data-plan-input="income"]','el.getAttribute("aria-invalid")==="true"')&&await query('[data-plan-input="essentials"]','el.getAttribute("aria-invalid")==="true"'),'Planner marks both invalid month inputs');
  await click('[data-plan-month]');
  assert(await query('[data-plan-input="income"]','el.value==="2000,00"')&&await query('[data-plan-input="essentials"]','el.value==="600,00"'),'Planner imports month values and excludes investment contributions from essential costs');
  assert(await query('[data-plan-input="income"]','el.getAttribute("aria-invalid")!=="true"')&&await query('[data-plan-input="essentials"]','el.getAttribute("aria-invalid")!=="true"')&&await query('[data-plan-error]','el.textContent.trim()===""'),'Planner month import clears replaced fields and their error');
  await fill('[data-plan-input="saved"]','abc');await fill('[data-plan-input="income"]','abc');await fill('[data-plan-input="essentials"]','abc');
  await click('[data-plan-month]');
  assert(await query('[data-plan-input="income"]','el.getAttribute("aria-invalid")!=="true"')&&await query('[data-plan-input="essentials"]','el.getAttribute("aria-invalid")!=="true"')&&await query('[data-plan-input="saved"]','el.getAttribute("aria-invalid")==="true"')&&await query('[data-plan-error]','el.textContent.trim()!==""'),'Planner month import preserves the invalid reserve field and its error');
  await fill('[data-plan-input="saved"]','1000,00');
  assert(await query('[data-plan-input="saved"]','el.getAttribute("aria-invalid")!=="true"')&&await query('[data-plan-error]','el.textContent.trim()===""'),'Planner clears the remaining error after correcting the reserve field');
  await click('[data-page="investir"]');await waitFor('[data-invest-step="0"]');
  assert(await query('h1','el.textContent.includes("Aprender a investir")'),'Dedicated investment tab opens');
  await screenshot('desktop-investir-base.png');await overflow('desktop investment basics');
  await click('[data-invest-answer="0"]');assert(await query('.invest-feedback.wrong','!!el'),'Investment exercise explains wrong choice');
  await click('[data-invest-answer="1"]');assert(await query('[data-invest-progress]','el.textContent.includes("1 de 3")'),'Investment exercise saves completed step');
  await click('[data-invest-action="next"]');
  assert(await evaluate('document.querySelectorAll(".invest-product").length')===8,'Eight investment possibilities are available');
  await click('[data-invest-filter="fixed"]');assert(await evaluate('document.querySelectorAll(".invest-product").length')===5,'Fixed income filter');
  await click('[data-invest-compare="selic"]');await click('[data-invest-compare="cdb"]');
  assert(await query('.invest-comparison','el.textContent.includes("Tesouro Selic")&&el.textContent.includes("CDB")'),'Investment comparison shows risk, access and protection');
  await click('[data-invest-compare="poupanca"]');assert(await query('[data-invest-compare="poupanca"]','!el.checked'),'Comparison limits selection to two products');
  await click('.invest-product details summary');assert(await query('.invest-product details','el.open'),'Investment card expands concise explanation');
  await screenshot('desktop-investir-opcoes.png');await overflow('desktop investment comparison');
  await click('[data-invest-filter="variable"]');assert(await evaluate('document.querySelectorAll(".invest-product").length')===3,'Variable income filter');
  await click('[data-invest-answer="2"]');await click('[data-invest-action="next"]');
  for(const [key,value] of Object.entries({initial:'1000',monthly:'0',months:'12',annual:'12'}))await fill(`[data-sim-input="${key}"]`,value);
  assert(await query('[data-sim-total]','el.textContent.includes("1.120,00")'),'Simulator converts effective annual return correctly');
  await fill('[data-sim-input="annual"]','-10');assert(await query('[data-sim-total]','el.textContent.includes("900,00")')&&await query('[data-sim-result]','el.classList.contains("sim-loss")'),'Simulator shows hypothetical losses');
  await fill('[data-sim-input="months"]','0');assert(await query('[data-sim-input="months"]','el.getAttribute("aria-invalid")==="true"'),'Simulator validates period');await fill('[data-sim-input="months"]','12');
  await screenshot('desktop-investir-simulador.png');await overflow('desktop investment simulator');
  await click('[data-invest-answer="0"]');assert(await query('[data-invest-progress]','el.textContent.includes("3 de 3")'),'All investment lessons complete');
  assert((await mastered()).length===0,'Supplementary investment lessons preserve main question bank progress');
  await reload('[data-invest-step="0"]');assert(await query('[data-invest-progress]','el.textContent.includes("3 de 3")'),'Investment learning progress persists');
  await metrics(390,844);await screenshot('mobile-investir-base.png');await overflow('mobile investment basics and four tabs');
  await click('[data-invest-step="1"]');await click('[data-invest-compare="selic"]');await click('[data-invest-compare="cdb"]');await screenshot('mobile-investir-opcoes.png');await overflow('mobile investment comparison');
  await click('[data-invest-step="2"]');await screenshot('mobile-investir-simulador.png');await overflow('mobile investment simulator');
  await click('[data-page="financeiro"]');await waitFor('[data-plan-month]');
  assert(await query('[data-plan-input="income"]','el.value==="2000,00"'),'Budget plan persists across navigation');
  await click('[data-finance-action="plan"]');await pause(500);await overflow('mobile budget planner');
  const budgetImage=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(path.join(out,'mobile-planejamento.png'),Buffer.from(budgetImage.data,'base64'));report.screenshots.push('mobile-planejamento.png');
  assert(report.errors.length===0,'No JavaScript runtime or console errors',JSON.stringify(report.errors));
  report.success=true;
  }
}catch(error){report.success=false;report.failure=error.stack;console.error(error.stack);if(ws?.readyState===WebSocket.OPEN){try{await screenshot('failure.png');}catch{}}process.exitCode=1;}
finally{
  await mkdir(out,{recursive:true});await writeFile(path.join(out,process.argv.includes('--probe-mobile')?'mobile-overflow-report.json':'browser-report.json'),JSON.stringify(report,null,2));
  if(ws?.readyState===WebSocket.OPEN){try{await command('Browser.close');}catch{}ws.close();}
  if(browser&&!browser.killed)browser.kill();
  console.log(`Report: ${path.join(out,'browser-report.json')}`);
}
