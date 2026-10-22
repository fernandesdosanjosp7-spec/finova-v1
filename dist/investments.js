import {icon} from './icons.js';
import {moneyInput,simulateGrowth} from './planning.js';
import {investmentProducts,investmentLessons,investmentSources} from './invest-content.js';
const KEY='finova-invest-learning-v1';
const brl=value=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value);
export function mountInvestments(container,{toast=()=>{}}={}){
 let completed=[];
 try{const saved=JSON.parse(localStorage.getItem(KEY));if(Array.isArray(saved))completed=[...new Set(saved.filter(n=>[0,1,2].includes(n)))];}catch{}
 const state={step:0,filter:'all',compare:[],choices:{},simulation:{initial:0,monthly:100,months:24,annual:6}};
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(completed));}catch{toast('Seu aprendizado continua nesta sessão. O navegador não permitiu salvar.');}};
 const source=(key,label)=>`<a href="${investmentSources[key]}" target="_blank" rel="noopener noreferrer">${label} ${icon('arrow-up-right')}</a>`;
 container.innerHTML=`<section class="invest-intro"><div><span class="hero-tag">${icon('bolt')} CONHECIMENTO ANTES DA DECISÃO</span><h2>Seu primeiro investimento?<br>Entender o que está fazendo.</h2><p>Três passos curtos, opções sem mistério e uma simulação para aprender fazendo.</p></div><div class="invest-intro-mark" aria-hidden="true">${icon('chart')}<span>UM PASSO DE CADA VEZ</span></div></section><div class="invest-progress"><span data-invest-progress></span><div class="progress-track"><span data-invest-progress-bar></span></div></div><nav class="invest-steps" aria-label="Etapas de aprendizado">${investmentLessons.map((l,i)=>`<button data-invest-step="${i}"><span>0${i+1}</span><strong>${l.short}</strong>${icon(l.icon)}</button>`).join('')}</nav><div data-invest-content></div><p class="invest-footnote">Conteúdo educativo: ajuda você a entender escolhas, sem indicar um produto específico para o seu perfil.</p>`;
 const updateProgress=()=>{
  container.querySelector('[data-invest-progress]').textContent=`${completed.length} de 3 etapas praticadas`;
  container.querySelector('[data-invest-progress-bar]').style.width=`${completed.length/3*100}%`;
  container.querySelectorAll('[data-invest-step]').forEach(b=>{b.setAttribute('aria-current',Number(b.dataset.investStep)===state.step?'step':'false');b.classList.toggle('completed',completed.includes(Number(b.dataset.investStep)));});
 };
 const productCard=p=>`<article class="invest-product"><div class="invest-product-top"><span>${icon(p.icon)}</span><label><input type="checkbox" data-invest-compare="${p.id}" ${state.compare.includes(p.id)?'checked':''}> Comparar</label></div><span class="invest-type">${p.group==='fixed'?'Renda fixa':'Renda variável'}</span><h3>${p.name}</h3><p>${p.summary}</p><details><summary>Entender em 30 segundos ${icon('chevron')}</summary><dl><dt>Risco</dt><dd>${p.risk}</dd><dt>Acesso ao dinheiro</dt><dd>${p.liquidity}</dd><dt>Proteção</dt><dd>${p.protection}</dd></dl><p>${p.detail}</p>${source(p.source,'Ler na fonte oficial')}</details></article>`;
 const renderProducts=()=>{
  container.querySelector('[data-invest-products]').innerHTML=investmentProducts.filter(p=>state.filter==='all'||p.group===state.filter).map(productCard).join('');
  container.querySelectorAll('[data-invest-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.investFilter===state.filter)));
  const products=state.compare.map(id=>investmentProducts.find(p=>p.id===id));
  container.querySelector('[data-invest-comparison]').innerHTML=products.length===2?`<div class="invest-comparison"><div><h3>Compare o que importa</h3><button class="text-button" data-invest-action="clear-compare">Limpar comparação ${icon('close')}</button></div><div class="invest-comparison-scroll"><table><caption class="finance-sr-only">Comparação educativa de ${products.map(p=>p.name).join(' e ')}</caption><thead><tr><th>Antes de decidir</th>${products.map(p=>`<th>${p.name}</th>`).join('')}</tr></thead><tbody>${[['Risco','risk'],['Acesso ao dinheiro','liquidity'],['Proteção','protection']].map(([label,key])=>`<tr><th scope="row">${label}</th>${products.map(p=>`<td>${p[key]}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p>Não é um ranking. Compare também custos, tributos, prazo e adequação ao seu objetivo.</p></div>`:`<p class="invest-compare-hint">${icon('help')} Selecione dois produtos para comparar. ${products.length?'Já escolheu '+products[0].name+'.':''}</p>`;
 };
 const renderSimulation=()=>{
  const v=simulateGrowth(state.simulation),max=Math.max(1,...v.points.map(p=>Math.max(p.balance,p.deposited)));
  const rateHint=container.querySelector('.sim-inputs .plan-hint');
  if(rateHint)rateHint.textContent=`Taxa usada neste cenário: ${v.annual}% ao ano. É uma hipótese, sem vínculo com um produto.`;
  const line=key=>v.points.map((p,i)=>`${i?'L':'M'}${(40+p.month/v.months*490).toFixed(2)},${(185-p[key]/max*155).toFixed(2)}`).join(' ');
  container.querySelector('[data-invest-simulation]').innerHTML=`<div class="sim-results"><div><span>Você teria colocado</span><strong data-sim-deposited>${brl(v.deposited)}</strong></div><div><span>Saldo no cenário</span><strong data-sim-total>${brl(v.total)}</strong></div><div><span>Resultado hipotético</span><strong class="${v.result<0?'sim-loss':''}" data-sim-result>${brl(v.result)}</strong></div></div><svg class="sim-chart" viewBox="0 0 560 220" role="img" aria-label="Evolução hipotética em ${v.months} meses. Valor aportado ${brl(v.deposited)} e saldo ${brl(v.total)}."><path d="M40 25v160h490" fill="none" stroke="#e6dfef"/><path d="M40 107h490M40 30h490" stroke="#eee9f6" stroke-dasharray="4 5"/><path d="${line('deposited')}" fill="none" stroke="#b8b0c8" stroke-width="2.5" stroke-dasharray="5 5"/><path d="${line('balance')}" fill="none" stroke="#7652e8" stroke-width="3.5"/><text x="40" y="209">Hoje</text><text x="470" y="209">${v.months} meses</text></svg><div class="sim-legend"><span><i></i>Saldo hipotético</span><span><i></i>Dinheiro aportado</span></div>`;
 };
 const quizMarkup=()=>{
  const lesson=investmentLessons[state.step],choice=state.choices[state.step],answered=choice!==undefined,correct=choice===lesson.answer;
  return `<section class="invest-check" aria-labelledby="invest-check-title"><div class="eyebrow">DECISÃO RÁPIDA · ${state.step+1}/3</div><h3 id="invest-check-title">${lesson.question}</h3><div class="invest-check-options">${lesson.options.map((text,i)=>`<button data-invest-answer="${i}" class="${answered&&i===choice?(correct?'correct':'incorrect'):''}" aria-pressed="${choice===i}"><span>${String.fromCharCode(65+i)}</span>${text}</button>`).join('')}</div><div data-invest-feedback aria-live="polite">${answered?`<p class="invest-feedback ${correct?'':'wrong'}">${icon(correct?'check':'bulb')}<span><strong>${correct?'Boa! Etapa praticada.':'Vale pensar de novo.'}</strong> ${correct?lesson.explanation:'Volte ao resumo e tente outra alternativa.'}</span></p>`:''}</div><div class="invest-check-bottom">${source(lesson.source,'Consultar a CVM')} ${state.step<2?`<button class="primary-button" data-invest-action="next">Próximo passo ${icon('arrow')}</button>`:'<a class="primary-button" href="#financeiro">Levar para meu planejamento '+icon('arrow')+'</a>'}</div></section>`;
 };
 const render=()=>{
  const lesson=investmentLessons[state.step];let body='';
  if(state.step===0)body=`<div class="learn-section-heading"><div class="eyebrow">PASSO 01 · A BASE VEM PRIMEIRO</div><h2>Não precisa começar sabendo tudo.</h2><p>Antes de escolher uma aplicação, responda a três perguntas.</p></div><div class="invest-basics"><article><span>${icon('flag')}</span><h3>Para quê?</h3><p>Dê um nome e um prazo ao objetivo. Uma emergência e a aposentadoria pedem decisões diferentes.</p></article><article><span>${icon('clock')}</span><h3>Quando vou precisar?</h3><p>Liquidez é a facilidade de transformar a aplicação em dinheiro disponível. Confira prazos de resgate e carência.</p></article><article><span>${icon('shield')}</span><h3>Que risco existe?</h3><p>Renda fixa também tem riscos. Entenda o emissor, as oscilações e as condições antes de aplicar.</p></article></div><div class="invest-first-plan"><div>${icon('wallet')}<h3>Comece com o seu orçamento.</h3><p>Organize as contas, avalie dívidas de juros altos e construa sua reserva. Dinheiro para emergências pede baixo risco e liquidez.</p></div><a class="secondary-button" href="#financeiro">Calcular quanto guardar ${icon('arrow')}</a></div><div class="invest-vocabulary"><strong>Tradução rápida</strong><span><b>Rentabilidade</b> · quanto a aplicação ganha ou perde.</span><span><b>Diversificação</b> · distribuir riscos; ela não elimina a chance de perda.</span></div>`;
  if(state.step===1)body=`<div class="learn-section-heading"><div class="eyebrow">PASSO 02 · TIRE AS SIGLAS DO CAMINHO</div><h2>Conheça possibilidades, sem receita pronta.</h2><p>Abra os cartões e compare dois produtos. O nome sozinho não define o risco.</p></div><div class="invest-filters" role="group" aria-label="Filtrar possibilidades de investimento">${[['all','Todas as opções'],['fixed','Renda fixa'],['variable','Renda variável']].map(([id,label])=>`<button data-invest-filter="${id}" aria-pressed="${state.filter===id}">${label}</button>`).join('')}</div><div data-invest-comparison></div><div class="invest-products" data-invest-products></div><p class="invest-inline-note">FGC tem limites e condições; cobertura não significa resgate imediato. ${source('fgc','Entenda a garantia')}</p>`;
  if(state.step===2){const s=state.simulation;body=`<div class="learn-section-heading"><div class="eyebrow">PASSO 03 · MEXA NOS NÚMEROS</div><h2>O tempo e os aportes fazem diferença.</h2><p>Troque os valores e veja uma hipótese de evolução. Experimente também uma taxa negativa.</p></div><div class="invest-simulator"><div class="sim-inputs"><label>Valor inicial (R$)<input data-sim-input="initial" inputmode="decimal" value="${s.initial}" maxlength="14"></label><label>Aporte ao final de cada mês (R$)<input data-sim-input="monthly" inputmode="decimal" value="${s.monthly}" maxlength="14"></label><label>Por quantos meses?<input data-sim-input="months" type="number" min="1" max="360" value="${s.months}"></label><label>Taxa hipotética ao ano (%)<input data-sim-input="annual" type="number" min="-30" max="30" step="0.1" value="${s.annual}"></label><p class="plan-hint">A taxa de ${s.annual}% é só um exemplo, sem vínculo com um produto. Você pode alterá-la.</p><p class="plan-error" data-sim-error role="alert"></p></div><div class="sim-output" data-invest-simulation aria-live="polite"></div></div><p class="invest-inline-note">Simulação com taxa anual efetiva convertida para mensal e aportes no fim do mês. Valores nominais, sem impostos, taxas ou inflação. Não representa promessa de rendimento.</p>`;}
  container.querySelector('[data-invest-content]').innerHTML=body+`<div data-invest-quiz>${quizMarkup()}</div><details class="learn-sources"><summary>Fontes para continuar aprendendo</summary>${source('basics','CVM · Risco, retorno e liquidez')}${source('reserve','CVM · Reserva de emergência')}${source('publicBonds','CVM · Títulos públicos')}${source('banks','CVM · Títulos bancários')}${source('etfs','CVM · ETFs')}${source('treasury','Tesouro Direto · Venda e resgate')}</details>`;
  updateProgress();if(state.step===1)renderProducts();if(state.step===2)renderSimulation();
 };
 const click=event=>{
  const button=event.target.closest('button');if(!button||!container.contains(button))return;
  if(button.dataset.investStep!==undefined){state.step=Number(button.dataset.investStep);render();return;}
  if(button.dataset.investFilter){state.filter=button.dataset.investFilter;renderProducts();return;}
  if(button.dataset.investAnswer!==undefined){
   const choice=Number(button.dataset.investAnswer);state.choices[state.step]=choice;
   if(choice===investmentLessons[state.step].answer&&!completed.includes(state.step)){completed.push(state.step);save();}
   container.querySelector('[data-invest-quiz]').innerHTML=quizMarkup();updateProgress();return;
  }
  if(button.dataset.investAction==='next'){state.step++;render();container.querySelector('.invest-steps').scrollIntoView({block:'start',behavior:'smooth'});}
  if(button.dataset.investAction==='clear-compare'){state.compare=[];renderProducts();}
 };
 const change=event=>{
  const id=event.target.dataset.investCompare;if(!id)return;
  if(event.target.checked){if(state.compare.length===2){event.target.checked=false;toast('Compare duas opções por vez. Limpe a seleção para trocar.');return;}state.compare.push(id);}else state.compare=state.compare.filter(item=>item!==id);
  renderProducts();
 };
 const input=event=>{
  const key=event.target.dataset.simInput;if(!key)return;
  const value=['initial','monthly'].includes(key)?moneyInput(event.target.value):Number(event.target.value);
  const max={initial:10000000,monthly:1000000,months:360,annual:30}[key],min=key==='annual'?-30:key==='months'?1:0;
  const invalid=event.target.value.trim()===''||!Number.isFinite(value)||value<min||value>max||(key==='months'&&!Number.isInteger(value));
  event.target.setAttribute('aria-invalid',String(invalid));container.querySelector('[data-sim-error]').textContent=invalid?`Use um valor válido entre ${min} e ${max}.`:'';
  if(!invalid){state.simulation[key]=value;renderSimulation();}
 };
 container.addEventListener('click',click);container.addEventListener('change',change);container.addEventListener('input',input);render();
 return {destroy(){container.removeEventListener('click',click);container.removeEventListener('change',change);container.removeEventListener('input',input);container.innerHTML='';}};
}
