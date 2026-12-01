// ═══════════════════════════════════════════════════════════════
// hiercomp.js — Aba Hierarquia: comparação entre tabelas escolhidas,
// inversão de valores e preenchimento pelo desconto recomendado
// ═══════════════════════════════════════════════════════════════
//
// Inverter (duas tabelas comparadas) e preencher (comparadas ou todas) mudam os valores na
// própria lista, no rascunho do usuário; a revisão e a publicação são em rascexames.js.

const MODOS_CMP_HIER = {
  ambos: { rotulo: 'Quebras e faltantes', icone: 'fa-layer-group', cor: 'var(--cyan)', desc: 'quebras e exames que faltam em alguma tabela' },
  quebra: { rotulo: 'Quebras', icone: 'fa-stairs', cor: 'var(--red)', desc: 'preço acima de tabela que deveria ser maior' },
  dif: { rotulo: 'Valores diferentes', icone: 'fa-not-equal', cor: 'var(--amber)', desc: 'preços não coincidem entre as tabelas' },
  falta: { rotulo: 'Faltam em alguma', icone: 'fa-circle-minus', cor: 'var(--gray)', desc: 'há preço numa tabela e falta em outra' },
  todos: { rotulo: 'Todos', icone: 'fa-list', cor: 'var(--cyan)', desc: 'todo exame com preço em alguma delas' }
};
const opcAlvoHier = a => { const x = alvoInfo(a); return { valor: a, rotulo: nomeAlvoHier(a), icone: x.icone, cor: x.cor }; };
const alvosHier = () => ['particular', ...ordemHierarquia(), ...foraHierarquia()];
// Tabelas comparadas, na ordem da hierarquia (menos de 2 = visão geral)
const cmpHier = () => { const c = alvosHier().filter(a => hier.cmp.includes(a)); return c.length > 1 ? c : []; };
const corAlvoHier = a => a === 'particular' ? '#00a8cc' : ESTADO.tabelas[a]?.cor || '#888';

function definirCmpHier(v) {
  hier.cmp = [...v];
  if (hier.modo.startsWith('sem:')) hier.modo = 'ambos';
  hier.tab = ''; hier.pag = 1; hier.sel.clear();
  desenharQuebras();
}
function modoCmpHier(m) { hier.modo = m; hier.tab = ''; hier.pag = 1; hier.sel.clear(); desenharQuebras(); }

// Quebras publicadas (q, somadas às criadas pelo rascunho) e as que restam com o rascunho (qe)
function quebrasDuplas(k, so = null) {
  const q = quebrasHierarquia(k, precoSalvoHier, so), qe = quebrasHierarquia(k, precoHier, so);
  return { q: [...q, ...qe.filter(x => !q.some(y => y.alvo === x.alvo))], qe };
}
// Exames com preço em ao menos uma das comparadas: preços, quebras entre elas e tabelas em que faltam
function exComparadosHier(c) {
  return examesVisiveis().filter(e => e.ativo !== false).map(e => {
    const ps = c.map(a => precoSalvoHier(a, e.id) ?? null), tem = ps.filter(p => p != null);
    return { e, k: e.id, ...quebrasDuplas(e.id, c), falta: c.filter((a, i) => ps[i] == null),
      n: tem.length, dif: tem.length > 1 && Math.max(...tem) - Math.min(...tem) > TOL_HIER };
  }).filter(x => x.n);
}
// modo 'sem:{alvo}': faltam naquela tabela
const passaModoHier = (x, m) => m.startsWith('sem:') ? x.falta.includes(m.slice(4))
  : m === 'quebra' ? x.q.length > 0 : m === 'dif' ? x.dif : m === 'falta' ? x.falta.length > 0
  : m === 'ambos' ? x.q.length > 0 || x.falta.length > 0 : true;
// Exames da visão atual: quebras gerais ou comparação entre as tabelas escolhidas
function baseHier() {
  const c = cmpHier();
  return c.length ? exComparadosHier(c).filter(x => passaModoHier(x, hier.modo)) : examesVisiveis().filter(e => e.ativo !== false).map(e => ({ e, k: e.id, ...quebrasDuplas(e.id) })).filter(x => x.q.length);
}
function opcoesModoHier() {
  const c = cmpHier(), ls = exComparadosHier(c), qtd = m => ls.filter(x => passaModoHier(x, m)).length;
  return [...Object.entries(MODOS_CMP_HIER).map(([valor, m]) => ({ valor, ...m, qtd: qtd(valor) })),
    ...c.map(a => ({ ...opcAlvoHier(a), valor: `sem:${a}`, rotulo: `Faltam em ${nomeAlvoHier(a)}`, desc: `têm preço em ${c.filter(b => b !== a).map(nomeAlvoHier).join(' ou ')}`, qtd: qtd(`sem:${a}`), grupo: 'Por tabela' }))];
}
// sit: 'ainda' = quebra com os valores do rascunho · 'rasc' = idem, só exames do rascunho · 'ok' = quebra resolvida pelo rascunho
const exEmRascHier = k => alvosHier().some(a => emRascHier(a, k));
const passaSitHier = (x, s) => !s || (s === 'rasc' ? x.qe.length > 0 && exEmRascHier(x.k) : s === 'ainda' ? x.qe.length > 0 : x.q.length > 0 && !x.qe.length);
const filtrarHier = ls => ls.filter(x => passaSitHier(x, hier.sit) && (!hier.tab || (['ainda', 'rasc'].includes(hier.sit) ? x.qe : x.q).some(q => q.alvo === hier.tab)) && contem(x.e.mn + ' ' + x.e.descricao, hier.q))
  .sort((a, b) => a.e.mn.localeCompare(b.e.mn, 'pt-BR', { sensitivity: 'base' }));

// Busca e filtros: montados uma vez (redesenhar a lista não fecha o popover nem tira o foco da busca)
const _fHier = { total: 0, porTab: {} };
function montarFiltrosHier(el) {
  if (document.getElementById('hier-corpo')) return;
  el.innerHTML = `<div class="card-h" id="hier-cab"></div>
    <div class="toolbar hier-filtros"><div id="pop-hier-cmp"></div><div id="pop-hier-modo"></div><div id="pop-hier-tab"></div><div id="pop-hier-sit"></div>
      <div class="search"><i class="fa-solid fa-magnifying-glass"></i><input value="${esc(hier.q)}" placeholder="Buscar exame…" oninput="hier.q=this.value;hier.pag=1;desenharQuebras()"></div>
      <button type="button" class="btn sm hier-brasc" id="hier-brasc" onclick="definirSitHier(hier.sit==='rasc'?'':'rasc')"></button><div id="hier-acoes"></div></div>
    <div id="hier-corpo"></div>`;
  criarPop('pop-hier-cmp', { rotulo: 'Comparar', titulo: 'Comparar só estas tabelas', icone: 'fa-code-compare', multi: true, semInverter: true, limpavel: true, busca: 'Buscar tabela',
    opcoes: () => [{ valor: '', rotulo: 'Todas as tabelas', icone: 'fa-table-cells', desc: 'sem comparação: visão geral das quebras' },
      ...alvosHier().map(a => ({ ...opcAlvoHier(a), desc: hier.cmp.length === 1 && !hier.cmp.includes(a) ? 'escolha ao menos mais uma' : '' }))],
    aoMudar: definirCmpHier });
  criarPop('pop-hier-modo', { rotulo: 'Mostrar', icone: 'fa-filter', padrao: 'ambos', limpavel: true,
    opcoes: opcoesModoHier, aoMudar: modoCmpHier });
  criarPop('pop-hier-sit', { rotulo: 'Situação', icone: 'fa-stairs', padrao: '', limpavel: true,
    opcoes: () => { const ls = baseHier(), n = s => ls.filter(x => passaSitHier(x, s)).length; return [
      { valor: '', rotulo: 'Todas', icone: 'fa-list', desc: 'com e sem correção no rascunho', qtd: ls.length },
      { valor: 'ainda', rotulo: 'Só quebras', icone: 'fa-triangle-exclamation', cor: 'var(--red)', desc: 'ainda quebram, contando o rascunho', qtd: n('ainda') },
      { valor: 'rasc', rotulo: 'Rascunho com quebra', icone: 'fa-pen-to-square', cor: 'var(--amber)', desc: 'exames do rascunho que ainda quebram', qtd: n('rasc') },
      { valor: 'ok', rotulo: 'Resolvidas', icone: 'fa-circle-check', cor: 'var(--green)', desc: 'corrigidas no rascunho, falta publicar', qtd: n('ok') }]; },
    aoMudar: definirSitHier });
  criarPop('pop-hier-tab', { rotulo: 'Quebras em', icone: 'fa-triangle-exclamation', padrao: '', limpavel: true, busca: 'Buscar tabela',
    opcoes: () => [{ valor: '', rotulo: 'Todas', icone: 'fa-list', qtd: _fHier.total },
      ...alvosHier().filter(a => _fHier.porTab[a] || hier.tab === a).map(a => ({ ...opcAlvoHier(a), qtd: _fHier.porTab[a] || 0 }))],
    aoMudar: v => { hier.tab = v; hier.pag = 1; hier.sel.clear(); desenharQuebras(); } });
}
function definirSitHier(v) { hier.sit = v; hier.pag = 1; hier.sel.clear(); desenharQuebras(); }
// Atalho da barra do rascunho: exames do rascunho que ainda quebram, sem outros filtros
function verQuebrasHier() { hier.cmp = []; hier.tab = ''; hier.q = ''; const b = document.querySelector('.hier-filtros .search input'); if (b) b.value = ''; definirSitHier('rasc'); }
function atualizarFiltrosHier(total, porTab, nRasc) {
  const b = document.getElementById('hier-brasc'), on = hier.sit === 'rasc';
  b.hidden = !nRasc && !on;
  b.classList.toggle('on', on);
  b.title = on ? 'Mostrar todos de novo' : 'Mostrar só os exames do rascunho que quebram a hierarquia';
  b.innerHTML = `<i class="fa-solid fa-filter"></i>Rascunho com quebra <b>${nRasc}</b>`;
  Object.assign(_fHier, { total, porTab });
  const val = { 'pop-hier-cmp': [...hier.cmp], 'pop-hier-modo': hier.modo, 'pop-hier-tab': hier.tab, 'pop-hier-sit': hier.sit };
  Object.entries(val).forEach(([id, v]) => { if (POPS[id]) { POPS[id].valor = v; desenharBotaoPop(id); } });
  const cmp = cmpHier().length > 0;
  document.getElementById('pop-hier-modo').hidden = !cmp;
  document.getElementById('pop-hier-tab').hidden = cmp && !['quebra', 'ambos'].includes(hier.modo);
}

function htmlAcoesHier(ls) {
  if (!ls.length && !_desfHier.length || !hier.usuario || !pode('tabelas', 'editar')) return '';
  _desfHier = _desfHier.filter(x => emRascHier(x.a, x.k) && !precoDifere(rasc(x.a)[x.k], x.v));      // já descartado ou publicado: nada a desfazer
  const n = ls.filter(x => hier.sel.has(x.k)).length, s = n ? ` (${n})` : '';
  return `${cmpHier().length === 2 ? `<button class="btn sm" title="Troca os valores entre as duas tabelas na lista (${n ? 'exames marcados' : 'todos do filtro'}); clique de novo para desfazer" onclick="inverterHier()"><i class="fa-solid fa-right-left"></i>Inverter valores${s}</button>` : ''}
    ${`<button class="btn sm" title="Preenche só os campos vazios ${cmpHier().length ? 'das tabelas comparadas' : 'de todas as tabelas da hierarquia'} (${n ? 'exames marcados' : 'todos do filtro'}) pelo desconto recomendado, respeitando a hierarquia" onclick="preencherHier()"><i class="fa-solid fa-wand-magic-sparkles"></i>Preencher${s}</button>`}
    ${_desfHier.length ? '<button class="btn sm" title="Volta os valores de antes do último preenchimento" onclick="desfazerPreencherHier()"><i class="fa-solid fa-rotate-left"></i>Desfazer</button>' : ''}`;
}
function marcarHier(inp) {
  const k = inp.closest('tr').dataset.k;
  if (inp.checked) hier.sel.add(k); else hier.sel.delete(k);
  desenharQuebras();
}
function marcarTodosHier(on) {
  filtrarHier(baseHier()).forEach(x => on ? hier.sel.add(x.k) : hier.sel.delete(x.k));
  desenharQuebras();
}
// Exames marcados; sem marcação, todos os do filtro
function escopoHier() {
  const ls = filtrarHier(baseHier()), m = ls.filter(x => hier.sel.has(x.k));
  return m.length ? m : ls;
}

// Alvo que pode receber valor agora: com permissão e sem proposta pendente para o exame
const livreHier = (a, k) => editaHier(a) && !propPendente(a, k);

// Troca os valores das duas tabelas comparadas na própria lista (rascunho); repetir desfaz
function inverterHier(k = null) {
  const c = cmpHier();
  if (c.length !== 2) return;
  const [a, b] = c;
  if (!editaHier(a) || !editaHier(b)) return toast('Seu grupo não pode alterar uma das tabelas', 'erro');
  const ks = k ? [k] : escopoHier().map(x => x.k);
  let n = 0;
  ks.forEach(x => {
    const pa = precoHier(a, x), pb = precoHier(b, x);
    if (!livreHier(a, x) || !livreHier(b, x) || pa == null || pb == null || !precoDifere(pa, pb)) return;
    definirRasc(ctxAlvo(a), x, pb);
    definirRasc(ctxAlvo(b), x, pa);
    n++;
  });
  desenharQuebras();
  const fora = ks.length - n;
  toast(n ? `${num(n, 0)} exame(s) invertidos no rascunho${fora ? ` · ${num(fora, 0)} sem troca (vazio, igual ou em proposta)` : ''}` : 'Nada a inverter: valor vazio, igual ou em proposta pendente', n ? 'ok' : 'aviso');
}

// Preenche, na própria lista, só os campos vazios das tabelas comparadas (sem comparação, todas da
// hierarquia). Preço existente nunca muda. Regra, por exame:
// 1. Parte do recomendado (Particular − desconto), nunca abaixo do mínimo da tabela.
// 2. Limita pelo preço acima (teto) e pelo abaixo (chão). Se os existentes já quebram a ordem, valem de
//    referência o maior grupo em ordem; no empate, os mais próximos do recomendado.
// 3. Vazios vizinhos que se cruzam dividem a diferença pela média. Arredonda para reais inteiros dentro dos limites.
// A hierarquia vale mais que o piso de margem: o que ficar abaixo dele aparece em vermelho.
let _desfHier = [];      // último preenchimento: [{ a, k, tinha, antes, v }]

// itens, na ordem da hierarquia: [{ a, p: preço | null, fixo, ideal, dist }] → { alvo: valor } só dos vazios · null = sem solução
function ajustarHierarquia(itens) {
  const com = itens.filter(x => x.p != null), livres = com.filter(x => !x.fixo);
  const emOrdem = l => l.every((x, i) => !i || x.p <= l[i - 1].p + TOL_HIER);
  let melhor = null;
  for (let m = 0; m < 1 << livres.length; m++) {
    const sai = new Set(livres.filter((x, i) => m >> i & 1)), dist = [...sai].reduce((s, x) => s + x.dist, 0);
    if (melhor && (sai.size > melhor.sai.size || (sai.size === melhor.sai.size && dist <= melhor.dist))) continue;
    if (emOrdem(com.filter(x => !sai.has(x)))) melhor = { sai, dist };
  }
  if (!melhor) return null;
  itens = itens.filter(x => !melhor.sai.has(x));      // preço fora de ordem não serve de referência
  const muda = {}, move = x => x.p == null;
  for (let i = 0; i < itens.length;) {
    if (!move(itens[i])) { i++; continue; }
    let f = i;
    while (f < itens.length && move(itens[f])) f++;
    // trecho entre dois preços mantidos: média dos que se cruzam
    const teto = i ? itens[i - 1].p : Infinity, chao = f < itens.length ? itens[f].p : 0, blocos = [];
    const lim = v => Math.max(chao, Math.min(teto, v));
    itens.slice(i, f).forEach(x => {
      blocos.push({ s: lim(x.ideal), l: [x] });
      const med = b => b.s / b.l.length;
      while (blocos.length > 1 && med(blocos[blocos.length - 1]) > med(blocos[blocos.length - 2])) { const b = blocos.pop(), c = blocos[blocos.length - 1]; c.s += b.s; c.l.push(...b.l); }
    });
    blocos.forEach(b => { const v = lim(Math.max(1, Math.round(b.s / b.l.length))); b.l.forEach(x => { muda[x.a] = v; }); });
    i = f;
  }
  return muda;
}

function preencherHier() {
  const cadeia = ['particular', ...ordemHierarquia()], cmp = cmpHier(), c = cmp.length ? cmp : cadeia;      // sem comparação: todas as da hierarquia
  const feitos = [];
  let baixo = 0, semDesc = 0;
  escopoHier().forEach(({ k }) => {
    const e = { ...ESTADO.exames[k], id: k }, part = precoHier('particular', k);
    if (part == null || precoSimbolico(part)) return;
    // retirada proposta no rascunho é respeitada
    const montar = a => {
      const p = precoHier(a, k);
      if (a === 'particular') return { a, p, fixo: true };
      if (p == null && (!c.includes(a) || !livreHier(a, k) || emRascHier(a, k))) return null;
      const r = calcular(e, part, ESTADO.tabelas[a]), desc = r.descRef > 0;
      if (p == null && !desc) { semDesc++; return null; }      // sem desconto recomendado não há valor para o vazio
      const ideal = desc ? Math.max(Math.round(part * (1 - r.descRef)), r.minimo || 0) : p;
      return { a, p, fixo: false, ideal, dist: p == null ? 0 : Math.abs(p - ideal) / Math.max(1, ideal) };
    };
    const muda = ajustarHierarquia(cadeia.map(montar).filter(Boolean)) || {};
    // fora da hierarquia: só não pode passar da Particular
    c.filter(a => !cadeia.includes(a)).forEach(a => { const x = montar(a); if (x) Object.assign(muda, ajustarHierarquia([{ a: 'particular', p: part, fixo: true }, x])); });
    Object.entries(muda).forEach(([a, v]) => {
      if (!precoDifere(v, precoHier(a, k))) return;
      if (calcular(e, v, ESTADO.tabelas[a]).status === 'r') baixo++;
      const tinha = k in rasc(a), antes = rasc(a)[k];
      definirRasc(ctxAlvo(a), k, v);
      feitos.push({ a, k, tinha, antes, v });
    });
  });
  if (feitos.length) _desfHier = feitos;
  desenharQuebras();
  const obs = [baixo ? `${num(baixo, 0)} abaixo do piso` : '', semDesc ? `${num(semDesc, 0)} vazio(s) sem desconto configurado` : ''].filter(Boolean).join(' · ');
  toast(`${feitos.length ? `${num(feitos.length, 0)} vazio(s) preenchidos no rascunho` : 'Nenhum vazio a preencher'}${obs ? ` · ${obs}` : ''}`, feitos.length ? 'ok' : 'aviso');
}
// Só volta o que ainda está com o valor preenchido (não desfaz edição posterior)
function desfazerPreencherHier() {
  let n = 0;
  _desfHier.forEach(({ a, k, tinha, antes, v }) => {
    const cx = ctxAlvo(a);
    if (!cx || !emRascHier(a, k) || precoDifere(rasc(a)[k], v)) return;
    definirRasc(cx, k, tinha ? antes : undefined);
    n++;
  });
  _desfHier = [];
  desenharQuebras();
  toast(`${num(n, 0)} valor(es) de volta ao que eram`);
}

// ── Colunas de desconto e margem (comparação) ─────────────────
// Calculadas com o valor em edição; desconto sobre a Particular
function dmHier(a, k) {
  const p = precoHier(a, k), vz = { t: '—', c: 'muted', d: '' };
  if (p == null) return { desc: vz, marg: vz };
  const tab = a === 'particular' ? null : ESTADO.tabelas[a], c = calcular({ ...ESTADO.exames[k], id: k }, p, tab);
  const part = precoHier('particular', k), d = tab && part && !precoSimbolico(part) && !precoSimbolico(p) ? 1 - p / part : null;
  return {
    desc: d == null ? vz : { t: pct(d), c: d < -0.0005 || acimaDescMax(d, c.descMax, c.descTol) ? 'r' : acimaDescRef(d, c.descRef, c.descTol) ? 'a' : '',
      d: `Desconto sobre a Particular (${fmt(part)}) · recomendado ${pct(c.descRef, 0)}${c.descMax != null ? ` · máximo ${pct(c.descMax, 0)}` : ''}` },
    marg: c.margem == null ? { ...vz, d: c.semCusto ? 'Exame sem custo' : '' } : { t: pct(c.margem), c: c.status === 'r' ? 'r' : c.status === 'a' ? 'a' : 'g', d: `Margem · custo ${fmt(c.custo)} · mínima ${pct(c.min, 0)}` }
  };
}
function htmlDmHier(a, k) {
  const x = dmHier(a, k), td = (m, o) => `<td class="num hier-dm ${o.c}" data-dm="${a}|${m}" title="${esc(o.d)}"><span>${o.t}</span></td>`;
  return (a === 'particular' ? '' : td('desc', x.desc)) + td('marg', x.marg);
}
// Recalcula as células da linha enquanto o valor é digitado
function atualizarDmHier(tr) {
  const por = {};
  tr.querySelectorAll('td[data-dm]').forEach(td => {
    const [a, m] = td.dataset.dm.split('|'), o = (por[a] ??= dmHier(a, tr.dataset.k))[m];
    td.className = `num hier-dm ${o.c}`; td.title = o.d; td.firstElementChild.textContent = o.t;
  });
}
