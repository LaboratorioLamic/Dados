// ═══════════════════════════════════════════════════════════════
// estado.js — Estado em memória sincronizado com o Firebase
// ═══════════════════════════════════════════════════════════════
//
// Caminhos no banco:
//   config/parametros          parâmetros de cálculo
//   config/custosFixos/{id}    custos fixos (Atendimento, Sistemas…)
//   setores/{id}               setores com categoria, ícone, cor, etapas
//   config/principais/{chave}  true = principal exame (maior volume): aba Exames › Principais exames (principais.js)
//   exames/{chave}             exames (chave = mnemônico com / . # $ [ ] codificados)
//   historicoExames/{chave}/{id} alterações de cada exame
//   reagentes/{id}             reagentes e insumos (custo por teste; calId/ctrlId → insumosCQ)
//   consumiveis/{id}           consumíveis: nome e valor por unidade; exames/{chave}/consumiveis/{id} = quantidade usada (consumiveis.js)
//   insumosCQ/{id}             calibradores e controles: tipo 'cal'|'ctrl', preço, níveis, rende (usos por embalagem)
//   apoios/{setorId}/precos/{código|material}  tabela importada do apoio (preço + vigência)
//   catalogo/{chave}           nome, material, prazo, instrução e anexos do exame (+ checklist de publicação)
//   tabelas/{id}               tabelas de preço (exceto Particular): nome, tipo, piso, perfil de custo,
//                              precos/{chave} preço do exame na tabela · sistema/{chave} preço no Unilab
//   laboratorios/{id}          laboratórios apoiados: dados + precos/{chave} valores diferenciados
//   conveniados/{id}           conveniados: dados + tabela base + precos/{chave} valores diferenciados
//   propostas/{id}             alterações de preço enviadas para aprovação
//   config/particular          regras próprias da Particular: piso (margem mínima), margemSugerida (alvo) e faixas
//   config/hierarquia          hierarquia de valor: { definida, ordem: [idTabela…] } (Particular no topo)
//   config/modeloProposta      textos padrão do PDF da proposta para laboratório
//   config/modeloPropostaCli   textos padrão do PDF do orçamento (proposta para cliente)
//   config/modeloPropostaMed   textos padrão do PDF da proposta de desconto ao médico
//   config/modeloPropostaEmp   textos padrão do PDF da proposta à empresa
//   agendados/{alvo}/{exame}   preços aprovados com vigência futura (vigencia.js) · rascVig/{usuario}/{exame} data no rascunho
//   simulacoes/{id}            propostas salvas no simulador; tipo: 'lab' (laboratório), 'cli' (cliente), 'med' (médico), 'emp' (empresa)
//   rascunhos/{alvo}/{usuario}/{chave}  edições ainda não enviadas (-1 = retirar da tabela)
//   l2l/acessos/{id}           login do site L2L: laboratório apoiado (ou 'lamic', interno), sal e hash da senha
//   auth/usuarios/{id}         usuários
//   auth/grupos/{id}           grupos e permissões
//   auth/cargos/{id}           cargos
//   auth/permitirCadastro      cadastro aberto (bool)
//   historico/{id}             registro de alterações

const ESTADO = {
  parametros: null,
  custosFixos: {},
  setores: {},
  exames: {},
  principais: {},
  reagentes: {},
  insumosCQ: {},
  consumiveis: {},
  apoios: {},
  tabelas: {},
  laboratorios: {},
  conveniados: {},
  propostas: {},
  agendados: {},
  simulacoes: {},
  hierarquia: null,
  particular: null,
  modeloProposta: null,
  modeloPropostaCli: null,
  modeloPropostaMed: null,
  modeloPropostaEmp: null,
  catalogo: null,        // carregado sob demanda (textos de instrução são grandes)
  acessosL2L: {},
  usuarios: {},
  grupos: {},
  cargos: {},
  permitirCadastro: true
};

const CAMINHOS = {
  parametros: 'config/parametros',
  custosFixos: 'config/custosFixos',
  setores: 'setores',
  exames: 'exames',
  principais: 'config/principais',
  reagentes: 'reagentes',
  insumosCQ: 'insumosCQ',
  consumiveis: 'consumiveis',
  apoios: 'apoios',
  tabelas: 'tabelas',
  laboratorios: 'laboratorios',
  conveniados: 'conveniados',
  propostas: 'propostas',
  agendados: 'agendados',
  simulacoes: 'simulacoes',
  hierarquia: 'config/hierarquia',
  particular: 'config/particular',
  modeloProposta: 'config/modeloProposta',
  modeloPropostaCli: 'config/modeloPropostaCli',
  modeloPropostaMed: 'config/modeloPropostaMed',
  modeloPropostaEmp: 'config/modeloPropostaEmp',
  acessosL2L: 'l2l/acessos',
  usuarios: 'auth/usuarios',
  grupos: 'auth/grupos',
  cargos: 'auth/cargos',
  permitirCadastro: 'auth/permitirCadastro'
};

const _ouvintes = [];
const aoAtualizar = fn => _ouvintes.push(fn);

// Nós grandes com carimbo em comercial/_versoes (exames ~900 KB, catalogo ~2,5 MB, tabelas,
// laboratorios): ao abrir, usa a cópia guardada no navegador (js/comercial-cache.js) se o
// carimbo que o SERVIDOR devolve agora for igual ao dela. No primeiro carimbo diferente
// (alteração de qualquer usuário, inclusive a própria) passa à escuta normal do nó, que
// segue recebendo só as diferenças até o fim da sessão. Pior caso = custo de antes.
// Sem carimbo, sem IndexedDB ou cópia com mais de 24 h → escuta normal, como sempre.
// Não altera nenhuma gravação.
const _simAtivo = () => typeof SIM !== 'undefined' && !!SIM.ativo;
const _NOS_COM_CACHE = ['exames', 'tabelas', 'laboratorios', 'catalogo'];
function ouvirComCache(caminho, cb) {
  const C = window.ComercialCache;
  if (!C || !C.guardado || !_NOS_COM_CACHE.includes(caminho)) return DB.ouvir(caminho, cb);
  let vivo = false, primeira = true, cancelarVersao = null;
  const irVivo = versao => {
    if (vivo) return;
    vivo = true;
    if (cancelarVersao) { try { cancelarVersao(); } catch (e) {} }
    let guardou = false;
    DB.ouvir(caminho, valor => {
      // versão lida ANTES do nó: o que fica guardado é igual ou mais novo que ela
      if (!guardou && versao != null && valor != null && !_simAtivo()) { guardou = true; C.guardar(caminho, { v: versao, em: Date.now(), dados: valor }); }
      cb(valor);
    });
  };
  cancelarVersao = DB.ouvir(`_versoes/${caminho}`, async versao => {
    if (vivo) return;
    if (!primeira || versao == null) return irVivo(versao);
    primeira = false;
    const c = await C.guardado(caminho);
    if (vivo) return;
    if (c && c.v === versao && Date.now() - c.em < C.VALIDADE) {
      cb(typeof simSobrepor === 'function' && _simAtivo() ? simSobrepor(caminho, c.dados) : c.dados);
    } else irVivo(versao);
  });
}

// Escuta todos os caminhos; resolve quando cada um respondeu ao menos uma vez
function sincronizarEstado() {
  return new Promise(resolve => {
    const faltam = new Set(Object.keys(CAMINHOS));
    Object.entries(CAMINHOS).forEach(([chave, caminho]) => {
      ouvirComCache(caminho, valor => {
        if (chave === 'permitirCadastro') ESTADO[chave] = valor !== false;
        else if (chave === 'parametros') ESTADO[chave] = valor;
        else ESTADO[chave] = valor || {};
        // títulos de tabelas, laboratórios apoiados e conveniados sempre em maiúsculas (inclusive os já gravados)
        if (['tabelas', 'laboratorios', 'conveniados'].includes(chave)) Object.values(ESTADO[chave]).forEach(x => { if (x && typeof x.nome === 'string') x.nome = x.nome.toLocaleUpperCase('pt-BR'); });
        if (chave === 'propostas') Object.values(ESTADO[chave]).forEach(p => { if (p && typeof p.alvoNome === 'string') p.alvoNome = p.alvoNome.toLocaleUpperCase('pt-BR'); });
        if (['exames', 'tabelas', 'laboratorios', 'conveniados', 'agendados'].includes(chave)) sobreporAgendados();   // preço com vigência vencida já vale
        if (faltam.has(chave)) { faltam.delete(chave); if (!faltam.size) resolve(); }
        else _ouvintes.forEach(fn => fn(chave));
      });
    });
  });
}

// Catálogo/instruções: só é baixado quando alguma tela precisa
let _catalogoPromessa = null;
function garantirCatalogo() {
  if (_catalogoPromessa) return _catalogoPromessa;
  _catalogoPromessa = new Promise(resolve => {
    let primeiro = true;
    ouvirComCache('catalogo', v => {
      ESTADO.catalogo = v || {};
      if (primeiro) { primeiro = false; resolve(); }
      else _ouvintes.forEach(fn => fn('catalogo'));
    });
  });
  return _catalogoPromessa;
}

// Grava dados iniciais na primeira execução (banco vazio)
async function semearDados() {
  const tarefas = [];
  if (!ESTADO.parametros) tarefas.push(DB.gravar(CAMINHOS.parametros, PADRAO_PARAMETROS));
  if (!Object.keys(ESTADO.custosFixos).length) {
    const obj = {};
    PADRAO_CUSTOS_FIXOS.forEach(c => { obj[DB.novaChave(CAMINHOS.custosFixos)] = c; });
    tarefas.push(DB.gravar(CAMINHOS.custosFixos, obj));
  }
  if (!Object.keys(ESTADO.setores).length) {
    const obj = {};
    PADRAO_SETORES.forEach(s => {
      obj[DB.novaChave(CAMINHOS.setores)] = { etapas: { coleta: true, triagem: true }, ...s, margemAlvo: s.margemAlvo ?? null };
    });
    tarefas.push(DB.gravar(CAMINHOS.setores, obj));
  }
  if (!Object.keys(ESTADO.grupos).length) {
    const obj = {};
    PADRAO_GRUPOS.forEach(({ chave, ...g }) => { obj[chave] = g; });
    tarefas.push(DB.gravar(CAMINHOS.grupos, obj).then(() => { ESTADO.grupos = { ...obj, ...ESTADO.grupos }; }));
  }
  await Promise.all(tarefas);
  // Setores de apoio anteriores ao campo modeloImportacao: Pardini recebe o modelo 4114
  const semModelo = lista(ESTADO.setores).filter(s => s.categoria === 'apoio' && s.modeloImportacao === undefined);
  if (semModelo.length) await DB.mesclar(CAMINHOS.setores, Object.fromEntries(semModelo.map(s => [`${s.id}/modeloImportacao`, /PARDINI/i.test(s.nome) ? 'pardini4114' : ''])));
  // Nenhum grupo marcado como padrão para novos usuários: volta ao Visualizador (ou ao mais restrito)
  if (Object.keys(ESTADO.grupos).length && !lista(ESTADO.grupos).some(g => g.padrao)) {
    const g = grupoPadrao();
    if (g) await DB.gravar(`${CAMINHOS.grupos}/${g.id}/padrao`, true);
  }
  // Tabelas de preço: o perfil de custo usa os ids dos custos fixos
  if (!Object.keys(ESTADO.tabelas).length) {
    const fixos = lista(await DB.ler(CAMINHOS.custosFixos)), obj = {};
    PADRAO_TABELAS.forEach(({ perfilPorNome, ...t }) => {
      const perfil = {};
      Object.entries(perfilPorNome || {}).forEach(([nome, v]) => { const f = fixos.find(x => x.nome === nome); if (f) perfil[f.id] = v; });
      obj[DB.novaChave(CAMINHOS.tabelas)] = { ...t, ativa: true, perfil: Object.keys(perfil).length ? perfil : null };
    });
    await DB.gravar(CAMINHOS.tabelas, obj);
  }
}

// Registro de alterações
function registrar(entidade, descricao, detalhes = {}) {
  const u = usuarioAtual();
  return DB.gravar(`historico/${DB.novaChave('historico')}`, {
    entidade, descricao, detalhes,
    usuario: u ? u.nome : '—', usuarioId: u ? u.id : null,
    em: DB.agora()
  });
}

const parametro = chave => (ESTADO.parametros || PADRAO_PARAMETROS)[chave];
