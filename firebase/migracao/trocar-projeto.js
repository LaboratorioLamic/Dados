#!/usr/bin/env node
// Troca o projeto Firebase usado pelo portal e por todos os módulos (config web, URL do banco, projectId).
//
//   node firebase/migracao/trocar-projeto.js applamic dados-lamic            → só mostra o que mudaria
//   node firebase/migracao/trocar-projeto.js applamic dados-lamic --aplicar  → grava os arquivos
//
// Para voltar: o mesmo comando com os projetos invertidos (ou `git checkout -- .` antes do commit).
// Só troca textos exatos da configuração (lista em projetos.json); comentários que citam o projeto
// entre aspas também mudam. Também sobe a versão do cache do service worker, para todos receberem
// os arquivos novos. Não grava nada no Firebase.
'use strict';
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..', '..');
const PROJETOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'projetos.json'), 'utf8'));
const [de, para] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const aplicar = process.argv.includes('--aplicar');

if (!PROJETOS[de] || !PROJETOS[para] || de === para) {
  console.error(`Uso: node ${path.relative(process.cwd(), __filename)} <de> <para> [--aplicar]`);
  console.error('Projetos conhecidos: ' + Object.keys(PROJETOS).filter((k) => !k.startsWith('_')).join(', '));
  process.exit(1);
}
const A = PROJETOS[de], B = PROJETOS[para];

// Ordem importa: appId contém o messagingSenderId; os textos longos vão antes.
const CAMPOS = ['appId', 'apiKey', 'databaseHost', 'storageBucket', 'authDomain', 'messagingSenderId'];
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const trocas = CAMPOS.map((c) => [new RegExp(escRe(A[c]), 'g'), B[c], c]);
// projectId só quando aparece sozinho entre aspas ('applamic' ou "applamic")
trocas.push([new RegExp(`(['"])${escRe(A.projectId)}\\1`, 'g'), `$1${B.projectId}$1`, 'projectId']);

const IGNORAR = new Set(['.git', 'node_modules', 'vendor', 'migracao']);
const EXT = /\.(js|mjs|html|gs)$/i;
function* arquivos(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORAR.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* arquivos(p);
    else if (EXT.test(e.name)) yield p;
  }
}

let total = 0, nArq = 0;
for (const arq of arquivos(RAIZ)) {
  const antes = fs.readFileSync(arq, 'utf8');
  let depois = antes;
  const cont = {};
  for (const [re, novo, campo] of trocas) {
    depois = depois.replace(re, (...m) => {
      cont[campo] = (cont[campo] || 0) + 1;
      return campo === 'projectId' ? novo.split('$1').join(m[1]) : novo;   // $1 = a aspa encontrada
    });
  }
  const rel = path.relative(RAIZ, arq).replace(/\\/g, '/');
  if (depois === antes) continue;
  const n = Object.values(cont).reduce((a, b) => a + b, 0);
  total += n; nArq++;
  console.log(`${rel}: ${n} (${Object.entries(cont).map(([k, v]) => `${k}×${v}`).join(', ')})`);
  if (aplicar) fs.writeFileSync(arq, depois, 'utf8');
}

// versão do cache do portal
const sw = path.join(RAIZ, 'service-worker.js');
const swTxt = fs.readFileSync(sw, 'utf8');
const m = swTxt.match(/lamic-portal-v(\d+)/);
if (m) {
  const nova = `lamic-portal-v${+m[1] + 1}`;
  console.log(`service-worker.js: cache ${m[0]} → ${nova}`);
  if (aplicar) fs.writeFileSync(sw, swTxt.replace(m[0], nova), 'utf8');
}

console.log(`\n${total} trocas em ${nArq} arquivos (${de} → ${para}). ${aplicar ? 'GRAVADO.' : 'Nada gravado: rode com --aplicar.'}`);
if (aplicar) {
  console.log('Confira com `git diff --stat`, depois commit e push. Os scripts do Google Apps Script (uploads e backup)');
  console.log('ficam fora deste repositório e precisam aceitar o novo projectId: veja PLANO.md, passo 8.');
}
