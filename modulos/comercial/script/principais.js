// ═══════════════════════════════════════════════════════════════
// principais.js — Principais exames (maior volume) — COMERCIAL LAMIC
// ═══════════════════════════════════════════════════════════════
//
// Lista em config/principais/{chave do exame} = true. Fica fora do nó exames para que marcar
// ou importar não obrigue os outros usuários a baixar o cadastro inteiro de novo.
// Cada exame é gravado na própria chave: dois usuários marcando ao mesmo tempo não se sobrescrevem.
// Importação: planilha (.xlsx, .xls ou .csv) com as colunas Mnemônico e Nome do exame; o exame é
// localizado pelo mnemônico e o nome serve só de conferência (o cadastro não muda).
// Uso em filtros de outras telas: ehPrincipal(id).

const ehPrincipal = id => ESTADO.principais?.[id] === true;

// Marca ou desmarca um exame (estrela da lista de exames)
const botaoPrincipal = e => ehPrincipal(e.id)
  ? `<button class="bt-princ on" title="Tirar dos principais exames" onclick="event.stopPropagation();alternarPrincipal('${esc(e.id)}')"><i class="fa-solid fa-star"></i></button>`
  : `<button class="bt-princ" title="Marcar como principal exame" onclick="event.stopPropagation();alternarPrincipal('${esc(e.id)}')"><i class="fa-regular fa-star"></i></button>`;

async function alternarPrincipal(id) {
  const e = ESTADO.exames[id];
  if (!e || !pode('exames', 'editar')) return;
  const marcar = !ehPrincipal(id);
  try {
    await DB.mesclar(CAMINHOS.principais, { [id]: marcar ? true : null });   // a escuta redesenha a tela
    registrar('exames', `Exame ${e.mn} ${marcar ? 'marcado como principal' : 'retirado dos principais'}`);
    toast(`${e.mn} ${marcar ? 'marcado como principal' : 'retirado dos principais'}`);
  } catch (err) {
    console.error(err);
    toast('Erro ao gravar', 'erro');
  }
}

// ── Importar planilha ─────────────────────────────────────────
const prImp = { arquivo: '', linhas: null, erro: '', lendo: false, gravando: false, substituir: false, leitura: 0 };

function abrirImportPrincipais() {
  if (!pode('exames', 'editar')) return;
  prImp.leitura++;   // descarta leitura de uma abertura anterior
  Object.assign(prImp, { arquivo: '', linhas: null, erro: '', lendo: false, gravando: false, substituir: false });
  abrirGaveta({ sobre: 'Principais exames', titulo: 'Importar planilha', corpo: '<div id="primp-corpo"></div>', rodape: '<div id="primp-rodape" style="display:contents"></div>' });
  desenharImportPrincipais();
}

// Procura o cabeçalho nas primeiras linhas; devolve null se não houver coluna de mnemônico
function analisarPrincipais(linhas) {
  const ehMn = c => /^(mnemonico|mnemo|mnem|mn)\b/.test(normalizar(c));
  const iCab = linhas.slice(0, 15).findIndex(l => l.some(ehMn));
  if (iCab < 0) return null;
  const cab = linhas[iCab], iMn = cab.findIndex(ehMn), iNome = cab.findIndex((c, i) => i !== iMn && /^(nome|exame|descricao)/.test(normalizar(c)));
  const cel = (l, i) => i < 0 ? '' : String(l[i] ?? '').trim().replace(/\s+/g, ' '), vistos = {};
  linhas.slice(iCab + 1).forEach(l => {
    const mn = cel(l, iMn);
    if (mn) vistos[mn.toUpperCase()] ??= { mn, nome: cel(l, iNome) };
  });
  return Object.values(vistos);
}

async function lerPlanilhaPrincipais(arquivo) {
  const buffer = await arquivo.arrayBuffer();
  let abas;
  if (/\.(csv|txt)$/i.test(arquivo.name)) abas = [lerCSV(textoDoArquivo(buffer))];
  else {
    await carregarXLSX();
    const wb = XLSX.read(buffer, { type: 'array' });
    // raw: false = texto como aparece na planilha (mantém zeros à esquerda do mnemônico)
    abas = wb.SheetNames.map(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' }));
  }
  const lidas = abas.map(analisarPrincipais).filter(Boolean);
  if (!lidas.length) throw new Error('Coluna "Mnemônico" não encontrada: a planilha precisa das colunas Mnemônico e Nome do exame.');
  const ls = lidas.find(l => l.length);
  if (!ls) throw new Error('Nenhum mnemônico encontrado na planilha.');
  return ls;
}

async function lerArquivoPrincipais(input) {
  const f = input.files[0];
  if (!f) return;
  const n = ++prImp.leitura;
  Object.assign(prImp, { arquivo: f.name, linhas: null, erro: '', lendo: true });
  desenharImportPrincipais();
  let linhas = null, erro = '';
  try { linhas = await lerPlanilhaPrincipais(f); }
  catch (e) { console.error(e); erro = e.message || 'Não foi possível ler o arquivo.'; }
  if (n !== prImp.leitura) return;
  Object.assign(prImp, { linhas, erro, lendo: false });
  desenharImportPrincipais();
}

// Sempre recalculado sobre o estado atual (outro usuário pode ter mudado a lista ou o cadastro)
function mudancasPrincipais() {
  const vis = examesVisiveis(), porMn = {}, achados = [], semCadastro = [], naPlanilha = new Set();
  vis.forEach(e => { porMn[String(e.mn ?? e.id).trim().toUpperCase()] = e; });
  (prImp.linhas || []).forEach(l => {
    const e = porMn[l.mn.toUpperCase()];
    if (!e) return semCadastro.push(l);
    naPlanilha.add(e.id);
    achados.push({ e, nome: l.nome, ja: ehPrincipal(e.id), difere: !!l.nome && normalizar(l.nome) !== normalizar(e.descricao) });
  });
  // só retira exames que o usuário enxerga; sem nenhum exame localizado não retira nada
  const sair = prImp.substituir && achados.length ? vis.filter(e => ehPrincipal(e.id) && !naPlanilha.has(e.id)) : [];
  return { achados, semCadastro, novos: achados.filter(a => !a.ja), sair };
}

function desenharImportPrincipais() {
  const c = document.getElementById('primp-corpo');
  if (!c) return;
  const ok = !!prImp.linhas;
  c.innerHTML = `
    <label class="drop ${ok ? 'ok' : ''}" for="primp-arq"><input type="file" id="primp-arq" accept=".xlsx,.xls,.csv" ${prImp.lendo ? 'disabled' : ''} onchange="lerArquivoPrincipais(this)">
      <i class="fa-solid ${prImp.lendo ? 'fa-circle-notch fa-spin' : ok ? 'fa-circle-check' : 'fa-cloud-arrow-up'}"></i><b>${prImp.lendo ? 'Lendo a planilha…' : 'Planilha dos principais exames'}</b>
      <div class="drop-s">${prImp.arquivo ? esc(prImp.arquivo) : 'Excel ou CSV com as colunas Mnemônico e Nome do exame'}</div></label>
    ${prImp.erro ? `<div class="alert r" style="margin-top:12px"><i class="fa-solid fa-circle-xmark"></i><div>${esc(prImp.erro)}</div></div>` : ''}
    ${ok ? `<div class="casc" style="margin-top:16px"><div class="casc-r"><div class="lft"><i class="fa-solid fa-right-left"></i><div>Substituir a lista atual<div class="s">tira dos principais os exames que não estão na planilha</div></div></div>
        ${chave(prImp.substituir, `prImp.substituir=!prImp.substituir;this.classList.toggle('on');desenharResumoPrincipais()`)}</div></div>
      <div class="sec-t" style="margin-top:16px"><i class="fa-solid fa-list-check"></i>Conferência</div>
      <div id="primp-resumo"></div>` : ''}`;
  desenharResumoPrincipais();
}

function desenharResumoPrincipais() {
  const r = document.getElementById('primp-rodape'), el = document.getElementById('primp-resumo');
  if (!r) return;
  const { achados, semCadastro, novos, sair } = mudancasPrincipais(), total = novos.length + sair.length;
  if (el) {
    const lin = (ic, t, n, cls) => `<div class="casc-r"><div class="lft"><i class="fa-solid ${ic}"></i><div>${t}</div></div><span class="badge-s ${n ? cls : 'off'}">${num(n, 0)}</span></div>`;
    const MAX = 300, difere = achados.filter(a => a.difere).length;
    const ordem = [...achados].sort((a, b) => b.difere - a.difere);   // nomes diferentes primeiro
    el.innerHTML = `
      <div class="casc">${lin('fa-star', 'Novos principais', novos.length, 'ok')}${lin('fa-check', 'Já eram principais', achados.length - novos.length, 'base')}${
        prImp.substituir ? lin('fa-circle-minus', 'Saem da lista', sair.length, 'bad') : ''}${lin('fa-font', 'Nome diferente do cadastro (confira)', difere, 'warn')}${lin('fa-circle-question', 'Mnemônico não cadastrado', semCadastro.length, 'warn')}</div>
      ${semCadastro.length ? `<div class="alert a" style="margin-top:12px"><i class="fa-solid fa-triangle-exclamation"></i><div><b>Não localizados, serão ignorados:</b> ${semCadastro.map(l => esc(l.mn) + (l.nome ? ` (${esc(l.nome)})` : '')).join(', ')}</div></div>` : ''}
      ${sair.length ? `<div class="alert a" style="margin-top:12px"><i class="fa-solid fa-circle-minus"></i><div><b>Saem da lista:</b> ${esc(sair.map(e => e.mn).join(', '))}</div></div>` : ''}
      ${achados.length ? `<div class="tbl-wrap" style="margin-top:12px;max-height:360px;overflow:auto"><table><thead><tr><th>MN</th><th>Cadastro</th><th>Planilha</th></tr></thead><tbody>${
        ordem.slice(0, MAX).map(a => `<tr><td class="mn">${esc(a.e.mn)}</td><td>${esc(a.e.descricao)}${a.e.ativo === false ? ' <span class="badge-s off">inativo</span>' : ''}</td><td class="muted">${a.difere ? `<span style="color:var(--amber)">${esc(a.nome)}</span>` : esc(a.nome || '—')}</td></tr>`).join('')}</tbody></table></div>
        ${achados.length > MAX ? `<div class="hint" style="margin-top:6px">Mostrando ${MAX} de ${num(achados.length, 0)} exames.</div>` : ''}` : ''}`;
  }
  r.innerHTML = `<span class="muted" style="font-size:12px;margin-right:auto">${prImp.linhas ? `${num(prImp.linhas.length, 0)} mnemônico(s) na planilha` : 'Nada é gravado antes de confirmar'}</span>
    <button class="btn" onclick="fecharGaveta()">Fechar</button>
    <button class="btn pri" ${total && !prImp.gravando ? '' : 'disabled'} onclick="gravarPrincipais()"><i class="fa-solid ${prImp.gravando ? 'fa-circle-notch fa-spin' : 'fa-check'}"></i>${prImp.gravando ? 'Gravando…' : 'Importar'}</button>`;
}

async function gravarPrincipais() {
  if (prImp.gravando || !pode('exames', 'editar')) return;
  const n = mudancasPrincipais().sair.length;
  if (n && !await confirmar({ titulo: 'Substituir a lista atual?', perigo: true, botao: 'Substituir', texto: `<b>${num(n, 0)}</b> exame(s) fora da planilha deixam de ser principais. O cadastro deles não muda.` })) return;
  const { novos, sair } = mudancasPrincipais();
  if (!(novos.length + sair.length)) return desenharResumoPrincipais();
  prImp.gravando = true; desenharResumoPrincipais();
  try {
    await DB.mesclar(CAMINHOS.principais, Object.fromEntries([...novos.map(a => [a.e.id, true]), ...sair.map(e => [e.id, null])]));
    const txt = `${num(novos.length, 0)} incluído(s)${sair.length ? `, ${num(sair.length, 0)} retirado(s)` : ''}`;
    registrar('exames', `Principais exames importados da planilha: ${txt}`, { arquivo: prImp.arquivo });
    fecharGaveta();
    renderTela();
    toast(`Principais exames: ${txt}`);
  } catch (e) {
    console.error(e);
    toast('Erro ao gravar a importação', 'erro');
  } finally { prImp.gravando = false; desenharResumoPrincipais(); }
}
