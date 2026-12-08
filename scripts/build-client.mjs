import {readFile,stat} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// O FINOVA é buildless: módulos ES nativos funcionam diretamente no Live Server.
// Este comando apenas verifica os arquivos; não altera os fontes ou os dados.
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const html=await readFile(path.join(root,'index.html'),'utf8');
for(const match of html.matchAll(/(?:src|href)="\.\/([^"#?]+)"/g))await stat(path.join(root,match[1]));
const scripts=['platform','platform-store','platform-icons','academy','academy-content','simulator','finance','finance-view','finance-guide','budget','planning','investments','invest-content','icons','life','life-engine','life-data','life-city','trail','trail-activity','trail-practice','trail-engine','trail-content','trail-theme'];
for(const script of scripts){
  const result=spawnSync(process.execPath,['--check',path.join(root,script+'.js')],{encoding:'utf8',windowsHide:true});
  if(result.status!==0)throw Error(result.stderr||'JavaScript inválido: '+script);
}
console.log(`FINOVA verificado: HTML, CSS, assets e ${scripts.length} módulos JavaScript. Pronto para Live Server.`);
