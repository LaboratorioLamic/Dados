// ═══════════════════════════════════════════════════════════════
// tabconfig.js — Cadastro de tabelas de preço (perfil de custo, piso),
// importação da planilha / Unilab e exportação no formato do Unilab
// ═══════════════════════════════════════════════════════════════

// ── Cadastro / configuração ───────────────────────────────────
let _tbEd = null;

function abrirConfigTabela(id) {
  const t = id ? ESTADO.tabelas[id] : null;
  _tbEd = {
    id: id || null, nome: t?.nome || '', tipo: t?.tipo || 'convenio', cor: t?.cor || PALETA[4], icone: t?.icone || 'fa-id-card',
    descontoRef: t?.descontoRef ?? 0.2, piso: t?.piso ?? parametro('margemMinima'), margemSug: t?.margemSugerida ?? null, tolDesc: t?.toleranciaDesc != null ? +(t.toleranciaDesc * 100).toFixed(2) : null, tolMarg: t?.toleranciaMargem != null ? +(t.toleranciaMargem * 100).toFixed(2) : null, ativa: t ? t.ativa !== false : true,
    perfil: { ...(t?.perfil || {}) }, inicial: 'vazia', copiar: ''
  };
  iniciarRegras(t, { piso: parametro('margemMinima'), descontoRef: 0.2, descontoMax: null, margemSugerida: null });
  _rgRedesenhar = desenharConfigTabela;
  const editar = id ? pode('tabelas', 'editar') : pode('tabelas', 'criar');
  abrirGaveta({
    sobre: id ? 'Configurar tabela' : 'Nova tabela', titulo: t ? t.nome : 'Cadastrar tabela de preço',
    corpo: '<div id="tb-ed"></div>',
    rodape: `${id && pode('tabelas', 'excluir') ? `<button class="btn perigo-txt" onclick="excluirTabela('${id}')" title="Excluir tabela"><i class="fa-solid fa-trash"></i></button>` : ''}
      <span style="margin-right:auto"></span><button class="btn" onclick="fecharGaveta()">Cancelar</button>
      ${editar ? `<button class="btn pri" onclick="gravarConfigTabela()"><i class="fa-solid fa-floppy-disk"></i>Salvar</button>` : ''}`
  });
  desenharConfigTabela();
}

function desenharConfigTabela() {
  const e = _tbEd, fixos = lista(ESTADO.custosFixos, (a, b) => (a.ordem ?? 99) - (b.ordem ?? 99));
  const oc = (grupo, v, t, d, ic, on) => `<button type="button" class="oc ${on ? 'on' : ''}" onclick="${grupo}='${v}';desenharConfigTabela()"><span class="po-ic"><i class="fa-solid ${ic}"></i></span><span><b>${t}</b><small>${d}</small></span><i class="fa-solid fa-circle-check ck"></i></button>`;
  const modo = f => e.perfil[f.id] === false ? 'nao' : typeof e.perfil[f.id] === 'number' ? 'valor' : 'padrao';
  document.getElementById('tb-ed').innerHTML = `<div class="form-col">
    <div class="set-prev"><span class="tc-ic" style="--c:${e.cor};width:46px;height:46px;font-size:19px"><i class="fa-solid ${e.icone}"></i></span>
      <div><div style="font-weight:600">${e.nome ? esc(e.nome) : '<span class="muted">Nome da tabela</span>'}</div><div class="hint">${TIPOS_TABELA[e.tipo].nome} · piso ${_rg.piso.fx ? 'progressivo' : pct(_rg.piso.v || 0, 1)}</div></div></div>
    ${campo('tb-nome', 'Nome', e.nome, { tipo: 'text', ph: 'Ex.: Cartão Saúde', aoMudar: "_tbEd.nome=this.value;document.querySelector('.set-prev b, .set-prev div div').textContent=this.value" })}
    <div class="field"><label>Tipo</label><div class="opt-cards">${Object.entries(TIPOS_TABELA).map(([k, x]) => oc('_tbEd.tipo', k, x.nome, x.desc, x.icone, e.tipo === k)).join('')}</div></div>
    ${_rg.piso.fx || _rg.descontoRef.fx ? htmlRegra('piso') + htmlRegra('descontoRef') : `<div class="fgrid sem-pad">${htmlRegra('piso')}${htmlRegra('descontoRef')}</div>`}
    ${_rg.descontoMax.fx || _rg.margemSugerida.fx ? htmlRegra('descontoMax') + htmlRegra('margemSugerida') : `<div class="fgrid sem-pad">${htmlRegra('descontoMax')}${htmlRegra('margemSugerida')}</div>`}
    <div class="fgrid sem-pad">
    ${campo('tb-toldesc', 'Tolerância de desconto', e.tolDesc ?? '', { icone: 'fa-sliders', suf: 'p.p.', passo: '0.1', ph: 'Sem tolerância',
      dica: 'pontos acima do desconto de referência e do máximo que ainda não geram alerta (ex.: preço arredondado) · vazio = alerta a partir de qualquer excesso',
      aoMudar: "_tbEd.tolDesc=this.value.trim()===''?null:parseFloat(this.value.replace(',','.'))" })}
    ${campo('tb-tolmarg', 'Tolerância de margem', e.tolMarg ?? '', { icone: 'fa-sliders', suf: 'p.p.', passo: '0.1', ph: 'Sem tolerância',
      dica: 'pontos abaixo da sugestão de margem ainda aceitos: o preço sugerido arredonda para baixo quando a margem fica dentro · vazio = sempre para cima',
      aoMudar: "_tbEd.tolMarg=this.value.trim()===''?null:parseFloat(this.value.replace(',','.'))" })}
    </div>
    <div class="field"><label><i class="fa-solid fa-calculator"></i>Perfil de custo</label>
      <div class="casc">${fixos.map(f => `<div class="casc-r"><div class="lft"><i class="fa-solid ${f.icone || 'fa-coins'}"></i><div>${esc(f.nome)}<div class="s">padrão ${fmt(f.valor)}${f.etapa ? ` · só com ${f.etapa}` : ''}</div></div></div>
        <div style="display:flex;gap:6px;align-items:center">
          <div class="seg">${[['padrao', 'Padrão'], ['nao', 'Não cobra'], ['valor', 'Valor']].map(([m, r]) => `<button class="${modo(f) === m ? 'on' : ''}" onclick="perfilTabela('${f.id}','${m}')">${r}</button>`).join('')}</div>
          ${modo(f) === 'valor' ? `<div class="price-in"><span>R$</span><input type="number" step="0.01" min="0" value="${e.perfil[f.id].toFixed(2)}" oninput="_tbEd.perfil['${f.id}']=Math.max(0,parseFloat(this.value)||0)"></div>` : ''}</div></div>`).join('')}</div>
      <span class="hint">Ex.: laboratórios apoiados não pagam atendimento nem coleta (amostra chega coletada).</span></div>
    <div class="field"><label><i class="fa-solid fa-palette"></i>Cor</label><div class="swatches">${PALETA.map(c => `<button type="button" class="sw ${e.cor === c ? 'on' : ''}" style="--c:${c}" onclick="_tbEd.cor='${c}';desenharConfigTabela()"></button>`).join('')}</div></div>
    <div class="field"><label><i class="fa-solid fa-icons"></i>Ícone</label><div class="icon-grid pequeno">${ICONES_TABELA.map(ic => `<button type="button" class="ig ${e.icone === ic ? 'on' : ''}" style="--c:${e.cor}" onclick="_tbEd.icone='${ic}';desenharConfigTabela()"><i class="fa-solid ${ic}"></i></button>`).join('')}</div></div>
    ${!e.id ? `<div class="field"><label><i class="fa-solid fa-table-list"></i>Preços iniciais</label><div class="opt-cards">
        ${oc('_tbEd.inicial', 'vazia', 'Tabela vazia', 'Inclua os exames depois, na edição ou importando', 'fa-file', e.inicial === 'vazia')}
        ${oc('_tbEd.inicial', 'desconto', 'Particular com desconto', 'Todos os exames com preço: Particular − desconto de referência, arredondado', 'fa-percent', e.inicial === 'desconto')}
        ${tabelasLista().length ? oc('_tbEd.inicial', 'copiar', 'Copiar de outra tabela', 'Mesmos exames e preços', 'fa-copy', e.inicial === 'copiar') : ''}</div>
        ${e.inicial === 'copiar' ? '<div id="pop-tbcopia" class="block" style="margin-top:8px"></div>' : ''}</div>` : ''}
    <div class="casc"><div class="casc-r"><div class="lft"><i class="fa-solid fa-eye"></i><div>Tabela ativa<div class="s">inativa fica esmaecida e fora dos laboratórios</div></div></div>${chave(e.ativa, '_tbEd.ativa=!_tbEd.ativa;this.classList.toggle(\'on\')')}</div></div>
  </div>`;
  if (!e.id && e.inicial === 'copiar') {
    criarPop('pop-tbcopia', {
      rotulo: 'Copiar de', titulo: 'Tabela de origem', icone: 'fa-copy', padrao: e.copiar || tabelasLista()[0]?.id,
      opcoes: () => tabelasLista().map(t => ({ valor: t.id, rotulo: t.nome, icone: t.icone, cor: t.cor, qtd: Object.keys(t.precos || {}).length })),
      aoMudar: v => { _tbEd.copiar = v; }
    });
    _tbEd.copiar = valorPop('pop-tbcopia');
  }
}

function perfilTabela(id, m) {
  if (m === 'padrao') delete _tbEd.perfil[id];
  else if (m === 'nao') _tbEd.perfil[id] = false;
  else _tbEd.perfil[id] = ESTADO.custosFixos[id]?.valor ?? 0;
  desenharConfigTabela();
}

async function gravarConfigTabela() {
  const e = _tbEd;
  e.nome = valorCampo('tb-nome').trim().toLocaleUpperCase('pt-BR');   // títulos sempre em maiúsculas
  if (!e.nome) return toast('Informe o nome', 'erro');
  if (lista(ESTADO.tabelas).some(t => t.id !== e.id && normalizar(t.nome) === normalizar(e.nome)) || normalizar(e.nome) === 'particular') return toast('Já existe uma tabela com esse nome', 'erro');
  const erro = validarRegras();
  if (erro) return toast(erro, 'erro');
  if (e.tolDesc != null && (isNaN(e.tolDesc) || e.tolDesc < 0 || e.tolDesc >= 100)) return toast('Tolerância de desconto inválida', 'erro');
  if (e.tolMarg != null && (isNaN(e.tolMarg) || e.tolMarg < 0 || e.tolMarg >= 100)) return toast('Tolerância de margem inválida', 'erro');
  const dados = { nome: e.nome, tipo: e.tipo, cor: e.cor, icone: e.icone, ...dadosRegras(), toleranciaDesc: e.tolDesc ? Math.round(e.tolDesc * 100) / 10000 : null, toleranciaMargem: e.tolMarg ? Math.round(e.tolMarg * 100) / 10000 : null,
    ativa: e.ativa, perfil: Object.keys(e.perfil).length ? e.perfil : null, atualizadoEm: DB.agora() };
  let id = e.id;
  if (id) {
    await DB.mesclar(`${CAMINHOS.tabelas}/${id}`, dados);
    registrar('tabelas', `Tabela ${e.nome} configurada`, { depois: dados });
  } else {
    id = DB.novaChave(CAMINHOS.tabelas);
    let precos = null;
    if (e.inicial === 'desconto') {
      precos = {};
      examesVisiveis().filter(x => x.ativo !== false && x.precoPraticado > 0).forEach(x => { precos[x.id] = Math.round(x.precoPraticado * (1 - calcular(x, null, dados).descRef)); });
    }
    if (e.inicial === 'copiar' && e.copiar) precos = { ...(ESTADO.tabelas[e.copiar]?.precos || {}) };
    dados.ordem = Math.max(0, ...lista(ESTADO.tabelas).map(t => t.ordem || 0)) + 1;
    await DB.gravar(`${CAMINHOS.tabelas}/${id}`, { ...dados, precos, criadoEm: DB.agora() });
    ESTADO.tabelas[id] = ESTADO.tabelas[id] || { ...dados, precos };
    registrar('tabelas', `Tabela ${e.nome} criada${precos ? ` com ${Object.keys(precos).length} preços` : ''}`, { depois: dados });
  }
  fecharGaveta();
  tabAba = 'tabelas'; tabSel = id; grade.alvo = null;
  renderTabelas();
  toast(`Tabela ${e.nome} salva`);
}

async function excluirTabela(id) {
  const t = ESTADO.tabelas[id], n = Object.keys(t.precos || {}).length;
  const labs = lista(ESTADO.laboratorios).filter(l => l.tabelaId === id);
  if (labs.length) return toast(`Tabela usada por ${labs.length} laboratório(s): troque a referência antes`, 'erro');
  const convs = lista(ESTADO.conveniados).filter(c => c.tabelaId === id);
  if (convs.length) return toast(`Tabela base de ${convs.length} conveniado(s): troque a tabela base antes`, 'erro');
  const ok = await confirmar({ titulo: `Excluir ${t.nome}?`, texto: `${n} preço(s) serão apagados. Propostas pendentes desta tabela ficam sem efeito.`, botao: 'Excluir', perigo: true });
  if (!ok) return;
  await DB.remover(`${CAMINHOS.tabelas}/${id}`);
  await DB.remover(`rascunhos/${id}`);
  registrar('tabelas', `Tabela ${t.nome} excluída (${n} preços)`, { antes: { ...t, precos: null, sistema: null } });
  fecharGaveta();
  tabSel = 'particular';
  renderTabelas();
  toast(`${t.nome} excluída`);
}

// ── Importação ────────────────────────────────────────────────
// Aceita: aba da planilha (cartões/convênios: 📑MN + 💲 FINAL; Lamic-to-Lab: 📑MN,
// 💲 Cheia, 💲 L2L = preço no Unilab, 💲 Proposta = rascunho) ou o CSV do Unilab.
const tbi = { id: null, texto: null, nome: '', analise: null, erro: '', modo: 'substituir', usarSistema: '' }; // usarSistema: '' (só referência) | 'novos' | 'todos'

function abrirImportTabela(id) {
  Object.assign(tbi, { id, texto: null, nome: '', analise: null, erro: '', modo: Object.keys(ESTADO.tabelas[id]?.precos || {}).length ? 'mesclar' : 'substituir', usarSistema: '' });
  abrirGaveta({ sobre: 'Importar preços', titulo: ESTADO.tabelas[id].nome, corpo: '<div id="tbi-corpo"></div>', rodape: '<div id="tbi-rodape" style="display:contents"></div>' });
  desenharImportTabela();
}

function lerArquivoTabela(input) {
  const f = input.files[0];
  if (!f) return;
  const rd = new FileReader();
  // CSV do Unilab vem em ISO-8859-1; do Google Planilhas, UTF-8
  rd.onload = () => {
    const bytes = new Uint8Array(rd.result);
    let txt = new TextDecoder('utf-8').decode(bytes);
    if (txt.includes('�')) txt = new TextDecoder('iso-8859-1').decode(bytes);
    tbi.texto = txt; tbi.nome = f.name;
    analisarImportTabela();
  };
  rd.readAsArrayBuffer(f);
}

function analisarImportTabela() {
  tbi.erro = ''; tbi.analise = null;
  try {
    const L = lerCSV(tbi.texto), t = ESTADO.tabelas[tbi.id];
    const porMn = {};
    Object.entries(ESTADO.exames).forEach(([k, e]) => { porMn[String(e.mn).trim().toUpperCase()] = k; });
    const a = { precos: {}, sistema: {}, proposta: {}, semExame: new Set(), inativos: 0, tipo: '' };
    const cab0 = (L[0] || []).map(normalizar);
    const iH = L.slice(0, 8).findIndex(l => l.some(c => c.trim() === '📑MN'));
    if (iH >= 0) {
      // Aba da planilha
      const H = L[iH].map(c => c.trim()), iMn = H.indexOf('📑MN');
      const iPreco = H.findIndex(c => /FINAL/i.test(c)) >= 0 ? H.findIndex(c => /FINAL/i.test(c)) : H.findIndex(c => /Cheia/i.test(c));
      const iSist = H.findIndex(c => /L2L/i.test(c)), iProp = H.findIndex(c => /Proposta/i.test(c)), iOff = H.indexOf('Off');
      if (iPreco < 0) throw new Error('Coluna de preço não encontrada (esperado "💲 FINAL" ou "💲 Cheia").');
      a.tipo = iProp >= 0 ? 'Aba Lamic-to-Lab' : 'Aba da planilha';
      L.slice(iH + 1).forEach(l => {
        const mn = (l[iMn] || '').trim();
        if (!mn) return;
        const k = porMn[mn.toUpperCase()], p = numeroBR(l[iPreco]), s = iSist >= 0 ? numeroBR(l[iSist]) : null, pr = iProp >= 0 ? numeroBR(l[iProp]) : null;
        if (!(p > 0) && !(s > 0) && !(pr > 0)) return;
        if (!k) { a.semExame.add(mn); return; }
        if (iOff >= 0 && verdadeiro(l[iOff])) a.inativos++;
        if (p > 0) a.precos[k] = Math.round(p * 100) / 100;
        if (s > 0) a.sistema[k] = Math.round(s * 100) / 100;
        if (pr > 0) a.proposta[k] = Math.round(pr * 100) / 100;
      });
      // Abas de cartões/convênios trazem a tabela do Unilab ao lado (código;índice;porte;ch;…)
      const iBloco = cab0.findIndex((c, i) => c === 'mnemonico' && cab0[i - 2] === 'ch');
      if (iSist < 0 && iBloco > 1) {
        L.slice(1).forEach(l => {
          const mn = (l[iBloco] || '').trim(), k = porMn[mn.toUpperCase()];
          if (k && String(l[iBloco + 1]).trim().toUpperCase() === 'S') { const v = numeroBR(l[iBloco - 2]); if (v > 0) a.sistema[k] = v; }
        });
        a.blocoUnilab = true;
      }
    } else if (cab0.includes('mnemonico') && cab0.includes('ch')) {
      // CSV do Unilab: só o preço publicado
      const sis = analisarSistema(tbi.texto);
      a.tipo = 'Tabela do Unilab';
      Object.values(sis).forEach(s => {
        if (!s.efetua || !(s.ch > 0)) return;
        const k = porMn[s.mn.toUpperCase()];
        if (k) a.sistema[k] = s.ch; else a.semExame.add(s.mn);
      });
      a.unilab = true;
    } else throw new Error('Formato não reconhecido: envie a aba da planilha (.csv) ou a tabela do Unilab (código;índice;porte;ch;…).');
    a.semExame = [...a.semExame];
    const atuais = t.precos || {};
    a.nPrecos = Object.keys(a.precos).length; a.nSistema = Object.keys(a.sistema).length; a.nProposta = Object.keys(a.proposta).length;
    a.mudam = Object.entries(a.precos).filter(([k, v]) => atuais[k] != null && Math.abs(atuais[k] - v) > 0.004).length;
    a.iguais = Object.entries(a.precos).filter(([k, v]) => !precoDifere(atuais[k], v)).length;
    const sis0 = t.sistema || {};
    a.sisMudam = [...new Set([...Object.keys(a.sistema), ...Object.keys(sis0)])].filter(k => precoDifere(sis0[k], a.sistema[k])).length;
    a.novos = Object.keys(a.precos).filter(k => atuais[k] == null).length;
    a.saem = Object.keys(atuais).filter(k => a.precos[k] == null).length;
    a.abaixo = Object.entries(a.precos).filter(([k, v]) => calcular(ESTADO.exames[k], v, t).status === 'r').length;
    a.propDif = Object.entries(a.proposta).filter(([k, v]) => Math.abs(v - (a.precos[k] ?? atuais[k] ?? -1)) > 0.004).length;
    // proposta igual ao preço que fica na tabela não vai ao rascunho
    a.proposta = Object.fromEntries(Object.entries(a.proposta).filter(([k, v]) => Math.abs(v - (a.precos[k] ?? atuais[k] ?? -1)) > 0.004));
    if (!a.nPrecos && !a.nSistema && !a.nProposta) throw new Error('Nenhum preço encontrado no arquivo.');
    tbi.analise = a;
  } catch (e) { tbi.erro = e.message; }
  desenharImportTabela();
}

// Unilab × tabela atual: o que muda nos preços e na referência do Unilab
function resumoUnilabTbi(a, t) {
  const atuais = t.precos || {}, s0 = t.sistema || {}, ks = Object.keys(a.sistema);
  return {
    precoMuda: ks.filter(k => atuais[k] != null && precoDifere(atuais[k], a.sistema[k])).length,
    precoEntra: ks.filter(k => atuais[k] == null).length,
    precoIgual: ks.filter(k => atuais[k] != null && !precoDifere(atuais[k], a.sistema[k])).length,
    refNova: ks.filter(k => s0[k] == null).length,
    refNovaComPreco: ks.filter(k => s0[k] == null && atuais[k] != null).length,
    refMuda: ks.filter(k => s0[k] != null && precoDifere(s0[k], a.sistema[k])).length,
    refSai: Object.keys(s0).filter(k => a.sistema[k] == null).length,
    semUnilab: Object.keys(atuais).filter(k => a.sistema[k] == null).length
  };
}

function desenharImportTabela() {
  const c = document.getElementById('tbi-corpo'), r = document.getElementById('tbi-rodape');
  if (!c) return;
  const a = tbi.analise, t = ESTADO.tabelas[tbi.id];
  const kp = (ic, cor, rot, v, s = '') => `<div class="imp"><div class="l"><i class="fa-solid ${ic}" style="color:${cor}"></i>${rot}</div><div class="v">${num(v, 0)}</div>${s ? `<div class="d muted">${s}</div>` : ''}</div>`;
  c.innerHTML = `
    <div class="alert x"><i class="fa-solid fa-circle-info"></i><div>Envie a <b>aba desta tabela</b> da planilha (Arquivo → Fazer download → .csv) ou o <b>CSV do Unilab</b> desta tabela. Nada é gravado antes de confirmar.</div></div>
    <label class="drop ${tbi.nome ? 'ok' : ''}" for="tbi-arq"><input type="file" id="tbi-arq" accept=".csv,text/csv" onchange="lerArquivoTabela(this)">
      <i class="fa-solid ${tbi.nome ? 'fa-circle-check' : 'fa-cloud-arrow-up'}"></i><b>Arquivo .csv</b><div class="drop-s">${tbi.nome ? esc(tbi.nome) : 'Clique para escolher'}</div></label>
    ${tbi.erro ? `<div class="alert r" style="margin-top:12px"><i class="fa-solid fa-circle-xmark"></i><div>${esc(tbi.erro)}</div></div>` : ''}
    ${a ? `<div class="sec-t" style="margin-top:16px"><i class="fa-solid fa-magnifying-glass"></i>${esc(a.tipo)}</div>
      <div class="sumgrid">
        ${a.nPrecos ? kp('fa-tag', 'var(--cyan)', 'Preços', a.nPrecos, `${a.novos} novos · ${a.mudam} mudam · ${a.iguais} iguais`) : ''}
        ${a.nPrecos && a.saem ? kp('fa-circle-minus', 'var(--gray)', 'Saem da tabela', a.saem, 'só no modo substituir') : ''}
        ${a.nSistema ? kp('fa-desktop', 'var(--text-muted)', 'Preço no Unilab', a.nSistema, `${(r => [r.refNova && `${r.refNova} novos${r.refNovaComPreco ? ` (${r.refNovaComPreco} já na tabela)` : ''}`, r.refMuda && `${r.refMuda} mudam`, r.refSai && `${r.refSai} saem`].filter(Boolean).join(' · ') || 'nada muda')(resumoUnilabTbi(a, t))} · ${a.blocoUnilab ? 'bloco Unilab da aba' : a.unilab ? 'efetua = S' : 'coluna 💲 L2L'}`) : ''}
        ${a.nProposta ? kp('fa-pen', 'var(--amber)', 'Proposta', a.nProposta, `${a.propDif} diferentes do preço → rascunho`) : ''}
        ${a.nPrecos ? kp('fa-circle-xmark', 'var(--red)', 'Abaixo do piso', a.abaixo, `piso ${pct(t.piso ?? parametro('margemMinima'), 0)}`) : ''}
        ${kp('fa-circle-question', 'var(--amber)', 'Não cadastrados', a.semExame.length, 'mnemônico fora da base')}
      </div>
      ${a.semExame.length ? `<div class="hint">Ignorados: ${a.semExame.slice(0, 15).map(esc).join(', ')}${a.semExame.length > 15 ? '…' : ''}</div>` : ''}
      ${a.inativos ? `<div class="hint" style="margin-top:4px">${a.inativos} exame(s) marcados como inativos na planilha (coluna Off) foram incluídos.</div>` : ''}
      ${a.nPrecos ? `<div class="sec-t" style="margin-top:14px"><i class="fa-solid fa-database"></i>Como gravar</div>
        <div class="opt-cards" id="tbi-modo">
          ${[['substituir', 'Substituir a tabela', 'Exames que não estão no arquivo saem da tabela', 'fa-arrows-rotate'], ['mesclar', 'Atualizar e incluir', 'Mantém os exames que não estão no arquivo', 'fa-code-merge']].map(([v, tt, d, ic]) =>
            `<button type="button" class="oc ${tbi.modo === v ? 'on' : ''}" onclick="tbi.modo='${v}';marcarOc('tbi-modo', this)"><span class="po-ic"><i class="fa-solid ${ic}"></i></span><span><b>${tt}</b><small>${d}</small></span><i class="fa-solid fa-circle-check ck"></i></button>`).join('')}</div>` : ''}
      ${a.unilab ? (() => {
        const r = resumoUnilabTbi(a, t), nNovos = r.precoEntra, nMudam = r.precoMuda;
        return `<div class="sec-t" style="margin-top:14px"><i class="fa-solid fa-tag"></i>Preços da tabela</div>
        <div class="opt-cards" id="tbi-usar">
          ${(() => {
            const j = (...p) => p.filter(Boolean).join(' · ') || 'nada muda';
            const ref = [r.refNova && `${r.refNova} referência(s) nova(s)${r.refNovaComPreco ? ` (${r.refNovaComPreco} já com preço)` : ''}`, r.refMuda && `${r.refMuda} referência(s) mudam`];
            return [['', 'Só referência do Unilab', `Os preços da tabela não mudam: ${j(...ref)}`, 'fa-lock'],
              ['novos', 'Incluir os que faltam', `${j(nNovos && `${nNovos} entram na tabela`, ...ref)}`, 'fa-plus'],
              ['todos', 'Alterar preço na tabela', `Preços passam a ser os do Unilab: ${j(nMudam && `${nMudam} mudam`, nNovos && `${nNovos} entram`, r.precoIgual && `${r.precoIgual} já iguais`, ...ref)}`, 'fa-arrows-rotate']];
          })().map(([v, tt, d, ic]) =>
            `<button type="button" class="oc ${tbi.usarSistema === v ? 'on' : ''}" onclick="tbi.usarSistema='${v}';marcarOc('tbi-usar', this)"><span class="po-ic"><i class="fa-solid ${ic}"></i></span><span><b>${tt}</b><small>${d}</small></span><i class="fa-solid fa-circle-check ck"></i></button>`).join('')}</div>`;
      })() : ''}
      ${a.propDif ? `<div class="alert a" style="margin-top:12px"><i class="fa-solid fa-pen"></i><div>A coluna <b>Proposta</b> vai para o <b>seu rascunho</b> (${a.propDif} preços): revise na tabela e envie para aprovação.</div></div>` : ''}` : ''}`;
  r.innerHTML = `<button class="btn" style="margin-right:auto" onclick="fecharGaveta()">Cancelar</button>
    <button class="btn pri" ${a ? '' : 'disabled'} onclick="gravarImportTabela()"><i class="fa-solid fa-check"></i>Importar</button>`;
}

async function gravarImportTabela() {
  const a = tbi.analise, id = tbi.id, t = ESTADO.tabelas[id];
  if (a.nPrecos && tbi.modo === 'substituir' && Object.keys(t.precos || {}).length) {
    const ok = await confirmar({ titulo: 'Substituir os preços?', texto: `${esc(t.nome)} fica igual ao arquivo: ${a.novos} entram, ${a.mudam} mudam e ${a.saem} saem. Os ${a.iguais} iguais não são regravados.`, botao: 'Substituir', perigo: true });
    if (!ok) return;
  }
  // grava só o que muda: preços iguais aos atuais não são reescritos
  const upd = {}, P = `${CAMINHOS.tabelas}/${id}/precos`, atuais = t.precos || {};
  let nGrav = 0;
  const gravaPreco = (k, v) => { if (precoDifere(atuais[k], v)) { upd[`${P}/${k}`] = v; nGrav++; } };
  if (a.nPrecos) {
    Object.entries(a.precos).forEach(([k, v]) => gravaPreco(k, v));
    if (tbi.modo === 'substituir') Object.keys(atuais).forEach(k => { if (a.precos[k] == null) gravaPreco(k, null); });
  }
  // Unilab → preço da tabela: só os que faltam, ou todos (publica direto, sem aprovação)
  if (a.unilab && tbi.usarSistema === 'todos') {
    const r = resumoUnilabTbi(a, t), li = (n, txt) => n ? `<span><b>${num(n, 0)}</b><i>${txt}</i></span>` : '';
    const ok = await confirmar({ titulo: 'Alterar os preços da tabela?', botao: 'Alterar preços', perigo: true,
      texto: `${esc(t.nome)} passa a usar os valores do Unilab, publicados agora (sem proposta).
        <span class="fx-conf fx-lista">${li(r.precoMuda, 'preço(s) mudam')}${li(r.precoEntra, 'exame(s) entram na tabela')}${li(r.precoIgual, 'preço(s) já iguais: não regravados')}
          ${li(r.refNovaComPreco, 'com preço na tabela e sem Unilab antes: recebem a referência')}${li(r.refMuda, 'referência(s) do Unilab mudam')}
          ${li(r.semUnilab, 'na tabela e fora do arquivo: continuam como estão')}</span>` });
    if (ok !== true) return;
  }
  if (a.unilab && tbi.usarSistema) Object.entries(a.sistema).forEach(([k, v]) => {
    if (a.precos[k] != null) return;
    if (tbi.usarSistema === 'todos' || t.precos?.[k] == null) { gravaPreco(k, v); a.precos[k] = v; }
  });
  let nSis = 0;
  if (a.nSistema) {
    const s0 = t.sistema || {};
    [...new Set([...Object.keys(a.sistema), ...Object.keys(s0)])].forEach(k => {
      if (precoDifere(s0[k], a.sistema[k])) { upd[`${CAMINHOS.tabelas}/${id}/sistema/${k}`] = a.sistema[k] ?? null; nSis++; }
    });
  }
  upd[`${CAMINHOS.tabelas}/${id}/importadoEm`] = DB.agora();
  upd[`${CAMINHOS.tabelas}/${id}/arquivo`] = tbi.nome;
  await DB.mesclar('/', upd);
  // atualiza o estado local antes de montar o rascunho (o ouvinte chega depois)
  ESTADO.tabelas[id] = { ...t, precos: tbi.modo === 'substituir' && a.nPrecos ? { ...a.precos } : { ...atuais, ...a.precos }, sistema: a.nSistema ? a.sistema : t.sistema };
  let nr = 0;
  if (Object.keys(a.proposta).length) {
    await carregarRascunho(id);
    nr = await substituirRasc(id, { ...rasc(id), ...a.proposta });
  }
  registrar('tabelas', `${t.nome}: importação de ${tbi.nome} (${nGrav} preço(s) alterados, ${nSis} no Unilab${nr ? `, ${nr} no rascunho` : ''}; iguais ignorados)`, { modo: tbi.modo });
  fecharGaveta();
  grade.alvo = null;
  if (nr) grade.proxFiltro = 'ed';
  renderTabelas();
  toast(nGrav || nSis || nr ? `${t.nome}: ${nGrav} preço(s) alterados · ${nSis} no Unilab${nr ? ` · ${nr} no rascunho` : ''}` : `${t.nome}: nada mudou, tudo já estava igual`);
}

// ── Exportação no formato do Unilab ───────────────────────────
// ISO-8859-1, ";", CRLF em todas as linhas; ordem alfabética sem diferenciar maiúsculas
function csvUnilab(linhas) {
  const ch = v => String(Math.round(v * 100) / 100).replace('.', ',');
  const txt = ['código;índice;porte;ch;filme;mnemonico;efetua;vlrporte',
    ...linhas.sort((a, b) => { const x = a.mn.toLowerCase(), y = b.mn.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; })
      .map(l => l.preco > 0 ? `;0;UNIL;${ch(l.preco)};0;${l.mn};S;1` : `;0;;0;0;${l.mn};N;0`)].join('\r\n') + '\r\n';
  const bytes = new Uint8Array(txt.length);
  for (let i = 0; i < txt.length; i++) { const c = txt.charCodeAt(i); bytes[i] = c < 256 ? c : 63; }
  return new Blob([bytes], { type: 'text/csv;charset=iso-8859-1' });
}

// Exames que entram no arquivo do Unilab: usado pela exportação e pela atualização da referência
const linhasExportUnilab = cx => examesVisiveis().filter(e => cx.salvo(e.id) != null && (cx.base ? e.ativo !== false : true))
  .map(e => ({ k: e.id, mn: String(e.mn).trim(), preco: cx.salvo(e.id) }));

function exportarTabelaUnilab(alvo) {
  const cx = ctxAlvo(alvo);
  const linhas = linhasExportUnilab(cx);
  if (!linhas.length) return toast('Tabela sem preços para exportar', 'erro');
  const pend = Object.keys(rasc(alvo)).length;
  baixarArquivo(`${normalizar(cx.nome).toUpperCase().replace(/[^A-Z0-9]+/g, '_')}.csv`, csvUnilab(linhas));
  registrar('tabelas', `${cx.nome}: exportada para o Unilab (${linhas.length} exames)`);
  toast(`${linhas.length} exames exportados${pend ? ' · rascunho não incluído' : ''}`);
  return registrarExportUnilab(alvo, linhas);
}

// ── Atualizar UniLab: registra que os preços exportados já estão no Unilab ──
// exportacoesUnilab/{alvo} = { em, por, porId, n, precos } guarda só a última exportação de cada tabela.
// Sem escuta (fora de CAMINHOS): lido apenas ao abrir e ao confirmar a janela.
// A atualização só grava a referência (precoSistema / tabelas/{id}/sistema); preço de venda nunca muda.
const centavos = v => v == null ? null : Math.round(v * 100);
const SEM_CONEXAO_UNI = 'Sem conexão com o servidor. Nada foi gravado: verifique a internet e tente de novo.';
const conectadoAgora = () => new Promise(resolve => {
  let feito = false;
  const cancelar = DB.ouvir('.info/connected', v => {
    if (feito) return;
    feito = true;
    resolve(!!v);
    setTimeout(() => cancelar(), 0);   // o 1º valor pode chegar antes de "cancelar" existir
  });
});
const podeAtualizarUnilab = () => pode('tabelas', 'editar');
const veTodosSetores = () => { const u = usuarioAtual(); return !!u && (!!u.admin || u.setores === 'todos' || !Array.isArray(u.setores)); };

async function registrarExportUnilab(alvo, linhas) {
  try {
    // sem conexão a gravação ficaria na fila e sairia com a data errada
    if (!(await conectadoAgora())) throw new Error('sem conexão');
    const u = usuarioAtual();
    await DB.gravar(`exportacoesUnilab/${alvo}`, { em: DB.agora(), por: u.nome, porId: u.id, n: linhas.length,
      precos: Object.fromEntries(linhas.map(l => [l.k, centavos(l.preco) / 100])) });
  } catch (e) {
    console.warn('Exportação do Unilab não registrada:', e?.message);
    toast('Arquivo exportado, mas não registrado: para usar "Atualizar UniLab", exporte de novo', 'aviso');
  }
}

// Função pura. cx: { base, exames, refs: {k: valor no Unilab}, visivel(e) } · exportado e atual: {k: preço}
function planoAtualizarUnilab(cx, exportado, atual) {
  const p = { atualizar: [], mudou: [], retirado: [], fora: [], efetuaN: [], iguais: 0, outroSetor: 0 };
  new Set([...Object.keys(exportado), ...Object.keys(atual), ...Object.keys(cx.refs)]).forEach(k => {
    const e = cx.exames[k], x = exportado[k] ?? null, a = atual[k] ?? null, ref = cx.refs[k] ?? null;
    const cX = centavos(x), cA = centavos(a), cR = centavos(ref), it = { k, mn: String(e?.mn ?? k), de: ref, para: x, atual: a };
    if (!e) { if (x != null) p.fora.push(it); return; }          // exame excluído: gravar recriaria um cadastro vazio
    if (!cx.visivel(e)) { if (x != null && cX !== cR) p.outroSetor++; return; }
    if (x == null && a == null && (cx.base || ref == null || e.ativo === false)) return;   // não é pendência
    if (cA === cR && (x == null || cX === cA)) { p.iguais++; return; }
    if (e.foraDoSistema) p.fora.push(it);
    else if (cx.base && e.inativoNoSistema) p.efetuaN.push(it);
    else if (a == null) p.retirado.push(it);
    else if (cX !== cA) p.mudou.push(it);
    else p.atualizar.push(it);
  });
  ['atualizar', 'mudou', 'retirado', 'fora', 'efetuaN'].forEach(g => p[g].sort((a, b) => a.mn.localeCompare(b.mn, 'pt-BR')));
  return p;
}

// Situação da tabela → { exp, plano, primeira, marca }. ks: exames a gravar, relidos no servidor (sem ks usa o ESTADO, já em tempo real)
async function situacaoAtualizarUnilab(alvo, ks = null) {
  const exp = await DB.ler(`exportacoesUnilab/${alvo}`);
  let cx = ctxAlvo(alvo);
  if (!cx || cx.lab) throw new Error('Esta tabela não existe mais.');
  if (!exp?.precos) return { exp: null };
  let refs = cx.base ? Object.fromEntries(Object.entries(ESTADO.exames).filter(([, e]) => e.precoSistema != null).map(([k, e]) => [k, e.precoSistema])) : cx.tab.sistema || {};
  if (ks) {
    // agendados antes dos preços: se alguém efetivar no meio, o preço lido já é o novo
    const ags = Object.entries(await DB.ler(`agendados/${alvo}`) || {}).filter(([k, a]) => a && !vigFutura(a.vig) && ESTADO.exames[k]);
    let precos = {};
    if (cx.base) {
      refs = { ...refs };
      for (let i = 0; i < ks.length; i += 50) await Promise.all(ks.slice(i, i + 50).map(async k => {
        const [pr, si] = await Promise.all([DB.ler(caminhoPreco(alvo, k)), DB.ler(caminhoSistema(alvo, k))]);
        precos[k] = pr || null; refs[k] = si;
      }));
    } else {
      const [pr, si] = await Promise.all([DB.ler(`${CAMINHOS.tabelas}/${alvo}/precos`), DB.ler(`${CAMINHOS.tabelas}/${alvo}/sistema`)]);
      precos = { ...pr }; refs = si || {};
    }
    // mesma regra de sobreporAgendados: vigência vencida já vale
    ags.forEach(([k, a]) => { if (a.para != null) precos[k] = a.para; else if (!cx.base) delete precos[k]; });
    const salvo = cx.salvo;
    cx = { ...cx, salvo: k => cx.base && !(k in precos) ? salvo(k) : precos[k] ?? null };
  }
  const atual = Object.fromEntries(linhasExportUnilab(cx).map(l => [l.k, l.preco]));
  const plano = planoAtualizarUnilab({ base: !!cx.base, exames: ESTADO.exames, refs, visivel: exameVisivel }, exp.precos, atual);
  const primeira = !cx.base && !Object.keys(refs).length;
  const marca = JSON.stringify([exp.em, exp.porId, primeira, ...['atualizar', 'mudou', 'retirado', 'fora', 'efetuaN'].map(g => plano[g].map(x => [x.k, centavos(x.de), centavos(x.para), centavos(x.atual)]))]);
  return { exp, plano, primeira, marca };
}

let _au = null;   // janela aberta: { alvo, nome, carregando, exp, plano, primeira, marca, ok, gravando, fase: 'ler'|'gravar', demora, erro, aviso }
const teclaAtualizarUnilab = e => {
  if (e.key === 'Escape') fecharAtualizarUnilab();
  if (e.key === 'Enter' && e.target?.id === 'au-ok') e.preventDefault();   // Enter não confirma
};
function fecharAtualizarUnilab() {
  if (_au?.gravando && !_au.demora) return;
  _au = null;
  document.removeEventListener('keydown', teclaAtualizarUnilab);
  fecharJanela();
}

async function abrirAtualizarUnilab(alvo) {
  if (!podeAtualizarUnilab()) return toast('Seu grupo não pode editar tabelas', 'erro');
  const cx = ctxAlvo(alvo);
  if (!cx || cx.lab) return;
  const au = _au = { alvo, nome: cx.nome, carregando: true };
  const m = document.getElementById('janela') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'janela', className: 'modal' }));
  m.onclick = e => { if (e.target === m) fecharAtualizarUnilab(); };
  document.addEventListener('keydown', teclaAtualizarUnilab);
  desenharAtualizarUnilab();
  m.classList.add('open');
  m.querySelector('.modal-card').focus();
  try {
    if (!(await conectadoAgora())) throw new Error('Sem conexão com o servidor. Verifique a internet e tente de novo.');
    Object.assign(au, await situacaoAtualizarUnilab(alvo));
  } catch (e) { au.erro = e?.message || 'Não foi possível carregar a exportação.'; }
  au.carregando = false;
  if (_au === au) desenharAtualizarUnilab();
}

function desenharAtualizarUnilab() {
  const m = document.getElementById('janela'), au = _au, p = au?.plano;
  if (!m || !au) return;
  const v = x => x != null ? fmt(x) : 'fora', ex = n => `${num(n, 0)} exame${n === 1 ? '' : 's'}`;
  const alerta = (c, ic, t) => `<div class="alert ${c}"><i class="fa-solid ${ic}"></i><div>${t}</div></div>`;
  const bloqueada = !!au.primeira && !veTodosSetores(), n = p?.atualizar.length || 0;
  let corpo = '';
  if (au.carregando) corpo = `<div class="au-carga"><i class="fa-solid fa-circle-notch fa-spin"></i>Carregando a última exportação…</div>`;
  else if (p) {
    const grupos = [
      ['mudou', 'fa-clock-rotate-left', 'Mudou depois da exportação ou não estava nela: exporte e importe de novo', x => `${v(x.para)} → <b>${v(x.atual)}</b>`],
      ['retirado', 'fa-circle-minus', 'Saiu da tabela: o arquivo não retira o valor do UniLab', x => `UniLab <b>${v(x.de ?? x.para)}</b>`],
      ['fora', 'fa-plug-circle-xmark', 'Fora do catálogo do UniLab: o arquivo não cadastra o exame', x => `<b>${v(x.para ?? x.atual)}</b>`],
      ['efetuaN', 'fa-ban', 'Não efetuado pela Particular (Efetua = N): confira no UniLab', x => `<b>${v(x.para ?? x.atual)}</b>`]
    ].filter(([g]) => p[g].length);
    const pend = grupos.reduce((s, [g]) => s + p[g].length, 0);
    corpo = `<div class="au-exp"><i class="fa-solid fa-file-csv"></i><span>Exportado em <b>${dataHora(au.exp.em)}</b> por <b>${esc(au.exp.por || '—')}</b> · ${ex(au.exp.n || 0)}</span></div>
      <div class="sumgrid au-kpis">
        <div class="imp"><div class="l"><i class="fa-solid fa-circle-check" style="color:var(--green)"></i>A atualizar</div><div class="v">${num(n, 0)}</div></div>
        <div class="imp"><div class="l"><i class="fa-solid fa-hourglass-half" style="color:var(--amber)"></i>Seguem pendentes</div><div class="v">${num(pend, 0)}</div></div>
        <div class="imp"><div class="l"><i class="fa-solid fa-equals" style="color:var(--gray)"></i>Já iguais</div><div class="v">${num(p.iguais, 0)}</div></div>
      </div>
      ${n && au.exp.porId !== usuarioAtual()?.id ? alerta('a', 'fa-user-pen', `Exportação feita por <b>${esc(au.exp.por || 'outra pessoa')}</b>. Confirme que é este o arquivo que você importou.`) : ''}
      ${n && au.primeira ? alerta('a', 'fa-bell', bloqueada ? 'Esta tabela ainda não tem referência do UniLab. A primeira atualização só pode ser feita por quem vê todos os setores.'
        : 'Primeira referência do UniLab desta tabela: a partir de agora ela passa a entrar no sino e nas divergências.') : ''}
      ${n ? `<div class="sec-t"><i class="fa-solid fa-list-check"></i>Referência do UniLab: antes → depois</div>
        <div class="fx-conf au-lista">${p.atualizar.map(x => `<span><b>${esc(x.mn)}</b><i>${v(x.de)} → <b>${v(x.para)}</b></i></span>`).join('')}</div>`
        : alerta('x', 'fa-circle-check', 'Nada a atualizar com esta exportação.')}
      ${pend ? `<div class="sec-t au-sep"><i class="fa-solid fa-hourglass-half"></i>Não entram nesta atualização</div>
        ${grupos.map(([g, ic, t, val]) => `<details class="au-pend"><summary><i class="fa-solid ${ic}"></i><span>${t}</span><b>${num(p[g].length, 0)}</b></summary>
          <div class="fx-conf au-lista">${p[g].map(x => `<span><b>${esc(x.mn)}</b><i>${val(x)}</i></span>`).join('')}</div></details>`).join('')}` : ''}
      ${p.outroSetor ? `<div class="hint au-sep">${ex(p.outroSetor)} da exportação são de setores que você não vê e não entram.</div>` : ''}
      ${n && !bloqueada ? `<label class="au-conf"><input type="checkbox" id="au-chk" ${au.ok ? 'checked' : ''} ${au.gravando ? 'disabled' : ''} onchange="marcarAtualizarUnilab(this.checked)"><span>Já importei este arquivo no UniLab e conferi os valores</span></label>` : ''}`;
  } else if (!au.erro) corpo = alerta('a', 'fa-file-circle-question', 'Não há exportação registrada desta tabela. Use <b>Exportar p/ Unilab</b>, importe o arquivo no UniLab e volte aqui.');
  m.innerHTML = `<div class="modal-card jan au" role="dialog" aria-modal="true" aria-labelledby="au-tit" tabindex="-1">
      <div class="jan-h"><span class="sc-ic" style="--c:var(--cyan)"><i class="fa-solid fa-clipboard-check"></i></span><div><h3 id="au-tit">Atualizar referência do UniLab: ${esc(au.nome)}</h3></div>
        <button class="icon-btn" title="Fechar" onclick="fecharAtualizarUnilab()"><i class="fa-solid fa-xmark"></i></button></div>
      <div class="jan-b">${alerta('x', 'fa-circle-info', 'Isto não envia nada ao UniLab. Só registra no Comercial que estes valores já estão lá. Use depois de importar o arquivo no UniLab e conferir.')}
        ${au.aviso ? alerta('a', 'fa-rotate', esc(au.aviso)) : ''}${corpo}${au.erro ? `<div class="au-sep">${alerta('r', 'fa-circle-xmark', esc(au.erro))}</div>` : ''}
        ${au.demora ? `<div class="au-sep">${alerta('a', 'fa-wifi', au.fase === 'gravar' ? 'O servidor está demorando a responder. A gravação termina quando a conexão voltar: não feche o sistema.'
          : 'O servidor está demorando a responder à conferência. Nada foi gravado ainda: aguarde ou feche a janela para desistir.')}</div>` : ''}</div>
      <div class="modal-acoes"><button class="btn" ${au.gravando && !au.demora ? 'disabled' : ''} onclick="fecharAtualizarUnilab()">${n && !bloqueada ? 'Cancelar' : 'Fechar'}</button>
        ${n && !bloqueada ? `<button class="btn pri" id="au-ok" ${au.ok && !au.gravando ? '' : 'disabled'} onclick="confirmarAtualizarUnilab()">${au.gravando ? '<i class="fa-solid fa-circle-notch fa-spin"></i>' + (au.demora && au.fase === 'ler' ? 'Aguardando…' : 'Gravando…') : `<i class="fa-solid fa-check"></i>Atualizar ${ex(n)}`}</button>` : ''}</div></div>`;
}
function marcarAtualizarUnilab(v) {
  if (!_au || _au.gravando) return;
  _au.ok = !!v;
  const b = document.getElementById('au-ok');
  if (b) b.disabled = !v;
}

async function confirmarAtualizarUnilab() {
  const au = _au;
  if (!au || au.gravando || !au.ok || !au.plano?.atualizar.length) return;
  Object.assign(au, { gravando: true, fase: 'ler', erro: '', aviso: '' });
  desenharAtualizarUnilab();
  const redesenhar = () => { if (_au === au) desenharAtualizarUnilab(); };
  let relogio = null, gravou = false;
  // sem resposta em 15 s: avisa e libera o fechamento (na conferência, fechar desiste; na gravação, ela segue na fila)
  const contar = () => { clearTimeout(relogio); relogio = setTimeout(() => { au.demora = true; redesenhar(); }, 15000); };
  contar();
  try {
    if (!podeAtualizarUnilab()) throw new Error('Seu grupo não pode editar tabelas.');
    // a leitura pode vir da memória quando há escuta ativa: só vale com conexão
    if (!(await conectadoAgora())) throw new Error(SEM_CONEXAO_UNI);
    const s = await situacaoAtualizarUnilab(au.alvo, au.plano.atualizar.map(x => x.k));
    if (_au !== au) return;   // fechou durante a conferência: desistiu
    if (s.marca !== au.marca) {
      Object.assign(au, { plano: null, primeira: false, marca: '' }, s, { ok: false, aviso: s.exp ? 'Os dados mudaram enquanto a janela estava aberta. Nada foi gravado: confira a lista e confirme de novo.' : '' });
      return;
    }
    if (s.primeira && !veTodosSetores()) throw new Error('A primeira atualização desta tabela só pode ser feita por quem vê todos os setores.');
    if (!(await conectadoAgora())) throw new Error(SEM_CONEXAO_UNI);
    if (_au !== au) return;
    const u = usuarioAtual(), v = x => x != null ? fmt(x) : 'fora', upd = {}, itens = s.plano.atualizar;
    itens.forEach(x => {
      upd[caminhoSistema(au.alvo, x.k)] = centavos(x.para) / 100;
      upd[`historicoExames/${x.k}/${DB.novaChave('historicoExames')}`] = { descricao: `Sistema atualizado em lote: ${au.nome} ${v(x.de)} → ${v(x.para)}`, usuario: u.nome, usuarioId: u.id, em: DB.agora() };
    });
    Object.assign(au, { fase: 'gravar', demora: false });
    redesenhar();
    contar();
    await DB.mesclar('/', upd);
    gravou = true;
    Promise.resolve(registrar('tabelas', `${au.nome}: referência do UniLab atualizada em lote (${itens.length} exames, exportação de ${dataHora(s.exp.em)})`, { alvo: au.alvo, n: itens.length, exportadoEm: s.exp.em, exportadoPor: s.exp.por || null }))
      .catch(e => console.warn('Histórico não registrado:', e?.message));
    toast(`${au.nome}: referência do UniLab atualizada em ${itens.length} exame(s)`);
  } catch (e) {
    console.error(e);
    au.erro = e?.message || 'Não foi possível gravar.';
    if (_au !== au) toast(`${au.nome}: referência do UniLab não atualizada. ${au.erro}`, 'erro');   // janela já fechada
  } finally {
    clearTimeout(relogio);
    au.gravando = au.demora = false;
    if (gravou && _au === au) fecharAtualizarUnilab(); else redesenhar();
  }
}
