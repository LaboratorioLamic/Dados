#!/usr/bin/env node
// Monta, a partir do backup completo do portal (Administração › Backups › "Baixar todos os módulos"),
// o JSON do banco inteiro para importar no console do Firebase do projeto novo
// (Realtime Database › ⋮ › Importar JSON, na raiz).
//
//   node firebase/migracao/montar-banco.js <backup_lamic_*.json> --admin <login> --uid <UID> [--v 0] [--saida banco.json]
//
// --admin/--uid: o administrador que entra primeiro no banco novo. Antes, crie a conta dele em
//   Authentication › Adicionar usuário, com e-mail <login>.<v>@dados-lamic.app, e copie o UID gerado.
//   Use --v 1 (e o e-mail <login>.1@...) se o e-mail com .0 já existir no Auth do projeto novo.
//
// As contas de acesso (logins/uids) dos demais NÃO vão no arquivo: os UIDs são do Auth do projeto
// antigo e não valem no novo. Depois do primeiro login do administrador, "Importar lista" (no mesmo
// backup) cria a conta de cada um com a senha padrão e grava logins/uids. Perfis, grupos, CPFs e os
// dados de todos os módulos vão inteiros.
//
// Só lê o arquivo e grava o JSON de saída: não acessa o Firebase. O arquivo tem CPFs: não o coloque no Git.
'use strict';
const fs = require('fs');

const args = process.argv.slice(2);
const opc = (n, pad) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : pad; };
const entrada = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const admin = opc('admin'), uid = opc('uid'), v = +opc('v', '0'), saida = opc('saida', 'banco-novo.json');

function sair(msg) { console.error('ERRO: ' + msg); process.exit(1); }
if (!entrada) sair('informe o arquivo de backup (backup_lamic_*.json).');
if (!admin || !uid) sair('informe --admin <login> e --uid <UID da conta criada no Authentication do projeto novo>.');
if (!/^[a-z0-9]{1,14}$/.test(admin)) sair('login do administrador inválido.');
if (!/^[A-Za-z0-9]{20,128}$/.test(uid)) sair('UID inválido (copie do Authentication do projeto novo).');
if (!Number.isInteger(v) || v < 0 || v > 50) sair('--v inválido.');

const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const b = JSON.parse(fs.readFileSync(entrada, 'utf8'));
if (b.formato !== 'lamic-backup' || !ehObj(b.modulos)) sair('este arquivo não é um backup do portal (formato lamic-backup).');
const M = b.modulos;
if (!ehObj(M.contas) || !ehObj(M.contas.usuarios)) sair('o backup não tem o módulo "Usuários do portal" (use "Baixar todos os módulos").');
if (!ehObj(M.portal) || !ehObj(M.portal.grupos)) sair('o backup não tem o módulo "Portal" (grupos).');

const u = M.contas.usuarios[admin];
if (!ehObj(u)) sair(`o login "${admin}" não existe no backup.`);
if (u.grupo !== 'admin' || u.ativo === false) sair(`"${admin}" não é administrador ativo no backup.`);

const banco = {}, origem = {};
for (const [mod, nos] of Object.entries(M)) {
  if (!ehObj(nos)) continue;
  for (const [no, val] of Object.entries(nos)) {
    if (val === null || val === undefined) continue;
    if (mod === 'contas' && (no === 'logins' || no === 'uids')) continue;
    if (no in banco) sair(`o nó "${no}" aparece em dois módulos (${origem[no]} e ${mod}).`);
    banco[no] = val; origem[no] = mod;
  }
}
banco.logins = { [admin]: { v, uid, trocar: true } };
banco.uids = { [uid]: admin };

const json = JSON.stringify(banco);
fs.writeFileSync(saida, json, 'utf8');

const n = (o) => (ehObj(o) ? Object.keys(o).length : 0);
const ativos = Object.values(M.contas.usuarios).filter((x) => ehObj(x) && x.ativo !== false).length;
console.log(`Backup de "${b.projeto}" gerado em ${new Date(b.gerado_em).toLocaleString('pt-BR')} por ${b.por}.`);
console.log(`Nós na raiz (${Object.keys(banco).length}): ${Object.keys(banco).sort().join(', ')}`);
console.log(`Usuários: ${n(M.contas.usuarios)} (${ativos} ativos) · CPFs: ${n(M.contas.cpfs)} · grupos: ${n(M.portal.grupos)}`);
console.log(`Administrador inicial: ${admin} → e-mail no Auth: ${admin}.${v}@dados-lamic.app, UID ${uid}`);
console.log(`Gravado: ${saida} (${(json.length / 1048576).toFixed(1)} MB). Contém CPFs: guarde fora do Git e apague depois da migração.`);
