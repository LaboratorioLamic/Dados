// ═══════════════════════════════════════════════════════════════
// hierarquia.js — Hierarquia de valor entre tabelas de preço
// ═══════════════════════════════════════════════════════════════
//
// Particular ≥ 1ª tabela ≥ 2ª ≥ … (ordem em config/hierarquia/ordem).
// Cada tabela da hierarquia não pode passar do menor preço das que estão
// acima dela (exames sem preço numa tabela são pulados). Tabelas ativas fora
// da hierarquia só precisam ficar ≤ Particular.

const TOL_HIER = 0.004;

// Ids das tabelas na hierarquia (ativas = só as que entram na verificação)
function ordemHierarquia(soAtivas = true) {
  const h = ESTADO.hierarquia;
  const ids = h?.definida ? (Array.isArray(h.ordem) ? h.ordem : Object.values(h.ordem || {}))
    : PADRAO_HIERARQUIA.map(n => tabelasLista().find(t => normalizar(t.nome) === normalizar(n))?.id);
  return [...new Set(ids)].filter(id => id && ESTADO.tabelas[id] && (!soAtivas || ESTADO.tabelas[id].ativa !== false));
}
const foraHierarquia = (soAtivas = true) => tabelasLista(!soAtivas).filter(t => !ordemHierarquia(false).includes(t.id)).map(t => t.id);
// Comparador de alvos pela hierarquia: Particular, depois a ordem configurada, depois as demais por nome
function compararAlvosHier(a, b, nomeA = nomeAlvoHier(a), nomeB = nomeAlvoHier(b)) {
  const ordem = ordemHierarquia(false);
  const pos = x => x === 'particular' ? -1 : (ordem.indexOf(x) < 0 ? 1e6 : ordem.indexOf(x));
  return pos(a) - pos(b) || String(nomeA).localeCompare(String(nomeB), 'pt-BR');
}
const nomeAlvoHier = a => a === 'particular' ? 'PARTICULAR' : ESTADO.tabelas[a]?.nome || '?';

// Preço salvo de um exame numa tabela da hierarquia
const precoSalvoHier = (a, k) => a === 'particular' ? ESTADO.exames[k]?.precoPraticado || null : ESTADO.tabelas[a]?.precos?.[k] ?? null;

// Quebras de um exame. preco(alvo, chave) permite simular (ex.: rascunho da grade).
// → [{ tipo: 'ordem' | 'fora', alvo, nome, p, teto: { alvo, nome, p } }]
// so (opcional): verifica apenas entre esses alvos
function quebrasHierarquia(k, preco = precoSalvoHier, so = null) {
  const q = [];
  let teto = null;
  ['particular', ...ordemHierarquia()].filter(a => !so || so.includes(a)).forEach(a => {
    const p = preco(a, k);
    if (p == null) return;
    if (teto && p > teto.p + TOL_HIER) q.push({ tipo: 'ordem', alvo: a, nome: nomeAlvoHier(a), p, teto });
    if (!teto || p < teto.p) teto = { alvo: a, nome: nomeAlvoHier(a), p };
  });
  const part = !so || so.includes('particular') ? preco('particular', k) : null;
  if (part != null) foraHierarquia().filter(a => !so || so.includes(a)).forEach(a => {
    const p = preco(a, k);
    if (p != null && p > part + TOL_HIER) q.push({ tipo: 'fora', alvo: a, nome: nomeAlvoHier(a), p, teto: { alvo: 'particular', nome: 'PARTICULAR', p: part } });
  });
  return q;
}
const textoQuebra = x => `${x.nome} ${fmt(x.p)} > ${x.teto.nome} ${fmt(x.teto.p)}`;

// Todos os exames visíveis com quebra
function mapaQuebras() {
  return examesVisiveis().filter(e => e.ativo !== false)
    .map(e => ({ e, k: e.id, q: quebrasHierarquia(e.id) }))
    .filter(x => x.q.length);
}

// ── Aba Hierarquia (tela Tabelas) ─────────────────────────────
const hier = { q: '', tab: '', pag: 1, cmp: [], modo: 'ambos', sit: '', sel: new Set() };          // os valores editados ficam no rascunho do usuário (RASC)
const emRascHier = (a, k) => k in rasc(a) && !propPendente(a, k);
const precoHier = (a, k) => emRascHier(a, k) ? rasc(a)[k] : precoSalvoHier(a, k);
const editaHier = a => a === 'particular' ? pode('exames', 'editar') : pode('tabelas', 'editar');

// Resumo publicado de cada tabela (calculado uma vez por desenho da aba)
let _statsHier = {};
const statsHier = a => _statsHier[a] ??= statsAlvo(ctxAlvo(a));
const itensStatsHier = a => { const s = statsHier(a); return [
  ['Exames', num(s.n, 0), 'Exames com preço na tabela', ''],
  ['Desconto', a === 'particular' || s.desc == null ? '—' : pct(s.desc), a === 'particular' ? 'Tabela base: sem desconto' : 'Desconto médio sobre a Particular', ''],
  ['Margem', s.media == null ? '—' : pct(s.media), 'Margem média', s.media < 0 ? 'neg' : '']
]; };
const htmlStatsHier = a => `<div class="hier-st">${itensStatsHier(a).map(([r, v, t, c]) => `<div title="${t}"><small>${r}</small><b class="${c}">${v}</b></div>`).join('')}</div>`;
const textoStatsHier = a => [nomeAlvoHier(a), ...itensStatsHier(a).map(([r, v]) => `${r}: ${v}`)].join('\n');

function desenharPaneHierarquia() {
  _statsHier = {};
  const el = document.getElementById('tabelas-hierarquia');
  const edit = pode('tabelas', 'editar') || pode('tabelas', 'criar');
  const ordem = ordemHierarquia(false), fora = foraHierarquia(false);
  const item = (id, i) => {
    const t = ESTADO.tabelas[id], inat = t.ativa === false;
    return `<div class="hier-i ${inat ? 'off' : ''}"><span class="hier-n">${i + 1}</span><span class="po-ic" style="--c:${t.cor}"><i class="fa-solid ${t.icone}"></i></span>
      <div class="hier-t"><b>${esc(t.nome)}</b><small>${inat ? 'inativa: fora da verificação' : `≤ ${i ? esc(ESTADO.tabelas[ordem[i - 1]].nome) : 'PARTICULAR'}`}</small></div>
      ${edit ? `<div class="acts"><button title="Subir" ${i ? '' : 'disabled'} onclick="moverHierarquia('${id}',-1)"><i class="fa-solid fa-arrow-up"></i></button><button title="Descer" ${i < ordem.length - 1 ? '' : 'disabled'} onclick="moverHierarquia('${id}',1)"><i class="fa-solid fa-arrow-down"></i></button><button title="Tirar da hierarquia" onclick="tirarHierarquia('${id}')"><i class="fa-solid fa-xmark"></i></button></div>` : ''}${htmlStatsHier(id)}</div>`;
  };
  el.innerHTML = `<div class="hier-grid">
    <div class="card">
      <div class="card-h"><h3><i class="fa-solid fa-stairs"></i>Hierarquia de valor</h3></div>
      <div class="hier-lista">
        <div class="hier-i topo"><span class="hier-n"><i class="fa-solid fa-star"></i></span><span class="po-ic" style="--c:#00a8cc"><i class="fa-solid fa-user"></i></span><div class="hier-t"><b>Particular</b><small>tabela base: maior valor</small></div><i class="fa-solid fa-lock muted"></i>${htmlStatsHier('particular')}</div>
        ${ordem.map(item).join('') || '<div class="hint" style="padding:8px 4px">Nenhuma tabela na hierarquia.</div>'}
      </div>
      <div class="sec-t" style="margin:14px 18px 8px"><i class="fa-solid fa-arrow-down-short-wide"></i>Fora da hierarquia · só ≤ Particular</div>
      <div class="hier-lista">${fora.map(id => { const t = ESTADO.tabelas[id]; return `<div class="hier-i ${t.ativa === false ? 'off' : ''}"><span class="po-ic" style="--c:${t.cor}"><i class="fa-solid ${t.icone}"></i></span>
          <div class="hier-t"><b>${esc(t.nome)}</b><small>${t.ativa === false ? 'inativa' : '≤ Particular'}</small></div>
          ${edit ? `<div class="acts"><button title="Incluir no fim da hierarquia" onclick="incluirHierarquia('${id}')"><i class="fa-solid fa-plus"></i></button></div>` : ''}${htmlStatsHier(id)}</div>`; }).join('') || '<div class="hint" style="padding:8px 4px">Todas as tabelas estão na hierarquia.</div>'}</div>
      <div class="foot"><span><i class="fa-solid fa-circle-info"></i> Cada tabela não pode passar do menor preço das que estão acima. Exame sem preço numa tabela é pulado.</span></div>
    </div>
    <div class="card" id="hier-res"></div></div>`;
  desenharQuebras();
  // rascunhos de todas as tabelas: lidos uma vez por usuário
  const u = usuarioAtual()?.id;
  if (u && hier.usuario !== u) carregarRascExames().then(() => { hier.usuario = u; redesenharHier(); }, e => console.error(e));
}

function desenharQuebras() {
  const el = document.getElementById('hier-res');
  if (!el) return;
  const todas = baseHier(), cmp = cmpHier(), ordem = ordemHierarquia();
  const cols = cmp.length ? cmp : ['particular', ...ordem];
  const porTab = {};
  todas.forEach(x => x.q.forEach(q => { porTab[q.alvo] = (porTab[q.alvo] || 0) + 1; }));
  const ls = filtrarHier(todas);
  const n = Math.max(1, Math.ceil(ls.length / 50));
  if (hier.pag > n) hier.pag = n;
  const fora = cmp.length ? [] : foraHierarquia().filter(a => porTab[a]);
  const edit = pode('tabelas', 'editar');
  const cel = (x, a) => {
    const p = precoHier(a, x.k), qb = x.qs.find(q => q.alvo === a), ed = emRascHier(a, x.k), pend = propPendente(a, x.k);
    if (pend) return `<td class="num ${qb ? 'hier-bad' : ''}" title="${qb ? esc(textoQuebra(qb)) : ''}">${htmlTravaProposta(pend)}</td>`;
    // exame sem preço na tabela: com permissão, o campo vem vazio para incluir o valor
    return `<td class="num ${qb ? 'hier-bad' : p == null && cmp.length ? 'hier-falta' : p == null && !edit ? 'muted' : ''}" data-a="${a}" title="${qb ? esc(textoQuebra(qb)) : ''}">${!editaHier(a) || !hier.usuario ? (p == null ? '—' : fmt(p))
      : `<input class="hier-in ${ed ? 'on' : ''}" type="number" step="0.01" min="0" value="${p == null ? '' : p.toFixed(2)}" placeholder="—" oninput="editarHier(this)" onkeydown="teclaHier(event)" onfocus="this.select()">`}</td>`;
  };
  montarFiltrosHier(el);
  document.getElementById('hier-cab').innerHTML = `<h3><i class="fa-solid ${cmp.length ? 'fa-code-compare' : 'fa-triangle-exclamation'}" style="color:var(--${cmp.length ? 'cyan' : 'amber'})"></i>${cmp.length ? `Comparação: ${cmp.map(a => esc(nomeAlvoHier(a))).join(' × ')}` : 'Exames que quebram a hierarquia'}</h3>
      <span>${todas.length ? `${num(todas.length, 0)} exame(s)${cmp.length ? cmp.map(a => [a, todas.filter(x => x.falta.includes(a)).length]).filter(f => f[1]).map(([a, f]) => ` · ${num(f, 0)} faltam em ${esc(nomeAlvoHier(a))}`).join('') : ''}` : cmp.length ? 'nenhum exame' : 'nenhuma quebra'}</span>`;
  document.getElementById('hier-acoes').innerHTML = `${htmlAcoesHier(ls)}
      ${todas.length && pode('tabelas', 'exportar') ? '<button class="btn sm" onclick="exportarQuebras()"><i class="fa-solid fa-file-csv"></i>Exportar</button>' : ''}`;
  atualizarFiltrosHier(todas.length, porTab, todas.filter(x => passaSitHier(x, 'rasc')).length);
  document.getElementById('hier-corpo').innerHTML = `
    <div class="alert x" id="hier-bar" style="display:none;margin:10px 18px 0;align-items:center"></div>
    <div class="tbl-wrap" style="margin-top:10px"><table class="tab-hier"><thead><tr>${edit ? `<th><input type="checkbox" title="Marcar todos do filtro" ${ls.length && ls.every(x => hier.sel.has(x.k)) ? 'checked' : ''} onchange="marcarTodosHier(this.checked)"></th>` : ''}<th>MN</th><th class="desc">Exame</th>
      ${cols.map(a => `<th class="num" title="${esc(textoStatsHier(a))}"><div class="hier-th">${esc(nomeAlvoHier(a))}</div></th>${cmp.length ? `${a === 'particular' ? '' : '<th class="num hier-dm" title="Desconto sobre a Particular">Desc.</th>'}<th class="num hier-dm">Margem</th>` : ''}`).join('')}
      ${fora.length ? '<th>Fora da hierarquia</th>' : ''}<th></th></tr></thead>
      <tbody>${ls.slice((hier.pag - 1) * 50, hier.pag * 50).map(x => {
        x.qs = quebrasHierarquia(x.k, precoHier, cmp.length ? cmp : null);          // com os valores em edição
        const qf = x.q.filter(q => q.tipo === 'fora'), alvo = (x.q.find(q => q.alvo === hier.tab) || x.q[0])?.alvo || cols[cols.length - 1];
        return `<tr data-k="${esc(x.k)}">${edit ? `<td><input type="checkbox" ${hier.sel.has(x.k) ? 'checked' : ''} onchange="marcarHier(this)"></td>` : ''}<td class="mn"><a href="#" class="lk-mn" onclick="abrirFicha('${esc(x.k)}');return false">${esc(x.e.mn)}</a></td>
          <td class="desc" title="${esc(x.e.descricao)}">${esc(x.e.descricao)}</td>
          ${cols.map(a => cel(x, a) + (cmp.length ? htmlDmHier(a, x.k) : '')).join('')}
          ${fora.length ? `<td>${qf.map(q => `<span class="tag hier-tag" title="${esc(textoQuebra(q))}">${esc(q.nome)}<b>${fmt(q.p)}</b></span>`).join('') || '<span class="muted">—</span>'}</td>` : ''}
          <td class="acts">${edit && cmp.length === 2 ? `<button title="Inverter os valores deste exame" onclick="inverterHier(this.closest('tr').dataset.k)"><i class="fa-solid fa-right-left"></i></button>` : ''}${edit && x.q.length ? `<button title="Corrigir na grade de ${esc(nomeAlvoHier(alvo))}" onclick="corrigirQuebra('${alvo}','${esc(x.e.mn)}')"><i class="fa-solid fa-pen-to-square"></i></button>` : ''}</td></tr>`;
      }).join('') || `<tr><td colspan="${cols.length * (cmp.length ? 3 : 1) + 5}">${vazio('fa-circle-check', todas.length || cmp.length ? 'Nenhum exame com esses filtros' : '<b>Hierarquia respeitada</b><br>Nenhum exame quebra a ordem de valor entre as tabelas.')}</td></tr>`}</tbody></table></div>
    <div class="foot">${paginacao(ls.length, hier.pag, 50, 'paginaQuebras')}</div>`;
  desenharBarraHier();
}
function paginaQuebras(p) { hier.pag = p; desenharQuebras(); }

// ── Edição direta do valor na lista de quebras ────────────────
function editarHier(inp) {
  const td = inp.closest('td'), tr = inp.closest('tr'), a = td.dataset.a, k = tr.dataset.k;
  const v = inp.value.trim() === '' ? NaN : Math.round(parseFloat(inp.value) * 100) / 100;
  definirRasc(ctxAlvo(a), k, isNaN(v) || v <= 0 ? undefined : v);
  // realça de novo a linha sem recriar os campos (mantém o foco)
  const cmp = cmpHier(), qs = quebrasHierarquia(k, precoHier, cmp.length ? cmp : null);
  atualizarDmHier(tr);
  tr.querySelectorAll('td[data-a]').forEach(c => {
    const qb = qs.find(q => q.alvo === c.dataset.a);
    c.classList.toggle('hier-falta', cmp.length > 0 && precoHier(c.dataset.a, k) == null);
    c.classList.toggle('hier-bad', !!qb); c.title = qb ? textoQuebra(qb) : '';
    c.querySelector('input')?.classList.toggle('on', emRascHier(c.dataset.a, k));
  });
  desenharBarraHier();
}
function teclaHier(ev) {
  if (!['Enter', 'ArrowDown', 'ArrowUp'].includes(ev.key)) return;
  ev.preventDefault();
  const a = ev.target.closest('td').dataset.a, ins = [...document.querySelectorAll('#hier-res td[data-a] input')].filter(i => i.closest('td').dataset.a === a);
  ins[ins.indexOf(ev.target) + (ev.key === 'ArrowUp' ? -1 : 1)]?.focus();
}
// Barra do rascunho: revisão e publicação na janela única (rascexames.js), tudo em um lote
function desenharBarraHier() {
  const bar = document.getElementById('hier-bar');
  if (!bar) return;
  const ls = hier.usuario ? examesNoRascunho() : [], n = ls.reduce((s, x) => s + x.itens.length, 0);
  bar.style.display = n ? 'flex' : 'none';
  if (!n) { bar.innerHTML = ''; return; }
  const alvos = [...new Set(ls.flatMap(x => x.itens.map(i => i.alvo)))];
  const ainda = ls.filter(x => quebrasHierarquia(x.k, precoHier).length).length;
  bar.innerHTML = `<i class="fa-solid fa-pen-to-square"></i><div style="flex:1"><b>${n} valor(es) no seu rascunho</b> em ${alvos.map(a => esc(nomeAlvoHier(a))).join(', ')}
      <div class="s">${ainda ? `<a href="#" style="color:var(--red)" title="Mostrar só esses exames" onclick="verQuebrasHier();return false">${ainda} exame(s) do rascunho ainda quebram a hierarquia</a>` : 'exames do rascunho respeitam a hierarquia'}</div></div>
    <button class="btn sm pri" onclick="abrirRascunhoHier()"><i class="fa-solid fa-layer-group"></i>${pode('tabelas', 'aprovar') ? 'Ver rascunho e publicar' : 'Ver rascunho e enviar'}</button>`;
}
async function abrirRascunhoHier() {
  _rxVolta = null;
  await abrirRascunhoExames(null, 'Correção de hierarquia');
}
// Redesenha a lista se a aba estiver à vista (ex.: depois de mexer no rascunho pela janela)
function redesenharHier() {
  if (telaAtual === 'tabelas' && tabAba === 'hierarquia') desenharQuebras();
}

// Abre a grade da tabela já filtrada nas quebras e buscando o exame
function corrigirQuebra(alvo, mn) {
  tabAba = 'tabelas'; tabSel = alvo;
  grade.alvo = null; grade.proxFiltro = 'hier'; grade.proxQ = mn;
  renderTabelas();
}

async function gravarOrdemHierarquia(ids) {
  ESTADO.hierarquia = { definida: true, ordem: ids };
  await DB.gravar(CAMINHOS.hierarquia, { definida: true, ordem: ids.length ? ids : null });
  registrar('tabelas', `Hierarquia de valor: Particular ≥ ${ids.map(nomeAlvoHier).join(' ≥ ') || '(nenhuma)'}`);
  desenharPaneHierarquia();
}
function moverHierarquia(id, d) {
  const o = ordemHierarquia(false), i = o.indexOf(id), j = i + d;
  if (i < 0 || j < 0 || j >= o.length) return;
  [o[i], o[j]] = [o[j], o[i]];
  gravarOrdemHierarquia(o);
}
function tirarHierarquia(id) { gravarOrdemHierarquia(ordemHierarquia(false).filter(x => x !== id)); }
function incluirHierarquia(id) { gravarOrdemHierarquia([...ordemHierarquia(false), id]); }

function exportarQuebras() {
  const cmp = cmpHier(), ls = baseHier().sort((a, b) => a.e.mn.localeCompare(b.e.mn, 'pt-BR', { sensitivity: 'base' }));
  const dec = v => v == null ? '' : String(Math.round(v * 100) / 100).replace('.', ',');
  const alvos = cmp.length ? cmp : alvosHier();
  const csv = [['Mnemônico', 'Exame', ...alvos.map(nomeAlvoHier), 'Quebras'].join(';'),
    ...ls.map(x => [x.e.mn, `"${String(x.e.descricao || '').replace(/"/g, '""')}"`, ...alvos.map(a => dec(precoSalvoHier(a, x.k))), `"${x.q.map(textoQuebra).join(' | ')}"`].join(';'))].join('\r\n') + '\r\n';
  baixarArquivo(cmp.length ? 'Comparação de tabelas.csv' : 'Quebras de hierarquia.csv', new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
}
