import {icon} from './icons.js';
import {planBudget,moneyInput} from './planning.js';
const KEY='finova-budget-v1';
const brl=value=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value);
export function mountBudget(container,{getMonthData,toast=()=>{}}={}){
 let state={income:0,essentials:0,percent:20,months:6,saved:0};
 try{const saved=JSON.parse(localStorage.getItem(KEY));if(saved&&typeof saved==='object'){
  for(const key of Object.keys(state))if(Number.isFinite(saved[key])&&saved[key]>=0)state[key]=saved[key];
 }}catch{}
 state.percent=Math.min(100,state.percent);state.months=[6,9,12].includes(state.months)?state.months:6;
 const field=(name,label)=>`<label>${label}<span class="plan-money-field"><span>R$</span><input data-plan-input="${name}" inputmode="decimal" type="text" maxlength="14" value="${Number(state[name]).toFixed(2).replace('.',',')}" aria-label="${label}"></span></label>`;
 container.innerHTML=`<section class="money-planner" aria-labelledby="planner-title"><div class="plan-heading"><div><div class="eyebrow">DÊ UM PLANO PARA A SUA GRANA</div><h2 id="planner-title">Quanto gastar? Quanto guardar?</h2><p>Monte um plano que caiba no seu mês e veja sua reserva ganhar forma.</p></div><button class="secondary-button" data-plan-month>${icon('wallet')} Usar números deste mês</button></div><div class="plan-guide"><div><strong>50%</strong><span>Necessidades</span></div><div><strong>30%</strong><span>Escolhas e desejos</span></div><div><strong>20%</strong><span>Guardar e metas</span></div><p>O modelo 50/30/20 é um exemplo de divisão da renda líquida. Ajuste à sua realidade: moradia, alimentação e compromissos vêm primeiro.</p></div><div class="plan-workspace"><div class="plan-inputs"><div class="plan-two-fields">${field('income','Sua renda líquida mensal')}${field('essentials','Despesas obrigatórias do mês')}</div><p class="plan-hint">Inclua contas básicas e parcelas obrigatórias. Aportes e dinheiro guardado ficam fora dessas despesas.</p><label class="plan-range-label">Quero guardar <strong data-plan-percent>${state.percent}%</strong><input data-plan-input="percent" type="range" min="0" max="100" step="1" value="${state.percent}" aria-label="Percentual da renda que desejo guardar"></label><div class="plan-two-fields">${field('saved','Quanto já tenho na reserva')}<label>Meses de proteção<select data-plan-input="months">${[6,9,12].map(n=>`<option value="${n}" ${n===state.months?'selected':''}>${n} meses de despesas</option>`).join('')}</select></label></div><p class="plan-hint">A referência de 6 a 12 meses varia com a estabilidade da renda, dependentes e compromissos.</p><p class="plan-error" data-plan-error role="alert"></p></div><div class="plan-results" data-plan-results aria-live="polite"></div></div><div class="plan-bottom"><p>A reserva faz parte do que você guarda. Para emergências, priorize baixo risco, acesso rápido e ausência de carência.</p><a href="#investir">Aprender sobre investimentos ${icon('arrow')}</a></div><details class="learn-sources"><summary>De onde vêm essas orientações?</summary><a href="https://www.gov.br/investidor/pt-br/investir/antes-de-investir/defina-seus-objetivos/emergencias-e-aposentadoria" target="_blank" rel="noopener noreferrer">CVM · Reserva de emergência</a><a href="https://www.bcb.gov.br/pre/pef/port/caderno_cidadania_financeira.pdf" target="_blank" rel="noopener noreferrer">Banco Central · Orçamento e planejamento</a></details></section>`;
 const render=()=>{
  const p=planBudget(state);
  container.querySelector('[data-plan-percent]').textContent=p.percent+'%';
  const message=!p.income?'Informe sua renda e suas despesas para simular.':p.deficit?`As despesas obrigatórias passam da renda em ${brl(p.deficit)}. Revise as contas e negocie dívidas antes de definir um aporte.`:p.goalShortfall?`A meta de ${brl(p.targetSaving)} não cabe neste cenário. O valor disponível para guardar é ${brl(p.saving)}; o plano não usa dinheiro além da sua renda.`:'Seu plano está dividido: contas em dia, um valor para guardar e um limite para as outras escolhas.';
  const duration=!p.target?'Informe as despesas para calcular a reserva.':p.remaining===0?'Meta da reserva atingida neste cenário. Revise se ela ainda cobre suas necessidades.':p.monthsToGoal===null?'Defina um aporte mensal para estimar o prazo.':`Cerca de ${p.monthsToGoal} ${p.monthsToGoal===1?'mês':'meses'} para chegar à meta, sem considerar rendimentos.`;
  container.querySelector('[data-plan-results]').innerHTML=`<div class="plan-notice ${p.deficit||p.goalShortfall?'attention':''}">${icon(p.deficit||p.goalShortfall?'bulb':'check')}<p>${message}</p></div><div class="plan-allocation"><div><span>Guardar neste cenário</span><strong data-plan-saving>${brl(p.saving)}</strong><small>Meta escolhida: ${p.percent}% da renda</small></div><div><span>Outros gastos até</span><strong data-plan-spending>${brl(p.spending)}</strong><small>Depois das despesas obrigatórias e do aporte</small></div></div><div class="plan-reserve-goal"><div><span>Meta da reserva · ${p.months} meses</span><strong data-plan-target>${brl(p.target)}</strong></div><div class="progress-track" role="progressbar" aria-label="Reserva de emergência formada" aria-valuenow="${Math.round(p.progress)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${p.progress}%"></span></div><p>${brl(p.saved)} já guardados <span>Faltam ${brl(p.remaining)}</span></p><small>${duration}</small>${p.target&&p.remaining&&p.saving?`<p class="plan-reserve-priority">Nesta simulação, até ${brl(p.reserveContribution)} do aporte deste mês vai para completar a reserva.</p>`:''}</div>`;
 };
 const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(state));}catch{toast('O plano funciona nesta sessão. Seu navegador não permitiu salvá-lo.');}};
 const updateError=()=>{container.querySelector('[data-plan-error]').textContent=container.querySelector('[data-plan-input][aria-invalid="true"]')?'Use um valor válido, como 1500,00.':'';};
 const handleField=event=>{
  if(!event.target.matches(event.type==='change'?'select[data-plan-input]':'input[data-plan-input]'))return;
  const key=event.target.dataset.planInput;if(!key)return;
  const value=['percent','months'].includes(key)?Number(event.target.value):moneyInput(event.target.value);
  const invalid=!Number.isFinite(value)||value<0||value>999999999;
  event.target.setAttribute('aria-invalid',String(invalid));
  updateError();
  if(invalid)return;
  state[key]=value;persist();render();
 };
 container.addEventListener('input',handleField);
 container.addEventListener('change',handleField);
 container.querySelector('[data-plan-month]').onclick=()=>{
  const data=getMonthData?.();if(data?.demo){toast('Volte aos seus dados para usar os números reais do mês.');return;}if(!data||!data.income&&!data.essentials){toast('Adicione receitas e despesas do mês para usar os seus números.');return;}
  state.income=data.income;state.essentials=data.essentials;
  for(const key of ['income','essentials']){
   const input=container.querySelector(`[data-plan-input="${key}"]`);
   input.value=Number(state[key]).toFixed(2).replace('.',',');input.removeAttribute('aria-invalid');
  }
  updateError();
  persist();render();toast('Valores do mês carregados. Revise suas despesas obrigatórias.');
 };
 render();
 return {destroy(){container.removeEventListener('input',handleField);container.removeEventListener('change',handleField);container.innerHTML='';}};
}
