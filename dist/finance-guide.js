export const everydayCategories=[
 {name:'Salário',symbol:'💼',group:'income'}, {name:'Mesada',symbol:'🪙',group:'income'}, {name:'Renda extra',symbol:'✨',group:'income'}, {name:'Outras entradas',symbol:'↗',group:'income'},
 {name:'Alimentação',symbol:'🍽️',group:'essential'}, {name:'Transporte',symbol:'🚌',group:'nonessential'}, {name:'Educação',symbol:'📚',group:'nonessential'}, {name:'Lazer',symbol:'🎟️',group:'nonessential'}, {name:'Compras',symbol:'🛍️',group:'nonessential'}, {name:'Saúde',symbol:'❤️',group:'essential'}, {name:'Moradia',symbol:'🏠',group:'essential'}, {name:'Outros gastos',symbol:'🧾',group:'nonessential'}
];
export function categorySymbol(name){
 const exact=everydayCategories.find(c=>c.name===name);if(exact)return exact.symbol;
 if(/salário|renda/i.test(name))return '💼';if(/aliment|refei|supermercado|restaur|padaria/i.test(name))return '🍽️';
 if(/saúde|farmácia/i.test(name))return '❤️';if(/escola|curso|faculdade/i.test(name))return '📚';if(/transporte|combust|veícul/i.test(name))return '🚌';
 if(/moradia|luz|água|gás|condomínio|iptu/i.test(name))return '🏠';return '🧾';
}
export const localDay=(date=new Date())=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
export function normalizeHabits(raw){
 const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
 const days=[...new Set(Array.isArray(raw?.days)?raw.days.filter(d=>validDate(d)&&d<=localDay()):[])].sort().slice(-3660);
 const g=raw?.goal;const goal=g&&typeof g.name==='string'&&g.name.trim()&&Number.isFinite(g.target)&&g.target>0&&g.target<=999999999.99&&Number.isFinite(g.saved)&&g.saved>=0&&g.saved<=999999999.99?{name:g.name.trim().slice(0,80),target:Math.round(g.target*100)/100,saved:Math.round(g.saved*100)/100}:null;
 return {days,goal};
}
export function categoryTotals(entries){
 const sums=new Map();for(const e of entries)if(e.type==='expense')sums.set(e.category,(sums.get(e.category)||0)+Math.round(e.amount*100));
 return [...sums].map(([category,cents])=>({category,amount:cents/100})).sort((a,b)=>b.amount-a.amount||a.category.localeCompare(b.category,'pt-BR'));
}
export function financeGuidance(entries){
 if(!entries.length)return 'Comece com uma entrada ou um gasto de hoje. Não precisa lembrar de tudo de uma vez.';
 const income=entries.filter(e=>e.type==='income').reduce((s,e)=>s+Math.round(e.amount*100),0),expenses=entries.filter(e=>e.type==='expense').reduce((s,e)=>s+Math.round(e.amount*100),0);
 if(!income&&expenses)return 'Você já registrou gastos. Se também recebeu dinheiro neste mês, adicione as entradas para completar o retrato do seu mês.';
 if(expenses>income)return 'Até agora, os gastos registrados passam do dinheiro que entrou. Confira se faltam entradas e escolha uma conta de cada vez para revisar.';
 if(!expenses)return 'Suas entradas estão anotadas. Registre também os gastos, inclusive os pequenos, para entender o que fica disponível.';
 return 'Seu mês está tomando forma. Toque em uma categoria no gráfico para conferir os gastos e decidir o que quer manter ou ajustar.';
}
export function financeMilestones(entries,habits){
 const categorized=entries.filter(e=>e.type==='expense'&&!/^(Outr|Outros)/i.test(e.category)).length;
 return [
  {id:'finance-first',title:'Primeiro passo',description:'Registre sua primeira movimentação.',done:entries.length>0,xp:25,coins:5},
  {id:'finance-organized',title:'Cada gasto em seu lugar',description:'Registre três gastos com categorias específicas.',done:categorized>=3,xp:40,coins:10},
  {id:'finance-goal',title:'Um plano para você',description:'Defina uma meta que faça sentido para sua vida.',done:!!habits.goal,xp:30,coins:5},
  {id:'finance-follow',title:'Criando um hábito',description:`Acompanhe suas finanças em três dias diferentes (${Math.min(3,habits.days.length)}/3).`,done:habits.days.length>=3,xp:50,coins:10}
 ];
}
