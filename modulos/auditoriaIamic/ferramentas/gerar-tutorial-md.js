// Atualiza o Tutorial.md a partir de script/tutoriais.js (fonte de verdade).
// Uso, na pasta do módulo:  node ferramentas/gerar-tutorial-md.js
// Mantém o texto antes de "## Índice" (regra de manutenção e explicação) e refaz o resto.
// Lembre de trocar a data de revisão no topo do Tutorial.md.
const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(raiz, 'script', 'tutoriais.js'), 'utf8');
const TUT_MODULOS = { geral: 'Primeiros passos', dashboard: 'Dashboard', atividades: 'Atividades', auditoria: 'Rotinas', documentos: 'Documentos', reunioes: 'Reuniões', ocorrencias: 'Ocorrências', rnc: 'RNC', backup: 'Backup', config: 'Configurações' };
const abaBtnTut = aba => '#tab' + aba.charAt(0).toUpperCase() + aba.slice(1);
const passoMenuTut = (aba, titulo, texto, extra = {}) => ({ alvo: abaBtnTut(aba), titulo, texto, acao: 'clique', avancaSe: () => true, ...extra });
const nada = () => () => {};
const ctx = { passoMenuTut, irAbaTut: nada, abrirMenuTut: () => {}, fecharMenuTut: () => {}, fecharPopsTut: () => {}, qsTut: () => null, visivelTut: () => false,
  abaPermitidaTut: () => true, adminTut: () => true, usuarioTut: () => null };
const TUTORIAIS = new Function(...Object.keys(ctx), src + '\nreturn TUTORIAIS;')(...Object.values(ctx));
const limpa = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const alvo = p => !p.alvo ? '— (cartão central)' : typeof p.alvo === 'function'
  ? '`' + ((p.alvo.toString().match(/qsTut\(['`]([^'`]+)['`]\)/) || [])[1] || 'grupo do campo') + '`'
  : '`' + (Array.isArray(p.alvo) ? p.alvo.join('` ou `') : p.alvo) + '`';
const acao = p => !p.alvo ? 'ver' : p.acao + (p.acao === 'digitar' && p.valor != null ? ` (sugestão: "${p.valor}")` : '');
const NOMES_PERM = { permEditarCardsTut: 'editar cards', permReuTut: 'criar/editar reuniões', permOcTut: 'registrar ocorrências', permRncTut: 'criar/editar RNC' };
// permitido em tutoriais.js: recupera o nome da regra pelo texto da fonte
const permDoFonte = id => { const m = src.match(new RegExp(`id: '${id}'[^\\n]*permitido: (\\w+)`)); return m ? m[1] : ''; };
let md = '';
md += '## Índice\n\n| # | id | Grupo | Tutorial | Permissão | Passos |\n|---|---|---|---|---|---|\n';
const reqF = t => { const p = permDoFonte(t.id); return [t.abas.length ? 'aba ' + t.abas.join(', ') : '', p ? NOMES_PERM[p] || p : ''].filter(Boolean).join(' + ') || 'todos'; };
TUTORIAIS.forEach((t, i) => { md += `| ${i + 1} | \`${t.id}\` | ${TUT_MODULOS[t.modulo]} | ${t.titulo} | ${reqF(t)} | ${t.passos.length} |\n`; });
let mod = '';
TUTORIAIS.forEach(t => {
  if (t.modulo !== mod) { mod = t.modulo; md += `\n## ${TUT_MODULOS[mod]}\n`; }
  md += `\n### ${t.titulo}\n\n- **id:** \`${t.id}\` · **ícone:** \`${t.icone}\` · **permissão:** ${reqF(t)}\n- **Objetivo:** ${t.desc}\n\n| # | Alvo | Ação | Legenda |\n|---|---|---|---|\n`;
  t.passos.forEach((p, i) => {
    const extra = [p.esperar ? `espera \`${p.esperar}\`` : '', p.pular ? 'condicional' : '', p.avancaSe ? 'avança se deu certo' : ''].filter(Boolean).join(' · ');
    md += `| ${i + 1} | ${alvo(p).replace(/\|/g, '\\|')} | ${acao(p)}${extra ? ` · ${extra}` : ''} | **${limpa(p.titulo)}** — ${limpa(p.texto).replace(/\|/g, '\\|')} |\n`;
  });
});
const arq = path.join(raiz, 'Tutorial.md');
const atual = fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8') : '';
const i = atual.indexOf('## Índice');
fs.writeFileSync(arq, (i >= 0 ? atual.slice(0, i) : (atual ? atual.trimEnd() + '\n\n' : '# GESTÃO OPERACIONAL — Tutoriais\n\n')) + md);
console.log(`Tutorial.md atualizado: ${TUTORIAIS.length} tutoriais.`);
