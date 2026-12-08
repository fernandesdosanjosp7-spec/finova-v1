const button=document.querySelector('#trail-theme');
let explicit;
try{explicit=localStorage.getItem('finova-theme');}catch{}

function apply(){const dark=explicit==='dark';document.documentElement.dataset.theme=dark?'dark':'light';button?.setAttribute('aria-pressed',String(dark));document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#243c48':'#eef3f2');}
apply();
button?.addEventListener('click',()=>{explicit=document.documentElement.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('finova-theme',explicit);}catch{}apply();});
