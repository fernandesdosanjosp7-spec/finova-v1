import {TRAJECTORIES,AVATARS,GOALS,JOBS,COURSES,PRODUCTS,GROCERY_BASKETS,FUNDS,SKILL_NAMES} from './life-data.js';
import {createLife,lifeMetrics,applyLifeAction,creditQuote,getCurrentEvent,lifeMissions} from './life-engine.js';
import {cityMarkup} from './life-city.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl=cents=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format((Number.isFinite(cents)?cents:0)/100);
const amount=value=>{
  let text=String(value??'').trim().replace(/R\$|\s/g,'');
  if(text.includes(','))text=text.replace(/\./g,'').replace(',','.');
  if(!/^\d+(?:\.\d{1,2})?$/.test(text))return NaN;
  const result=Math.round(Number(text)*100);return Number.isSafeInteger(result)?result:NaN;
};
const monthLabel=life=>`${['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'][(life.month-1)%12]} de ${life.year}`;
const places={bank:{name:'Banco Finova',icon:'wallet',subtitle:'Guarde, empreste ou invista.'},market:{name:'Supermercado',icon:'coins',subtitle:'Compare as compras.'},mall:{name:'Shopping',icon:'sparkles',subtitle:'Compare o valor e escolha.'},university:{name:'Universidade',icon:'book',subtitle:'Aprenda uma habilidade.'},careers:{name:'Centro de Carreiras',icon:'chart',subtitle:'Encontre uma oportunidade.'},home:{name:'Minha residência',icon:'home',subtitle:'Organize seu mês.'}};

export function avatarMarkup(id,className='') {
  const avatar=AVATARS.find(item=>item.id===id)||AVATARS[0];
  return `<svg class="life-avatar ${className}" viewBox="0 0 80 80" role="img" aria-label="Avatar ${esc(avatar.name)}"><defs><clipPath id="life-avatar-clip-${esc(id)}-${className}"><circle cx="40" cy="40" r="39"/></clipPath></defs><circle cx="40" cy="40" r="39" fill="${avatar.shirt}18"/><g clip-path="url(#life-avatar-clip-${esc(id)}-${className})"><path d="M14 82v-9c0-17 11-26 26-26s26 9 26 26v9" fill="${avatar.shirt}"/><path d="M33 43h14v14c-3 7-11 7-14 0Z" fill="${avatar.color}"/><ellipse cx="40" cy="31" rx="18" ry="22" fill="${avatar.hair}"/>${avatar.style==='long'?`<path d="M22 29v30l10-6V35h17v18l10 6V29Z" fill="${avatar.hair}"/>`:''}<ellipse cx="40" cy="34" rx="14" ry="18" fill="${avatar.color}"/><path d="M25 29c0-23 31-23 31 0-8-2-14-8-15-12-3 7-8 10-16 12Z" fill="${avatar.hair}"/>${avatar.style==='curly'?`<g fill="${avatar.hair}"><circle cx="25" cy="20" r="7"/><circle cx="34" cy="15" r="8"/><circle cx="45" cy="15" r="8"/><circle cx="54" cy="21" r="7"/></g>`:''}<circle cx="35" cy="34" r="1.4" fill="#263642"/><circle cx="46" cy="34" r="1.4" fill="#263642"/><path d="M36 43q5 4 9-1" fill="none" stroke="#794a3c" stroke-width="1.6" stroke-linecap="round"/><path d="m27 59 13 8 13-8" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="2"/></g></svg>`;
}

export function mountLife(container,{state,commit,award,toast,icon,startPlace}={}) {
  let selectedPlace=Object.hasOwn(places,startPlace)?startPlace:null;
  let feedback=null,feedbackError=false,pendingAction=null,comparison=null,historyLimit=8;
  const toolOpen={bank:0,home:0,market:-1,mall:-1,university:-1,careers:-1};
  let creditDraft={principal:'1000,00',months:6,rateBps:100};
  const life=()=>state.life;
  const metric=()=>lifeMetrics(life());
  const heading=(title,description)=>`<div class="section-header"><div><h2>${title}</h2><p>${description}</p></div></div>`;
  const field=(label,name,value,placeholder='Ex.: 100,00')=>`<label class="life-field">${label}<input name="${name}" value="${value}" placeholder="${placeholder}" inputmode="decimal" maxlength="14" required></label>`;
  const progress=(value,label)=>`<div class="progress-track" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.max(0,Math.min(100,Math.round(value)))}"><span style="width:${Math.max(0,Math.min(100,value))}%"></span></div>`;

  function setupMarkup(){
    return `<section class="life-shell life-onboarding"><div class="life-onboarding-intro"><h1>Comece sua vida na cidade.</h1><p>Escolha seu personagem e seu objetivo.</p></div><form class="card life-setup-form" data-life-setup><div class="life-form-grid"><label class="life-field">Seu nome<input name="name" autocomplete="nickname" maxlength="32" required value="${esc(state.profile.name==='Estudante'?'':state.profile.name)}" placeholder="Nome do personagem"></label><label class="life-field">Seu objetivo<select name="goal">${GOALS.map(g=>`<option value="${g.id}">${g.name} · ${brl(g.target)}</option>`).join('')}</select></label></div><fieldset class="life-avatar-fieldset"><legend>Seu avatar</legend><div class="life-avatar-options">${AVATARS.map((a,i)=>`<label class="life-option life-avatar-option"><input type="radio" name="avatar" value="${a.id}" ${i===0?'checked':''}>${avatarMarkup(a.id,'picker')}<span>${a.name}</span></label>`).join('')}</div></fieldset><fieldset class="life-trajectory-fieldset"><legend>Seu ponto de partida</legend><div class="life-option-grid">${TRAJECTORIES.map((t,i)=>`<label class="life-option life-trajectory"><input type="radio" name="trajectory" value="${t.id}" ${i===0?'checked':''}><strong>${t.name}</strong><dl><div><dt>Renda mensal</dt><dd>${brl(t.income)}</dd></div><div><dt>Contas fixas</dt><dd>${brl(t.rent+t.utilities+t.transport)}</dd></div></dl><details class="life-inline-details"><summary>Ver detalhes</summary><p>${t.description}</p><p>Saldo inicial: ${brl(t.initialCash)}.</p></details></label>`).join('')}</div></fieldset><div class="life-setup-bottom"><span class="muted">Valores fictícios. Progresso salvo neste navegador.</span><button type="submit" class="btn btn-primary life-submit" data-life-start>Entrar na cidade ${icon('arrow')}</button></div><p class="life-form-error" data-life-setup-error role="alert"></p></form></section>`;
  }
  function feedbackMarkup(){
    if(!feedback)return '';
    return `<section class="life-feedback ${feedbackError?'life-feedback-error':''}" role="status" aria-live="polite"><div class="life-feedback-top"><span>${icon(feedbackError?'bulb':'checkcircle')} <strong>${esc(feedback.message||feedback.title||'Pronto.')}</strong></span><button class="icon-btn" data-life-dismiss aria-label="Fechar mensagem">${icon('close')}</button></div>${feedback.why||feedback.alternative||feedback.future?`<details class="life-inline-details"><summary>Entender esta escolha</summary>${feedback.concept?`<strong>${esc(feedback.concept)}</strong>`:''}${[feedback.why,feedback.alternative,feedback.future].filter(Boolean).map(text=>`<p>${esc(text)}</p>`).join('')}</details>`:''}</section>`;
  }  function stat(label,value,hint,glyph,attribute='',tone=''){
    return `<article class="life-stat ${tone}"><span class="life-stat-label">${icon(glyph)} ${label}</span><strong class="life-stat-number" ${attribute}>${brl(value)}</strong><span class="life-stat-hint">${hint}</span></article>`;
  }
  function shellMarkup(){
    const l=life(),m=metric(),goal=GOALS.find(g=>g.id===l.goal)||GOALS[0];
    const totalXP=Object.values(state.awards).reduce((sum,r)=>sum+r.xp,0),level=Math.floor(totalXP/250)+1;
    return `<section class="life-shell life-simple"><div class="life-character"><div class="life-character-id">${avatarMarkup(l.avatar,'dashboard')}<div class="life-character-meta"><h1>Olá, ${esc(l.name)}.</h1><p>${selectedPlace?places[selectedPlace].name:'Explore a cidade e cuide do seu mês.'}</p></div></div><div class="life-character-actions"><span class="life-month">${monthLabel(l)}</span><button class="btn btn-primary" data-life-action="advance">Avançar mês ${icon('arrow')}</button></div></div><div class="life-stat-grid life-stat-simple">${stat('Saldo disponível',m.cash,'','wallet','data-life-cash','life-stat-cash')}${stat('Reserva',m.reserve,'','shield','data-life-reserve')}</div>${feedbackMarkup()}${selectedPlace?placeMarkup(selectedPlace):`<div class="life-layout life-layout-simple"><div class="life-world">${cityMarkup({avatar:l.avatar,name:l.name})}</div><aside class="life-aside">${eventMarkup()}</aside></div>`}<details class="life-extra" data-simple-section="goal"><summary>Meu objetivo: ${goal.name}</summary><section class="life-goal"><div class="life-goal-values"><strong>${brl(l.goalAchieved?goal.target:m.goalValue)}</strong><span>de ${brl(goal.target)}</span></div>${progress(m.goalProgress,goal.name)}<a class="text-link" href="#life/home">Cuidar da meta ${icon('arrow')}</a></section></details><details class="life-extra" data-simple-section="progress"><summary>Meu progresso e finanças</summary><div class="simple-progress-inline"><strong>Nível ${level}</strong><span>${totalXP} XP</span><a href="#conquistas">Conquistas</a></div><div class="life-stat-grid life-stat-detail">${stat('Renda mensal',m.income,'','chart')}${stat('Dívidas e pendências',m.debtPrincipal+m.arrears+m.pendingExpenses,'','coins','data-life-debt')}${stat('Patrimônio líquido',m.netWorth,'','seed','data-life-networth')}</div>${missionsMarkup(true)}</details><details class="life-extra" data-simple-section="history"><summary>Evolução e histórico</summary>${chartMarkup()}${summaryMarkup()}${historyMarkup()}</details><div class="simple-secondary"><button class="text-link" data-life-new>Nova jornada</button></div><dialog class="app-dialog life-dialog" data-life-dialog aria-labelledby="life-confirm-title"></dialog></section>`;
  }  function placeMarkup(place){
    const item=places[place];
    return `<section class="life-place-panel" data-life-place-panel="${place}"><button class="life-back text-link" data-life-back>${icon('chevron')} Voltar para a cidade</button><div class="life-place-heading"><span class="life-place-emblem life-place-${place}">${icon(item.icon)}</span><div><span class="eyebrow">CIDADE FINOVA</span><h2 id="life-place-title" tabindex="-1">${item.name}</h2><p>${item.subtitle}</p></div></div>${pendingMarkup()}${compactPlace({bank:bankMarkup,market:marketMarkup,mall:mallMarkup,university:universityMarkup,careers:careersMarkup,home:homeMarkup}[place](),place)}</section>`;
  }
  function bankMarkup(){
    const l=life(),m=metric();
    return `<div class="life-place-grid"><section class="card life-action-card">${heading('Dinheiro com um propósito','Transferências movem o dinheiro entre suas próprias contas.')}<div class="life-bank-balances"><span>Reserva <strong>${brl(m.reserve)}</strong></span><span>Objetivo <strong>${brl(m.goalSaved)}</strong></span></div><form class="life-form" data-life-form="transfer"><div class="life-form-grid"><label class="life-field">Para qual conta?<select name="target"><option value="reserve">Reserva de emergência</option><option value="goal">Meu objetivo financeiro</option></select></label>${field('Valor em reais','amount','')}</div><div class="life-form-actions"><button class="btn btn-primary" type="submit" name="direction" value="save">${icon('seed')} Guardar</button><button class="btn btn-secondary" type="submit" name="direction" value="withdraw">Resgatar para o saldo</button></div></form><p class="life-help">Guardar e resgatar não alteram seu patrimônio. Eles mudam onde o dinheiro está.</p></section><section class="card life-action-card">${heading('Antes do crédito, compare','Duas propostas para o mesmo valor e o mesmo prazo.')}<form class="life-form" data-life-form="credit"><div class="life-form-grid">${field('Valor do empréstimo (R$)','principal',creditDraft.principal)}<label class="life-field">Prazo<select name="months"><option value="3" ${creditDraft.months===3?'selected':''}>3 meses</option><option value="6" ${creditDraft.months===6?'selected':''}>6 meses</option><option value="12" ${creditDraft.months===12?'selected':''}>12 meses</option></select></label></div><button class="btn btn-secondary" type="button" data-life-credit-compare>Comparar as propostas ${icon('chart')}</button>${comparisonMarkup()}<label class="life-field">Proposta para simular<select name="rate"><option value="100" ${creditDraft.rateBps===100?'selected':''}>Proposta A · 1% ao mês</option><option value="200" ${creditDraft.rateBps===200?'selected':''}>Proposta B · 2% ao mês</option></select></label><button class="btn btn-primary" type="submit">Revisar empréstimo ${icon('arrow')}</button></form><p class="life-help">Sistema Price: parcelas calculadas sobre o saldo devedor. A primeira vence no próximo mês. Taxas fictícias, sem outros encargos neste jogo.</p></section><section class="card life-action-card">${heading('Investir é lidar com possibilidades','O saldo aplicado sai da conta e permanece no seu patrimônio.')}<form class="life-form" data-life-form="invest"><label class="life-field">Cenário<select name="fund">${FUNDS.map(f=>`<option value="${f.id}">${f.name}</option>`).join('')}</select></label>${field('Quanto aplicar? (R$)','amount','100,00')}<div class="life-form-actions"><button class="btn btn-primary" type="submit">Aplicar neste cenário ${icon('chart')}</button></div></form><div class="life-fund-explanations">${FUNDS.map(f=>`<p><strong>${f.name}:</strong> ${f.description}</p>`).join('')}</div>${l.investments.length?`<div class="life-investment-list">${l.investments.map(inv=>`<div><span><strong>${esc(FUNDS.find(f=>f.id===inv.fund)?.name||'Aplicação')}</strong><small>Valor atual: ${brl(inv.value??inv.balance??inv.amount)}</small></span><button class="btn btn-secondary" data-life-redeem="${esc(inv.id)}">Resgatar</button></div>`).join('')}</div>`:''}<p class="life-help">A variação ocorre ao avançar o mês. A sequência é didática; não prevê o mercado. Impostos e taxas não são considerados.</p></section><section class="card life-action-card">${heading('Seus próximos compromissos',`Parcela prevista: ${brl(m.monthlyDebt)}. Juros futuros estimados entram apenas nos meses de vencimento.`)}${debtsMarkup()}${m.arrears>0?`<div class="life-warning"><strong>${brl(m.arrears)} em contas pendentes.</strong><p>Obrigações não pagas ficam visíveis. Elas não viram um novo empréstimo automático.</p><button class="btn btn-secondary" data-life-action="payArrears">Pagar pendências com o saldo</button></div>`:''}</section></div>`;
  }
  function compactPlace(markup,place){
    const template=document.createElement('template');template.innerHTML=markup;
    const wrap=(element,label,className='life-extra',id='')=>{
      const details=document.createElement('details');details.className=className;
      if(id)details.dataset.simpleSection=id;
      const summary=document.createElement('summary');summary.textContent=label;details.append(summary);
      element.replaceWith(details);details.append(element);return details;
    };
    if(Object.hasOwn(toolOpen,place)){
      const grid=template.content.querySelector('.life-place-grid');
      if(grid){
        grid.classList.add('life-toolset');
        const labels=place==='bank'?['Guardar ou resgatar','Empréstimos','Investimentos','Dívidas e parcelas']:place==='home'?['Contas','Orçamento','Meu objetivo','Renda extra']:[];
        [...grid.children].forEach((card,index)=>{
          const name=labels[index]||card.querySelector('h3')?.textContent||'Mais opções';
          const price=!labels.length?card.querySelector('.life-price')?.textContent:'';
          card.querySelector('.section-header')?.remove();
          const details=wrap(card,name+(price?' · '+price.trim():''),'life-tool');
          details.dataset.lifeTool=String(index);details.open=toolOpen[place]===index;
          const help=['bank','home'].includes(place)?[...card.querySelectorAll('.life-help,.life-fund-explanations')]:[];
          if(help.length){const more=document.createElement('details');more.className='life-inline-details';more.innerHTML='<summary>Como funciona</summary>';help.forEach(node=>more.append(node));card.append(more);}
        });
      }
    }
    for(const card of template.content.querySelectorAll('.life-action-card')){
      if(card.parentElement?.matches('details[data-life-tool]'))continue;
      const description=[...card.children].find(el=>el.tagName==='P'&&!el.classList.contains('life-help')&&!el.classList.contains('life-success'));
      const items=card.querySelector('.life-check-list');
      if(description||items){const more=document.createElement('details');more.className='life-inline-details';more.innerHTML='<summary>Ver detalhes</summary>';if(description)more.append(description);if(items)more.append(items);card.append(more);}
    }
    const extraSelectors=[['.life-snapshot','Resumo financeiro'],['.life-missions','Missões'],['.life-history','Histórico'],['.life-compact-card','Preciso de apoio para comprar'],['.life-skill-card','Minhas habilidades'],['.life-career-current','Meu trabalho atual']];
    for(const [selector,label] of extraSelectors)for(const [index,el] of [...template.content.querySelectorAll(selector)].entries())wrap(el,label,'life-extra',place+'-'+selector+'-'+index);
    const exercise=template.content.querySelector('[data-life-wants]')?.closest('section');if(exercise)wrap(exercise,'Desafio: identificar os extras','life-extra','market-exercise');
    const compound=template.content.querySelector('[data-life-compound]')?.closest('section');if(compound)wrap(compound,'Desafio de juros compostos','life-extra','compound-exercise');
    return template.innerHTML;
  }
  function pendingMarkup(){
    if(!['bank','home'].includes(selectedPlace)||!life().pendingExpenses.length)return '';
    return `<section class="life-warning"><strong>Suas decisões também têm uma data.</strong><p>Estes compromissos já reduzem seu patrimônio e serão pagos com saldo no mês indicado. Se faltar dinheiro, o restante vira uma conta pendente.</p><ul>${life().pendingExpenses.map(item=>`<li>${esc(item.label)} · ${brl(item.amount)} · mês ${item.dueMonth}</li>`).join('')}</ul></section>`;
  }
  function comparisonMarkup(){
    if(!comparison)return '';
    return `<div class="life-credit-comparison"><div>${comparison.map((q,i)=>`<article><span class="badge">PROPOSTA ${i?'B':'A'} · ${i?2:1}% A.M.</span><strong>${brl(q.payment??q.monthlyPayment)}</strong><small>por mês, por ${q.months??6} meses</small><p>Total ${brl(q.total??q.totalPayment)}<br>Juros ${brl(q.interest??q.totalInterest)}</p></article>`).join('')}</div><p>Menor parcela não significa menor custo. Compare prazo, juros e quanto sobra depois das obrigações.</p></div>`;
  }
  function debtsMarkup(){
    const l=life();
    if(!l.debts.length)return `<p class="life-help life-empty">${icon('checkcircle')} Nenhum contrato de crédito ativo.</p>`;
    return `<div class="life-debt-list">${l.debts.map(d=>`<article><div><strong>${esc(d.label||d.name||'Crédito contratado')}</strong><span class="badge">${(d.rateBps/100).toLocaleString('pt-BR')}% a.m.</span></div><p>Saldo devedor: <strong>${brl(d.principalRemaining??d.balance??d.principal)}</strong></p><p class="life-help">${d.remaining??d.remainingMonths??d.schedule?.filter(s=>!s.paid).length??0} parcelas restantes · próximo pagamento ${brl(d.payment??d.monthlyPayment??d.schedule?.find(s=>!s.paid)?.total??0)}</p></article>`).join('')}</div>`;
  }
  function marketMarkup(){
    const l=life(),purchased=Boolean(l.monthly.groceries);
    return `<div class="life-note">${icon('bulb')} ${purchased?'As compras deste mês já foram registradas. Compare os carrinhos e planeje a próxima visita.':'Os três carrinhos têm a mesma base essencial de R$ 250. Compare preço, conveniência e os extras antes de escolher.'}</div><div class="life-place-grid life-products-grid">${GROCERY_BASKETS.map((b,i)=>`<article class="card life-action-card life-product ${i===0?'life-product-featured':''}"><span class="life-product-art life-art-groceries">${icon(b.icon)}</span><span class="badge ${i===0?'green':'gray'}">${esc(b.tag)}</span><h3>${b.name}</h3><p>${b.description}</p><ul class="life-check-list">${b.items.map(item=>`<li>${icon('check')} ${item}</li>`).join('')}</ul><div class="life-price">${brl(b.cost)}</div><p class="life-help">Essencial ${brl(b.essential)} · extras ${brl(b.extras)}</p><button class="btn ${i===0?'btn-primary':'btn-secondary'}" data-life-basket="${b.id}" ${purchased?'disabled':''}>${purchased?'Compras do mês registradas':'Escolher este carrinho'}</button></article>`).join('')}</div>${wantsMarkup()}<section class="card life-action-card life-compact-card"><h3>Não consegue comprar agora?</h3><p>Uma rede de apoio fictícia oferece uma cesta básica sem custo neste cenário. O apoio permite reorganizar o plano e não cria uma dívida. É uma simplificação do jogo, sem benefício garantido na vida real.</p><button class="btn btn-secondary" data-life-basket="support" ${purchased?'disabled':''}>Solicitar cesta de apoio fictícia</button></section>`;
  }
  function mallMarkup(){
    return `<div class="life-note">${icon('clock')} Ao parcelar, você assume um compromisso para os próximos meses. A compra só acontece depois de confirmar o resumo.</div><div class="life-place-grid life-products-grid">${PRODUCTS.map(p=>{
      const q=creditQuote(p.cashPrice,p.rateBps,p.installmentMonths);
      return `<article class="card life-action-card life-product"><span class="life-product-art life-art-${p.id}">${icon(p.icon)}</span><span class="badge gray">${p.category}</span><h3>${p.name}</h3><p>${p.description}</p><span class="life-price-label">À VISTA</span><div class="life-price">${brl(p.cashPrice)}</div><button class="btn btn-primary" data-life-buy="${p.id}" data-life-payment="cash">Comprar à vista</button><div class="life-installment-option"><strong>${p.installmentMonths}× de ${brl(q.payment??q.monthlyPayment)}</strong><p>Total ${brl(q.total??q.totalPayment)} · ${(p.rateBps/100).toLocaleString('pt-BR')}% a.m.</p><button class="btn btn-secondary" data-life-buy="${p.id}" data-life-payment="installment">Revisar parcelamento</button></div><p class="life-help">Valor de uso estimado no patrimônio: ${brl(p.assetValue)}. Pagar o preço da loja não garante revender pelo mesmo valor.</p></article>`;
    }).join('')}</div>`;
  }
  function wantsMarkup(){
    return `<section class="card life-action-card"><span class="badge">OBSERVE ANTES DE ESCOLHER</span><h3>Qual carrinho acrescenta R$ 190 em extras?</h3><p>Identificar os custos é um aprendizado, mesmo quando você decide pagar por uma conveniência.</p><div class="life-compound-options">${GROCERY_BASKETS.map(b=>`<button class="btn btn-secondary" data-life-wants="${b.id}" ${life().learning.wants?'disabled':''}>${b.name}</button>`).join('')}</div>${life().learning.wants?'<p class="life-success">Você já identificou os extras ou escolheu a lista essencial planejada. O carrinho sem lista custa R$ 190 a mais que a base essencial.</p>':''}</section>`;
  }
  function universityMarkup(){
    const l=life();
    return `<div class="life-note">${icon('book')} Concluir um curso desenvolve uma habilidade. Para mudar de ocupação, você ainda precisa se candidatar e atender aos critérios da vaga.</div><section class="card life-skill-card"><h3>O que você já desenvolveu</h3><div class="life-skill-list">${l.skills.length?l.skills.map(s=>`<span class="badge green">${icon('check')} ${esc(SKILL_NAMES[s]||s)}</span>`).join(''):'<p class="life-help">Sua próxima habilidade pode começar aqui.</p>'}</div></section><div class="life-place-grid">${COURSES.map(c=>{
      const enrollment=l.courses.find(item=>(item.id??item.course)===c.id),complete=l.skills.includes(c.skill),missing=c.requirements.filter(s=>!l.skills.includes(s));
      return `<article class="card life-action-card"><span class="life-product-art life-art-course">${icon(c.icon)}</span><h3>${c.name}</h3><p>${c.description}</p><div class="life-course-details"><span>${icon('clock')} ${c.duration} meses</span><span>${icon('award')} ${c.skillName}</span></div><div class="life-price">${brl(c.cost)}</div>${enrollment&&!complete?`<p class="badge">EM ANDAMENTO · ${enrollment.remaining??enrollment.monthsLeft??Math.max(0,c.duration-(l.month-(enrollment.startedMonth??l.month)))} meses restantes</p>`:''}${missing.length?`<p class="life-help">Requer: ${missing.map(s=>SKILL_NAMES[s]||s).join(', ')}.</p>`:''}<button class="btn ${complete?'btn-green':'btn-primary'}" data-life-course="${c.id}" ${complete||enrollment||missing.length?'disabled':''}>${complete?'Habilidade desenvolvida':enrollment?'Curso em andamento':'Revisar matrícula'}</button></article>`;
    }).join('')}</div><section class="card life-action-card"><span class="badge">ATIVIDADE DE APRENDIZAGEM</span><h3>O tempo também faz parte da conta.</h3><p>Uma aplicação fictícia de R$ 100 rende 10% por período. Com juros compostos, quanto terá depois de dois períodos, sem novos aportes?</p><div class="life-compound-options">${[[12000,'R$ 120,00'],[12100,'R$ 121,00'],[11000,'R$ 110,00']].map(([value,label])=>`<button class="btn btn-secondary" data-life-compound="${value}" ${l.learning.compound?'disabled':''}>${label}</button>`).join('')}</div>${l.learning.compound?'<p class="life-success">Concluída: R$ 100 × 1,10 × 1,10 = R$ 121. No segundo período, os juros também entram na base.</p>':''}</section>`;
  }
  function careersMarkup(){
    const l=life(),current=JOBS.find(j=>j.id===l.job);
    return `<section class="card life-career-current"><span class="badge green">SUA OCUPAÇÃO ATUAL</span><h3>${esc(current?.name||'Sua ocupação')}</h3><div class="life-job-values"><span>Salário <strong>${brl(current?.salary||metric().income)}</strong></span><span>Transporte <strong>${brl(current?.transport||0)}</strong></span><span>Após transporte <strong>${brl((current?.salary||0)-(current?.transport||0))}</strong></span></div><p class="life-help">${esc(current?.benefits||'')} · ${l.month-1} meses de experiência na cidade.</p></section><div class="life-note">${icon('users')} O processo seletivo usa critérios claros: habilidades e meses de experiência. Atender aos critérios permite a contratação no cenário; um curso isolado não muda seu salário.</div><div class="life-place-grid">${JOBS.filter(j=>j.id!==l.job).map(j=>{
      const missing=j.requirements.filter(s=>!l.skills.includes(s)),experience=Math.max(0,j.minMonths-(l.month-1)),available=!missing.length&&!experience;
      const difference=(j.salary-j.transport)-((current?.salary||0)-(current?.transport||0));
      return `<article class="card life-action-card life-job"><div class="section-header"><span class="life-product-art life-art-career">${icon('chart')}</span><span class="badge ${available?'green':'gray'}">${available?'REQUISITOS ATENDIDOS':'EM DESENVOLVIMENTO'}</span></div><h3>${j.name}</h3><p>${j.description}</p><div class="life-price">${brl(j.salary)}<small> / mês</small></div><dl class="life-definition-list"><div><dt>Transporte mensal</dt><dd>${brl(j.transport)}</dd></div><div><dt>Após transporte</dt><dd>${brl(j.salary-j.transport)}</dd></div><div><dt>Diferença para hoje</dt><dd class="${difference<0?'life-negative':'life-positive'}">${difference>0?'+':''}${brl(difference)}</dd></div></dl><p class="life-help"><strong>Condições:</strong> ${j.benefits}</p><div class="life-requirements">${j.requirements.map(s=>`<span class="badge ${l.skills.includes(s)?'green':'gray'}">${icon(l.skills.includes(s)?'check':'lock')} ${SKILL_NAMES[s]||s}</span>`).join('')}<span class="badge ${!experience?'green':'gray'}">${icon(!experience?'check':'clock')} ${j.minMonths} meses de experiência</span></div><button class="btn btn-secondary" data-life-job="${j.id}">Participar do processo ${icon('arrow')}</button></article>`;
    }).join('')}</div>`;
  }
  function homeMarkup(){
    const l=life(),m=metric(),t=TRAJECTORIES.find(t=>t.id===l.trajectory),job=JOBS.find(j=>j.id===l.job),goal=GOALS.find(g=>g.id===l.goal)||GOALS[0];
    const fixed=[['Moradia',t.rent],['Contas domésticas',t.utilities],['Transporte',job?.transport||t.transport]];
    return `<div class="life-place-grid"><section class="card life-action-card">${heading('O essencial já faz parte do mês','As despesas fixas são processadas uma vez a cada avanço.')}<dl class="life-definition-list">${fixed.map(([name,value])=>`<div><dt>${name}</dt><dd>${brl(value)}</dd></div>`).join('')}<div><dt>Total fixo mensal</dt><dd>${brl(m.fixedExpenses)}</dd></div><div><dt>Parcelas previstas</dt><dd>${brl(m.monthlyDebt)}</dd></div></dl><p class="life-help">Alimentação é escolhida no supermercado. Despesas sem saldo suficiente ficam como pendências visíveis, sem empréstimo automático.</p>${m.arrears>0?`<div class="life-warning">Contas pendentes: ${brl(m.arrears)}.<button class="btn btn-secondary" data-life-action="payArrears">Pagar pendências</button></div>`:'<span class="badge green">Nenhuma conta pendente</span>'}</section><section class="card life-action-card">${heading('Dê um destino ao que sobra','Planeje o lazer e quanto quer guardar antes de escolher.')}<form class="life-form" data-life-form="budget"><div class="life-form-grid">${field('Limite planejado de lazer (R$)','leisure',((l.monthly.budget?.leisure??10000)/100).toFixed(2).replace('.',','))}${field('Meta de poupança do mês (R$)','saving',((l.monthly.budget?.saving??20000)/100).toFixed(2).replace('.',','))}</div><button class="btn btn-primary" type="submit">Salvar meu orçamento ${icon('check')}</button></form><p class="life-help">O plano não transfere dinheiro automaticamente. Considere também R$ 250 de alimentação essencial e os compromissos futuros.</p>${l.monthly.budget?`<p class="life-success">Plano salvo: ${brl(l.monthly.budget.leisure)} para lazer e ${brl(l.monthly.budget.saving)} para guardar.</p>`:''}</section><section class="card life-action-card">${heading('Seu objetivo tem um caminho',goal.name)}<p>${goal.description}</p><div class="life-goal-values"><strong>${brl(l.goalAchieved?goal.target:m.goalValue)}</strong><span>de ${brl(goal.target)}</span></div>${progress(m.goalProgress,goal.name)}<a class="btn btn-secondary" href="#life/bank">Separar dinheiro para a meta ${icon('arrow')}</a><button class="btn btn-primary" data-life-action="buyGoal" ${l.goalAchieved?"disabled":""}>Concluir meu objetivo ${icon('flag')}</button><p class="life-help">Objetivos de compra só são concluídos com recursos disponíveis na conta da meta. Reservas permanecem guardadas; bens entram pelo valor didático do cenário.</p></section><section class="card life-action-card">${heading('Uma oportunidade de renda extra','Um serviço eventual para reorganizar o mês.')}<div class="life-price">+ R$ 200,00</div><p>Um trabalho complementar está disponível uma vez por mês virtual. O valor é creditado ao concluir a atividade.</p><button class="btn btn-secondary" data-life-action="work" ${l.monthly.worked?'disabled':''}>${l.monthly.worked?'Trabalho extra concluído':'Realizar trabalho extra'}</button></section></div><section class="card life-snapshot">${heading('Como suas escolhas se conectam','Patrimônio, contratos e evolução ficam visíveis.')}${chartMarkup()}${summaryMarkup()}<div class="life-asset-breakdown"><span>Investimentos <strong>${brl(m.investments)}</strong></span><span>Dinheiro na meta <strong>${brl(m.goalSaved)}</strong></span><span>Dívidas contratadas <strong>${brl(m.debtPrincipal)}</strong></span></div></section><section class="card life-missions">${heading('Aprendizados para levar com você','As conquistas independem da riqueza do personagem.')}${missionsMarkup(false)}</section><section class="card life-history">${heading('O caminho das suas decisões','Cada movimento explica como você chegou até aqui.')}${historyMarkup()}</section>`;
  }
  function eventMarkup(){
    const e=getCurrentEvent(life());if(!e)return '';
    if(e.resolved)return `<section class="card life-event life-event-done"><span class="badge green">${icon('check')} Decisão registrada</span><h2>Pronto para o próximo mês.</h2><p>Quando terminar suas compras, avance o mês.</p></section>`;
    const repairQuote=e.kind==='repair'?creditQuote(life().event.amount,200,3):null;
    return `<section class="card life-event"><span class="eyebrow">NESTE MÊS</span><h2>${esc(e.title)}</h2>${e.kind==='repair'?`<p>Conserto: <strong>${brl(life().event.amount)}</strong>.</p>`:''}<div class="life-event-choices">${e.choices.map(c=>`<button class="life-event-choice" data-life-event="${esc(c.id)}"><strong>${esc(c.label)}</strong>${c.id==='installment'&&repairQuote?`<small>3× ${brl(repairQuote.payment)} · total ${brl(repairQuote.total)} · 2% ao mês</small>`:''}${icon('chevron')}</button>`).join('')}</div><details class="life-inline-details"><summary>Sobre esta situação</summary><p>${esc(e.text)}</p>${e.choices.map(c=>`<p><strong>${esc(c.label)}:</strong> ${esc(c.hint)}</p>`).join('')}</details></section>`;
  }  function missionsMarkup(compact){
    const list=lifeMissions(life()),shown=compact?list.filter(m=>!m.complete).slice(0,3):list;
    if(!shown.length)return `<p class="life-success">${icon('award')} Todas as missões LIFE foram conquistadas.</p>`;
    return `<div class="${compact?'life-mini-missions':'life-mission-grid'}">${shown.map(m=>`<div class="life-mini-mission ${m.complete?'complete':''}"><span>${icon(m.complete?'checkcircle':m.icon||'target')}</span><div><strong>${esc(m.title||m.name)}</strong><p>${esc(m.description||'Uma atividade para transformar conhecimento em autonomia.')}</p>${progress(m.percent??(m.complete?100:0),m.title||m.name)}<small>${m.complete?'Conquistada':`${Math.round(m.percent||0)}% do caminho`} <b>+${m.xp||0} XP</b></small></div></div>`).join('')}</div>${compact?'<a class="text-link" href="#life/home">Ver todas as missões '+icon('arrow')+'</a>':''}`;
  }
  function chartMarkup(){
    const l=life(),points=(l.summaries||[]).slice(-11).map(s=>({month:s.month,value:s.netWorth??s.metrics?.netWorth??0}));
    const current={month:l.month,value:metric().netWorth};if(points.at(-1)?.month===l.month)points[points.length-1]=current;else points.push(current);
    const values=points.map(p=>p.value),min=Math.min(0,...values),max=Math.max(10000,...values),range=Math.max(10000,max-min),step=points.length>1?560/(points.length-1):0;
    const y=value=>176-(value-min)/range*140;
    const line=points.map((p,i)=>`${i?'L':'M'}${30+i*step} ${y(p.value)}`).join(' ');
    return `<div class="life-chart"><div class="life-chart-heading"><span>Patrimônio líquido</span><strong>${brl(metric().netWorth)}</strong></div><svg viewBox="0 0 630 220" role="img" aria-label="Patrimônio líquido atual ${brl(metric().netWorth)}. ${points.length} meses no histórico."><path d="M30 36H590M30 106H590M30 176H590" stroke="#e5edf4" stroke-dasharray="4 5" fill="none"/><path d="M30 ${y(0)}H590" stroke="#c9d7e7" stroke-dasharray="2 5"/><path d="${line}${points.length>1?` L590 176 L30 176Z`:''}" fill="${points.length>1?'#22ab8b14':'none'}"/><path d="${line}" fill="none" stroke="#229b80" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${points.map((p,i)=>`<circle cx="${30+i*step}" cy="${y(p.value)}" r="4" fill="#229b80"/><text x="${30+i*step}" y="205" text-anchor="${i===0?'start':i===points.length-1?'end':'middle'}" fill="#63758b" font-size="11">Mês ${p.month}</text>`).join('')}<text x="600" y="${y(0)+4}" fill="#72839a" font-size="10">0</text></svg><p class="life-help">Saldo + reserva + meta + investimentos + bens − dívidas − contas pendentes − despesas adiadas. Dinheiro emprestado não aumenta sua riqueza.</p></div>`;
  }
  function summaryMarkup(){
    const s=life().summaries?.at(-1);
    if(!s)return `<div class="life-summary"><span class="badge">SEU PRIMEIRO MÊS</span><p>Compare os lugares, planeje suas escolhas e avance o mês para ver o primeiro fechamento.</p></div>`;
    return `<div class="life-summary"><span class="badge green">ÚLTIMO FECHAMENTO · MÊS ${s.month}</span><h3>${esc(s.title||'Um mês de escolhas, um novo aprendizado.')}</h3><p>${esc(s.message||s.diagnosis||s.feedback||'Confira o histórico e compare o que entrou, o que saiu e o que ficou para os próximos meses.')}</p><div class="life-summary-values"><span>Renda do período <strong>${brl(s.income??s.totalIncome??0)}</strong></span><span>Despesas reconhecidas <strong>${brl(s.expenses??s.totalExpenses??0)}</strong></span><span>Patrimônio <strong>${brl(s.netWorth??metric().netWorth)}</strong></span></div></div>`;
  }
  function historyMarkup(){
    const history=life().history||[];
    return `<ol class="life-timeline">${history.slice(0,historyLimit).map(h=>`<li><span class="life-timeline-dot">${icon(h.kind==='income'?'arrow-up-right':h.kind==='expense'?'wallet':'check')}</span><div><strong>${esc(h.label||h.title||'Decisão registrada')}</strong><p>${esc(h.description||h.message||'')}</p><small>Mês ${h.month} ${h.concept?'· '+esc(h.concept):''}</small></div>${Number.isFinite(h.amount)?`<b class="${h.amount<0?'life-negative':'life-positive'}">${h.amount>0?'+':''}${brl(h.amount)}</b>`:''}</li>`).join('')}</ol>${history.length>historyLimit?'<button class="btn btn-secondary" data-life-history-more>Ver mais decisões</button>':''}`;
  }
  function render(focusSelector){
    const expanded=new Set([...container.querySelectorAll('details[data-simple-section][open]')].map(el=>el.dataset.simpleSection));
    container.innerHTML=life()?shellMarkup():setupMarkup();
    container.querySelectorAll('details[data-simple-section]').forEach(el=>{el.open=expanded.has(el.dataset.simpleSection);});
    if(focusSelector)container.querySelector(focusSelector)?.focus({preventScroll:true});
  }
  function act(action){
    const result=applyLifeAction(life(),action);
    feedback={...(result.feedback||{}),message:result.message};feedbackError=!result.ok;
    if(result.ok){commit(s=>{s.life=result.state;});for(const reward of result.rewards||[])award(reward.id,reward.xp,reward.coins,reward.label);}
    render();
    const resultNode=container.querySelector('.life-feedback');if(resultNode){resultNode.tabIndex=-1;resultNode.focus({preventScroll:true});resultNode.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});}
    return result;
  }
  function confirm(title,body,action,label='Confirmar decisão'){
    pendingAction=action;
    const dialog=container.querySelector('[data-life-dialog]');
    dialog.innerHTML=`<div class="dialog-header"><h2 id="life-confirm-title">${title}</h2><button class="icon-btn" data-life-cancel aria-label="Fechar">${icon('close')}</button></div>${body}<div class="life-form-actions"><button class="btn btn-secondary" data-life-cancel>Voltar e comparar</button><button class="btn btn-primary" data-life-confirm>${label}</button></div>`;
    dialog.addEventListener('cancel',()=>{pendingAction=null;},{once:true});dialog.showModal();
  }
  function invalid(message){feedback={title:'Vamos conferir os números.',message,concept:'Planejamento consciente',why:'Use valores válidos para que a consequência corresponda à sua escolha.'};feedbackError=true;render();container.querySelector('.life-feedback')?.scrollIntoView({block:'nearest'});}
  function validCredit(input){return Number.isSafeInteger(input.principal)&&input.principal>=10000&&input.principal<=500000&&[3,6,12].includes(input.months)&&[100,200].includes(input.rateBps);}
  function quoteData(form){const data=new FormData(form);creditDraft={principal:String(data.get('principal')),months:Number(data.get('months')),rateBps:Number(data.get('rate'))};return {...creditDraft,principal:amount(creditDraft.principal)};}
  const click=event=>{
    const button=event.target.closest('button,a[data-life-place]');if(!button||!container.contains(button)||button.disabled)return;
    if(button.hasAttribute('data-life-place')){event.preventDefault();const place=button.dataset.lifePlace;if(Object.hasOwn(places,place)){selectedPlace=place;feedback=null;comparison=null;render('#life-place-title');}return;}
    if(button.hasAttribute('data-life-back')){selectedPlace=null;feedback=null;render();container.querySelector('[data-life-place]')?.focus({preventScroll:true});return;}
    if(button.hasAttribute('data-life-dismiss')){feedback=null;render();return;}
    if(button.hasAttribute('data-life-history-more')){historyLimit+=12;render();return;}
    if(button.hasAttribute('data-life-cancel')){pendingAction=null;container.querySelector('[data-life-dialog]').close();return;}
    if(button.hasAttribute('data-life-confirm')){container.querySelector('[data-life-dialog]').close();const action=pendingAction;pendingAction=null;if(action?.type==='newJourney'){commit(s=>{s.life=null;});selectedPlace=null;feedback=null;render();}else if(action)act(action);return;}
    if(button.hasAttribute('data-life-new')){confirm('Começar outro capítulo?','<p>A nova jornada substituirá o personagem e os registros financeiros do FINOVA LIFE. Seu aprendizado, XP e os demais recursos FINOVA continuam salvos. Exporte uma cópia pelo perfil se quiser guardar esta história.</p>',{type:'newJourney'},'Criar nova jornada');return;}
    if(button.hasAttribute('data-life-credit-compare')){
      const input=quoteData(button.closest('form'));if(!validCredit(input)){invalid('Compare valores de R$ 100 a R$ 5.000, em 3, 6 ou 12 meses.');return;}
      comparison=[100,200].map(rate=>({...creditQuote(input.principal,rate,input.months),months:input.months}));act({type:'compareCredit',principal:input.principal,months:input.months});return;
    }
    if(button.hasAttribute('data-life-basket')){act({type:'groceries',basket:button.dataset.lifeBasket});return;}
    if(button.hasAttribute('data-life-buy')){
      const product=PRODUCTS.find(p=>p.id===button.dataset.lifeBuy);if(!product)return;
      const payment=button.dataset.lifePayment,q=creditQuote(product.cashPrice,product.rateBps,product.installmentMonths);
      confirm(payment==='cash'?'Esta compra cabe no seu momento?':'O compromisso continua nos próximos meses.',`<div class="life-confirm-product"><span class="badge">${product.category}</span><h3>${product.name}</h3><p>${product.description}</p><dl class="life-definition-list"><div><dt>Forma de pagamento</dt><dd>${payment==='cash'?'À vista':`${product.installmentMonths} parcelas`}</dd></div><div><dt>Valor total</dt><dd>${brl(payment==='cash'?product.cashPrice:q.total??q.totalPayment)}</dd></div>${payment==='installment'?`<div><dt>Parcela mensal</dt><dd>${brl(q.payment??q.monthlyPayment)}</dd></div><div><dt>Juros totais</dt><dd>${brl(q.interest??q.totalInterest)}</dd></div>`:''}</dl><p class="life-note">${payment==='cash'?'O valor será retirado do saldo agora.':'Você autoriza crédito para esta compra. A primeira parcela vence no próximo mês e compromete parte da sua renda futura.'}</p></div>`,{type:'buy',product:product.id,payment,confirmed:true},'Confirmar compra');return;
    }
    if(button.hasAttribute('data-life-course')){
      const course=COURSES.find(c=>c.id===button.dataset.lifeCourse);if(!course)return;
      confirm('Um investimento no seu aprendizado.',`<h3>${course.name}</h3><p>Custo agora: <strong>${brl(course.cost)}</strong>. Duração: ${course.duration} meses virtuais.</p><p>Ao concluir, você desenvolve ${course.skillName}. Uma vaga ainda depende de candidatura, requisitos e experiência; o salário não muda automaticamente.</p>`,{type:'enroll',course:course.id},'Confirmar matrícula');return;
    }
    if(button.hasAttribute('data-life-job')){act({type:'applyJob',job:button.dataset.lifeJob});return;}
    if(button.hasAttribute('data-life-event')){act({type:'event',choice:button.dataset.lifeEvent});return;}
    if(button.hasAttribute('data-life-redeem')){act({type:'redeem',investment:button.dataset.lifeRedeem});return;}
    if(button.hasAttribute('data-life-compound')){act({type:'compound',answer:Number(button.dataset.lifeCompound)});return;}
    if(button.hasAttribute('data-life-wants')){act({type:'identifyWants',answer:button.dataset.lifeWants});return;}
    if(button.hasAttribute('data-life-action')){
      const type=button.dataset.lifeAction;
      if(type==='payArrears'){act({type,amount:Math.min(metric().cash,metric().arrears)});return;}
      if(type==='advance'){
        const event=getCurrentEvent(life());
        if(!life().monthly.groceries||!event?.resolved){act({type});return;}
        confirm('Avançar para o próximo mês?',`<p>Este mês será fechado. A próxima renda, as despesas fixas, as parcelas, os juros e a evolução dos cursos serão processados <strong>uma vez</strong>.</p><div class="life-note">${brl(metric().monthlyDebt)} previstos em parcelas. Renda atual: ${brl(metric().income)}. Sua reserva e suas metas continuam com você.</div>`,{type},'Avançar mês');return;
      }
      if(type==='buyGoal'){confirm('Dar este passo no seu objetivo?','<p>O jogo verifica a meta e os recursos disponíveis. Em uma compra, o dinheiro sai da conta do objetivo e o bem é registrado pelo valor didático; reservas continuam guardadas.</p>',{type},'Confirmar objetivo');return;}
      act({type});
    }
  };
  const submit=event=>{
    const form=event.target;if(!container.contains(form)||!(form instanceof HTMLFormElement))return;
    if(form.hasAttribute('data-life-setup')){
      event.preventDefault();const data=new FormData(form),name=String(data.get('name')||'').trim();
      if(!name){form.querySelector('[data-life-setup-error]').textContent='Escolha um nome para começar.';form.elements.name.focus();return;}
      try{const created=createLife({name,avatar:String(data.get('avatar')),trajectory:String(data.get('trajectory')),goal:String(data.get('goal'))});commit(s=>{s.life=created;});selectedPlace=null;feedback={title:'Bem-vindo à Cidade Finova.',message:'Sua renda e suas contas fixas já foram registradas.',concept:'Renda, custos de vida e oportunidades',why:'Trajetórias diferentes começam com recursos, despesas e habilidades diferentes. O objetivo é aprender com o seu contexto.',alternative:'Comece pela residência para planejar ou pelo supermercado para comparar os essenciais.',future:'No botão Avançar mês, você acompanha os efeitos do plano ao longo do tempo.'};feedbackError=false;render();toast('Sua cidade está pronta.');}
      catch(error){form.querySelector('[data-life-setup-error]').textContent=error.message||'Confira as escolhas do personagem.';}return;
    }
    if(!form.hasAttribute('data-life-form'))return;
    event.preventDefault();const data=new FormData(form),type=form.dataset.lifeForm;
    if(type==='transfer'){const value=amount(data.get('amount'));if(!Number.isSafeInteger(value)||value<=0){invalid('Informe um valor maior que zero para guardar ou resgatar.');return;}act({type,target:String(data.get('target')),direction:event.submitter?.value||'save',amount:value});}
    if(type==='invest'){const value=amount(data.get('amount'));if(!Number.isSafeInteger(value)||value<=0){invalid('Informe um valor válido para aplicar.');return;}act({type,fund:String(data.get('fund')),amount:value});}
    if(type==='budget'){const leisure=amount(data.get('leisure')),saving=amount(data.get('saving'));if(!Number.isSafeInteger(leisure)||!Number.isSafeInteger(saving)){invalid('Use valores válidos no orçamento, como 100,00.');return;}act({type,leisure,saving});}
    if(type==='credit'){
      const input=quoteData(form);if(!validCredit(input)){invalid('Use um empréstimo de R$ 100 a R$ 5.000, em 3, 6 ou 12 meses, nas taxas disponíveis.');return;}
      const q=creditQuote(input.principal,input.rateBps,input.months);
      confirm('Crédito é um compromisso futuro.',`<p>Você está autorizando um empréstimo virtual. O saldo aumenta agora e uma dívida de igual principal é criada; isso não aumenta seu patrimônio líquido.</p><dl class="life-definition-list"><div><dt>Valor recebido</dt><dd>${brl(input.principal)}</dd></div><div><dt>Juros</dt><dd>${input.rateBps/100}% ao mês</dd></div><div><dt>Parcelas</dt><dd>${input.months} × ${brl(q.payment??q.monthlyPayment)}</dd></div><div><dt>Total estimado</dt><dd>${brl(q.total??q.totalPayment)}</dd></div></dl><p class="life-help">Primeiro vencimento no mês seguinte. Se faltar saldo, a dívida continua visível e os efeitos aparecem no histórico.</p>`,{type:'loan',...input,confirmed:true},'Autorizar empréstimo');
    }
  };
  const toggle=event=>{const details=event.target;if(!details.matches?.('details[data-life-tool]')||!selectedPlace)return;const index=Number(details.dataset.lifeTool);if(details.open){toolOpen[selectedPlace]=index;container.querySelectorAll('details[data-life-tool]').forEach(other=>{if(other!==details)other.open=false;});}else if(toolOpen[selectedPlace]===index)toolOpen[selectedPlace]=-1;};
  container.addEventListener('click',click);container.addEventListener('submit',submit);container.addEventListener('toggle',toggle,true);render();
  return {destroy(){container.removeEventListener('click',click);container.removeEventListener('submit',submit);container.removeEventListener('toggle',toggle,true);container.replaceChildren();}};
}
