/* Dados LAMIC — Administração › Backups (só o grupo Administradores).
 * Cada módulo reúne nós do Realtime Database. Recuperar usa um único PATCH atômico: ou grava tudo, ou nada.
 * Ao criar um nó raiz novo nas regras do banco, inclua-o em MODULOS.
 *   por: 'filho' → grava filho a filho (as regras não deixam gravar o nó inteiro)
 *   soBaixar     → nunca é recuperado
 */
(() => {
  'use strict';
  const FORMATO = 'lamic-backup', VERSAO = 1;
  const RH = ['rh_acesso', 'rh_usuarios', 'rh_grupos', 'rh_funcionarios', 'rh_cargos', 'rh_unidades', 'rh_beneficios', 'rh_ausencias',
    'rh_ausencias_parciais', 'rh_asos', 'rh_cats', 'rh_demissoes', 'rh_treinamentos', 'rh_promocoes', 'rh_transferencias', 'rh_disciplinares',
    'rh_folha', 'rh_banco_horas', 'rh_banco_horas_quitacoes', 'rh_banco_horas_fechamentos', 'rh_extra_banco', 'rh_liberacoes', 'rh_decimos',
    'rh_parametros', 'rh_imagens', 'rh_receitas'];
  const MODULOS = [
    { id: 'contas', nome: 'Usuários do portal', icone: 'fas fa-users', nos: ['meta', 'usuarios', 'privado', 'convites', 'logins', 'uids', 'cpfs'],
      nota: 'Senhas ficam no Firebase Auth e não entram no arquivo. Ao recuperar, seu usuário, as credenciais atuais e as contas criadas depois são mantidos.' },
    { id: 'portal', nome: 'Portal: grupos, módulos e links', icone: 'fas fa-table-cells-large', nos: ['grupos', 'modulos', 'acesso_links', 'banners'], por: { grupos: 'filho' } },
    { id: 'avisos', nome: 'Avisos e leituras', icone: 'fas fa-bell', nos: ['avisos', 'leituras'], por: { leituras: 'filho' } },
    { id: 'feriados', nome: 'Feriados', icone: 'fas fa-calendar-xmark', nos: ['feriados'] },
    { id: 'docs', nome: 'Documentos (POPs, protocolos, termos)', icone: 'fas fa-folder-open', nos: ['docs'] },
    { id: 'rh', nome: 'RH LAMIC', icone: 'fas fa-id-badge', nos: RH },
    { id: 'unilamic', nome: 'UniLAMIC (treinamentos)', icone: 'fas fa-graduation-cap', nos: ['uniadmin'] },
    { id: 'auditoria', nome: 'Gestão Operacional', icone: 'fas fa-clipboard-check', nos: ['auditoria'] },
    { id: 'agenda', nome: 'Agenda de exames', icone: 'fas fa-calendar-check', nos: ['agenda'], por: { agenda: 'filho' } },
    { id: 'vacinas', nome: 'LAMIC Vacinas', icone: 'fas fa-syringe', nos: ['vacinas'] },
    { id: 'comercial', nome: 'Comercial (propostas, tabelas, L2L)', icone: 'fas fa-hand-holding-dollar', nos: ['comercial', 'comercial_acesso'] },
    { id: 'convenios', nome: 'Convênios e glosas', icone: 'fas fa-file-invoice-dollar', nos: ['convenios'] },
    { id: 'manutencao', nome: 'Manutenção', icone: 'fas fa-screwdriver-wrench', nos: ['manutencao'] },
    { id: 'temperatura', nome: 'Temperatura', icone: 'fas fa-temperature-half', nos: ['temperatura'] },
    { id: 'canal', nome: 'Canal do Cliente', icone: 'fas fa-headset', nos: ['canal_cliente'] },
    { id: 'propagandismo', nome: 'Propagandismo', icone: 'fas fa-bullhorn', nos: ['propagandismo'] },
    { id: 'log', nome: 'Log de auditoria do portal', icone: 'fas fa-clipboard-list', nos: ['auditoria_log'], soBaixar: true, nota: 'Somente download: o log não pode ser alterado.' },
  ];
  const ehObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const tem = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k);

  // ---- montagem da gravação (funções puras) ----
  function planoContas(b, atual, eu) {
    const up = {};
    let conflitos = 0;
    Object.entries(b.usuarios || {}).forEach(([login, u]) => {
      if (login === eu) return;
      const cpfB = b.privado?.[login]?.cpf, donoB = cpfB && atual.cpfs?.[cpfB];
      // login renomeado depois do backup: a pessoa já tem outra conta, não recria a antiga
      if (donoB && donoB !== login && !atual.logins?.[login]) { conflitos++; return; }
      up[`usuarios/${login}`] = u;
      const lg = b.logins?.[login];
      if (!atual.logins?.[login] && lg) {
        up[`logins/${login}`] = lg;
        if (lg.uid) up[`uids/${lg.uid}`] = login;
      }
      const p = b.privado?.[login];
      if (!p) return;
      const antes = atual.privado?.[login], cpf = p.cpf;
      const dono = cpf && atual.cpfs?.[cpf];
      if (dono && dono !== login) {            // CPF hoje é de outra conta: mantém o cadastro atual
        conflitos++;
        if (!antes) { const { cpf: _, ...resto } = p; if (Object.keys(resto).length) up[`privado/${login}`] = resto; }
        return;
      }
      up[`privado/${login}`] = p;
      if (cpf && cpf !== '00000000000') up[`cpfs/${cpf}`] = login;
      if (antes?.cpf && antes.cpf !== cpf && atual.cpfs?.[antes.cpf] === login) up[`cpfs/${antes.cpf}`] = null;
    });
    Object.entries(b.convites || {}).forEach(([login, c]) => {
      if (!atual.logins?.[login]?.uid && !b.logins?.[login]?.uid) up[`convites/${login}`] = c;
    });
    return { up, conflitos };
  }

  function planoModulo(mod, dados, atual, eu) {
    if (mod.soBaixar) return { up: {}, conflitos: 0 };
    if (mod.id === 'contas') return planoContas(dados, atual, eu);
    const up = {};
    mod.nos.filter((no) => tem(dados, no)).forEach((no) => {
      if (mod.por?.[no] !== 'filho') { up[no] = dados[no]; return; }
      new Set([...Object.keys(dados[no] || {}), ...Object.keys(atual[no] || {})]).forEach((k) => {
        if (no === 'grupos' && k === 'admin') return;   // grupo do sistema: imutável
        up[`${no}/${k}`] = dados[no]?.[k] ?? null;
      });
    });
    return { up, conflitos: 0 };
  }

  function validarArquivo(j, projeto) {
    if (!ehObj(j) || j.formato !== FORMATO || !ehObj(j.modulos)) throw new Error('Este arquivo não é um backup do portal.');
    if (j.versao !== VERSAO) throw new Error('Versão de backup não suportada.');
    if (j.projeto !== projeto) throw new Error('Este backup é de outro banco de dados.');
    const mods = MODULOS.filter((m) => tem(j.modulos, m.id) && !m.soBaixar);
    mods.forEach((m) => {
      const d = j.modulos[m.id];
      if (!ehObj(d) || !m.nos.some((n) => tem(d, n))) throw new Error(`Arquivo incompleto: ${m.nome}.`);
      const estranho = Object.keys(d).find((n) => !m.nos.includes(n));
      if (estranho) throw new Error(`Nó desconhecido em ${m.nome}: ${estranho}`);
      if (m.id === 'contas' && !(ehObj(d.usuarios) && ehObj(d.logins))) throw new Error('Backup de usuários incompleto.');
    });
    if (!mods.length) throw new Error('O arquivo não tem módulo que possa ser recuperado.');
    return mods;
  }

  // ---- lista de usuários: exportar e importar, inclusive em outro banco (outro projeto Firebase) ----
  // Senhas ficam no Firebase Auth e não podem ser lidas pelo navegador: quem ganha conta na importação
  // recebe a senha provisória digitada pelo administrador, com troca (e CPF, se faltar) no primeiro acesso.
  const FORMATO_USR = 'lamic-usuarios', VERSAO_USR = 1, LOGIN_OK = /^[a-z0-9]{1,14}$/, CPF_ENT = '00000000000';

  // Aceita o arquivo da lista de usuários ou um backup do módulo "Usuários do portal" (de qualquer banco).
  function lerListaUsuarios(j) {
    let contas, grupos;
    if (ehObj(j) && j.formato === FORMATO_USR) {
      if (j.versao !== VERSAO_USR) throw new Error('Versão da lista de usuários não suportada.');
      ({ contas, grupos } = j);
    } else if (ehObj(j) && j.formato === FORMATO && ehObj(j.modulos)) {
      contas = j.modulos.contas; grupos = j.modulos.portal?.grupos;
    } else throw new Error('Este arquivo não é uma lista de usuários nem um backup do portal.');
    if (!ehObj(contas) || !ehObj(contas.usuarios) || !ehObj(contas.logins)) throw new Error('O arquivo não tem a lista de usuários.');
    return {
      projeto: String(j.projeto || ''), gerado_em: j.gerado_em, por: j.por,
      usuarios: contas.usuarios, logins: contas.logins, privado: ehObj(contas.privado) ? contas.privado : {},
      convites: {}, grupos: ehObj(grupos) ? grupos : {},
    };
  }

  // Função pura: o que fazer com cada usuário do arquivo, comparado com o banco atual.
  //   criar   → conta nova no Auth; perfil e CPF do arquivo entram só se ainda não existirem aqui
  //   recriar → o cadastro já está aqui, mas com o UID do banco de origem (dados importados de outro
  //             projeto): cria a conta de acesso neste Auth e troca o UID
  //   ja      → já tem acesso neste banco: nada muda
  //   ignorar → cadastro inválido, ou inativo quando inativos não entram
  // Nunca sobrescreve perfil, CPF ou grupo que já existam no banco atual.
  //   authNaoMigrado: o administrador confirmou que as contas do Auth NÃO vieram junto. Sem isso, UID igual ao do
  //   arquivo pode ser Auth migrado (firebase auth:import preserva UIDs): "recriar" trocaria contas que funcionam
  //   (com a senha real) por senha provisória, então o usuário fica como "já tem acesso".
  function planoUsuarios(b, atual, gruposAtuais, { eu, outroProjeto, inativos, authNaoMigrado }) {
    const gruposNovos = {};
    Object.entries(b.grupos || {}).forEach(([id, g]) => {
      if (id !== 'admin' && ehObj(g) && typeof g.nome === 'string' && !tem(gruposAtuais, id)) gruposNovos[id] = g;
    });
    const existeGrupo = (id) => !!id && (tem(gruposAtuais, id) || tem(gruposNovos, id));
    const donoCpf = new Map(Object.entries(atual.cpfs || {}));
    const itens = Object.entries(b.usuarios).map(([login, u]) => {
      const nome = String(u?.nome || '').trim();
      const it = { login, nome: nome || login, ativo: !!u?.ativo, acao: 'ignorar', obs: [] };
      if (!LOGIN_OK.test(login) || !ehObj(u) || !nome) { it.obs.push('cadastro inválido no arquivo'); return it; }
      if (login === eu) { it.acao = 'ja'; it.obs.push('é você'); return it; }
      const lgAtual = atual.logins?.[login], lgArq = b.logins?.[login];
      const uidDeOrigem = outroProjeto && !!lgAtual?.uid && lgAtual.uid === lgArq?.uid;
      if (lgAtual?.uid && !uidDeOrigem) { it.acao = 'ja'; it.obs.push('já tem acesso neste banco'); return it; }
      if (uidDeOrigem && !authNaoMigrado) {
        it.acao = 'ja'; it.obs.push('conta de outro banco: marque a opção abaixo se as contas de acesso (Auth) não foram migradas'); return it;
      }
      if (!it.ativo && !inativos) { it.obs.push('inativo'); return it; }
      it.acao = uidDeOrigem ? 'recriar' : 'criar';
      it.vBase = lgAtual ? (Number(lgAtual.v) || 0) + 1 : 0;
      it.uidAntigo = String(lgArq?.uid || '');
      it.uidSoltar = uidDeOrigem ? lgAtual.uid : '';
      it.convite = tem(atual.convites, login);
      if (!atual.usuarios?.[login]) {
        let grupo = String(u.grupo || '');
        if (!existeGrupo(grupo)) { it.obs.push(`grupo "${grupo || '—'}" não existe aqui: entra em Colaboradores`); grupo = 'colab'; }
        it.perfil = { ...u, nome, grupo, ativo: !!u.ativo };
        // regras: cargo e unidade são texto; unidadeId texto de até 64 (valor de outro formato recusaria o PATCH inteiro)
        ['cargo', 'unidade', 'unidadeId'].forEach((k) => {
          if (it.perfil[k] == null) { delete it.perfil[k]; return; }
          if (typeof it.perfil[k] !== 'string') it.perfil[k] = String(it.perfil[k]);
        });
        if (it.perfil.unidadeId != null && it.perfil.unidadeId.length > 64) { delete it.perfil.unidadeId; it.obs.push('unidade do arquivo inválida: não copiada'); }
      }
      const p = b.privado?.[login];
      if (ehObj(p) && !atual.privado?.[login]) {
        const { cpf: cpfBruto, ...resto } = p;
        // regra privado/$login/cpf: texto de 11 dígitos (vazio, número ou outro formato recusaria o PATCH inteiro)
        const cpf = typeof cpfBruto === 'string' && /^\d{11}$/.test(cpfBruto) ? cpfBruto : '';
        const dono = cpf && cpf !== CPF_ENT ? donoCpf.get(cpf) : null;
        const semCpf = () => { if (Object.keys(resto).length) it.privado = resto; };
        if (!cpf) { if (cpfBruto != null) it.obs.push('CPF inválido no arquivo: será pedido no 1º acesso'); semCpf(); }
        else if (dono && dono !== login) { it.obs.push(`CPF já pertence a @${dono}: não copiado`); semCpf(); }
        else {
          it.privado = { ...resto, cpf };
          if (cpf !== CPF_ENT) { it.cpf = cpf; donoCpf.set(cpf, login); }
        }
      }
      return it;
    });
    itens.sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
    return { itens, gruposNovos };
  }

  // Gravação de um usuário (multi-caminho, atômica) depois que a conta do Auth existe.
  function gravacaoUsuario(it, v, uid) {
    const up = { [`logins/${it.login}`]: { v, uid, trocar: true }, [`uids/${uid}`]: it.login };
    if (it.uidSoltar && it.uidSoltar !== uid) up[`uids/${it.uidSoltar}`] = null;
    if (it.perfil) up[`usuarios/${it.login}`] = it.perfil;
    if (it.privado) up[`privado/${it.login}`] = it.privado;
    if (it.cpf) up[`cpfs/${it.cpf}`] = it.login;
    if (it.convite) up[`convites/${it.login}`] = null;
    return up;
  }

  // Cria a conta de um item do plano e grava o vínculo. dep: { criarComVersao, gravar(up), ler(caminho), espera(ms) }.
  // Devolve { uid, v } ou lança o erro (err.parar = interromper o laço; err.contaMantida = conta do Auth não apagada).
  // O plano foi montado quando o arquivo foi aberto. Antes de criar a conta, confere no banco o que pode ter
  // mudado desde então (outro administrador criou o acesso, o perfil, o CPF): nunca sobrescreve o que é mais novo.
  async function conferirAtual(it, lerBanco, espera) {
    const ler = (c) => Promise.race([lerBanco(c), espera(8000).then(() => { throw new Error('o banco não respondeu: nada foi criado para este usuário'); })]);
    const lg = await ler(`logins/${it.login}`);
    if ((lg?.uid || '') !== (it.uidSoltar || '')) {
      const e = new Error('o acesso deste usuário mudou depois que o arquivo foi aberto: abra a importação de novo'); e.mudou = true; throw e;
    }
    const x = { ...it };
    if (lg) x.vBase = Math.max(Number(x.vBase) || 0, (Number(lg.v) || 0) + 1);
    if (x.perfil && (await ler(`usuarios/${it.login}`)) != null) delete x.perfil;
    if (x.privado && (await ler(`privado/${it.login}`)) != null) { delete x.privado; delete x.cpf; }
    if (x.cpf) {
      const dono = await ler(`cpfs/${x.cpf}`);
      if (dono != null && dono !== it.login) {
        delete x.cpf;
        const { cpf, ...resto } = x.privado || {};
        if (Object.keys(resto).length) x.privado = resto; else delete x.privado;
      }
    }
    return x;
  }

  async function importarUsuario(itPlano, senha, dep) {
    let nova = null;
    try {
      const it = await conferirAtual(itPlano, dep.ler, dep.espera);
      const r = await dep.criarComVersao(it.login, it.vBase, senha);
      nova = r.conta;
      try { await dep.gravar(gravacaoUsuario(it, r.v, nova.uid)); }
      catch (e) {
        // TypeError do fetch = resposta perdida: o PATCH pode ter sido aplicado. Apagar a conta deixaria
        // logins/{login} apontando para um UID inexistente; confere antes e, na dúvida, mantém a conta
        // (sem vínculo ela não dá acesso a nada; a próxima importação usa a versão seguinte do e-mail).
        if (!(e instanceof TypeError)) throw e;
        let lg = null;
        try { lg = await Promise.race([dep.ler(`logins/${it.login}`), dep.espera(8000).then(() => { throw new Error('sem resposta'); })]); }
        catch { lg = null; }
        if (lg?.uid !== nova.uid) {
          const c = nova; nova = null;
          await c.fechar();
          e.parar = true; e.contaMantida = true;
          throw e;
        }
      }
      const c = nova; nova = null;
      await c.fechar();   // antes do próximo createUser no app secundário
      return { uid: c.uid, v: r.v };
    } catch (err) {
      if (nova) { try { await nova.descartar(); } catch {} }
      // limite de criação de contas ou sem rede: os próximos falhariam igual (recusa das regras: conta o laço)
      if (err instanceof TypeError || ['auth/too-many-requests', 'auth/quota-exceeded', 'auth/network-request-failed'].includes(err?.code)) err.parar = true;
      throw err;
    }
  }

  const contar = (v) => (v && typeof v === 'object' ? Object.values(v).filter((x) => x != null).length : v == null ? 0 : 1);
  const resumo = (mod, d) => mod.nos.reduce((n, no) => n + contar(d?.[no]), 0);

  // ---- tela ----
  let ocupado = false;   // vale mesmo se a aba for redesenhada durante uma operação
  async function tela(el, ctx) {
    const { S, cfg, $, $$, esc, ler, auditar, toast, traduz, dataBR, fecharModulosOcultos, criarContaAuth, senhaForte, regrasSenha } = ctx;
    const base = cfg.firebase.databaseURL.replace(/\/$/, '');

    async function rest(caminho, opc = {}) {
      const token = await S.auth.currentUser.getIdToken();
      const r = await fetch(`${base}/${caminho}.json?${opc.method ? 'print=silent&' : ''}auth=${encodeURIComponent(token)}`, { cache: 'no-store', ...opc });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        const negado = r.status === 401 || r.status === 403 || /permission denied/i.test(j.error || '');
        const e = new Error(negado ? 'O banco recusou a operação. Confira se as regras atualizadas (firebase/database.rules.json) foram publicadas.' : j.error || `Erro ${r.status} no banco.`);
        e.negado = negado;
        throw e;
      }
      return r.status === 204 ? null : r.json();
    }

    // logins, uids e cpfs só podem ser lidos chave a chave
    const porChave = async (no, chaves) => {
      const out = {}, ks = [...new Set(chaves)].filter(Boolean);
      for (let i = 0; i < ks.length; i += 50) {
        const parte = ks.slice(i, i + 50);
        (await Promise.all(parte.map((k) => ler(`${no}/${k}`)))).forEach((v, n) => { if (v != null) out[parte[n]] = v; });
      }
      return out;
    };
    async function coletar(mod, extra = null) {
      if (mod.id !== 'contas') {
        const d = {};
        for (const no of mod.nos) d[no] = await rest(no);
        return d;
      }
      const [meta, usuarios, privado, convites] = await Promise.all(['meta', 'usuarios', 'privado', 'convites'].map((n) => rest(n)));
      const ks = (o) => Object.keys(o || {});
      const cpfsDe = (o) => Object.values(o || {}).map((p) => p?.cpf).filter((c) => /^\d{11}$/.test(c || '') && c !== '00000000000');
      const logins = await porChave('logins', [...ks(usuarios), ...ks(privado), ...ks(convites), ...ks(extra?.usuarios), ...ks(extra?.convites)]);
      const uids = await porChave('uids', Object.values(logins).map((l) => l.uid));
      const cpfs = await porChave('cpfs', [...cpfsDe(privado), ...cpfsDe(extra?.privado)]);
      return { meta, usuarios, privado, convites, logins, uids, cpfs };
    }

    const carimbo = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-'); };
    function baixarArquivo(obj, nome) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }));
      a.download = nome;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
    function salvar(modulos, rotulo) {
      baixarArquivo({ formato: FORMATO, versao: VERSAO, projeto: cfg.firebase.projectId, gerado_em: Date.now(), por: S.me.login, modulos }, `backup_lamic_${rotulo}_${carimbo()}.json`);
    }
    const st = (t, erro = false, id = '#bk-st') => { const s = $(id, el); if (s) { s.textContent = t; s.style.color = erro ? 'var(--erro)' : ''; } };
    const stU = (t, erro = false) => st(t, erro, '#usr-st');
    const prender = (e) => { e.preventDefault(); e.returnValue = ''; };
    const travar = (v) => {
      ocupado = v; $$('button', el).forEach((b) => { b.disabled = v; });
      window[v ? 'addEventListener' : 'removeEventListener']('beforeunload', prender);
    };

    const espera = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
    async function baixar(mods) {
      if (ocupado) return;
      travar(true);
      const feitos = [];
      try {
        // um arquivo por módulo; a pausa evita que o navegador descarte downloads seguidos
        for (const [i, m] of mods.entries()) {
          st(`Baixando ${m.nome} (${i + 1}/${mods.length})…`);
          salvar({ [m.id]: await coletar(m) }, m.id);
          feitos.push(m.id);
          await espera(500);
        }
        st('Backup baixado, um arquivo por módulo. Guarde em local seguro: contém dados pessoais.');
      } catch (e) { console.error(e); st(`Backup interrompido (${feitos.length} de ${mods.length} módulos baixados): ${traduz(e)}`, true); }
      finally { if (feitos.length) auditar('backup_baixado', feitos.join(', ')); travar(false); }
    }

    function escolher(restrito) {
      if (ocupado) return;
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = '.json,application/json';
      inp.onchange = async () => {
        const f = inp.files?.[0]; if (!f) return;
        try {
          let j;
          try { j = JSON.parse(await f.text()); } catch { throw new Error('Arquivo JSON inválido.'); }
          let mods = validarArquivo(j, cfg.firebase.projectId);
          if (restrito) {
            mods = mods.filter((m) => m.id === restrito.id);
            if (!mods.length) throw new Error(`O arquivo não contém ${restrito.nome}.`);
          }
          st('');
          confirmar(f.name, j, mods);
        } catch (e) { st(traduz(e), true); toast(traduz(e)); }
      };
      inp.click();
    }

    function confirmar(arquivo, j, mods) {
      const m = document.createElement('div');
      m.className = 'modal conf-modal';
      m.innerHTML = `<form class="conf-box risco bk-conf" role="alertdialog" aria-modal="true" aria-labelledby="bk-t">
        <div class="conf-ic"><i class="fas fa-clock-rotate-left"></i></div>
        <h2 id="bk-t">Recuperar backup?</h2>
        <p><b>${esc(arquivo)}</b><br>Gerado em ${esc(dataBR(j.gerado_em))} por ${esc(j.por || '—')}</p>
        <div class="bk-mods">${mods.map((x) => {
          const n = resumo(x, j.modulos[x.id]);
          return `<label><input type="checkbox" value="${x.id}" ${mods.length === 1 ? 'checked' : ''}>
            <i class="${x.icone}"></i><span>${esc(x.nome)}</span><small ${n ? '' : 'class="bk-vazio"'}>${n ? `${n} itens` : 'vazio: apaga os dados atuais'}</small></label>`;
        }).join('')}</div>
        <div class="conf-alerta"><i class="fas fa-triangle-exclamation"></i> Os dados atuais serão substituídos pelos do arquivo.</div>
        <p class="bk-dica">Feche os módulos em outros computadores. Uma cópia dos dados atuais será baixada antes.</p>
        <label class="bk-sim">Digite <b>SIM</b> para confirmar<input autocomplete="off" spellcheck="false" maxlength="3" placeholder="SIM"></label>
        <p class="bk-mst" role="status"></p>
        <div class="conf-acoes"><button type="button" class="btn ghost" data-n>Cancelar</button>
          <button class="btn perigo" data-s disabled><i class="fas fa-clock-rotate-left"></i> Recuperar</button></div></form>`;
      const inp = $('.bk-sim input', m), bt = $('[data-s]', m), cancelar = $('[data-n]', m), msg = $('.bk-mst', m);
      const caixas = $$('.bk-mods input', m);
      const marcados = () => mods.filter((x) => caixas.some((c) => c.value === x.id && c.checked));
      const pronto = () => inp.value.trim() === 'SIM' && marcados().length > 0;
      const avaliar = () => { bt.disabled = ocupado || !pronto(); };
      const fechar = () => { if (ocupado) return; document.removeEventListener('keydown', tecla); m.remove(); };
      const tecla = (e) => { if (e.key === 'Escape') fechar(); };
      inp.oninput = () => { inp.value = inp.value.toUpperCase(); avaliar(); };
      caixas.forEach((c) => { c.onchange = avaliar; });
      m.onclick = (e) => { if (e.target === m) fechar(); };
      cancelar.onclick = fechar;
      document.addEventListener('keydown', tecla);
      $('form', m).onsubmit = async (e) => {
        e.preventDefault();
        if (ocupado || !pronto()) return;
        const alvo = marcados();
        travar(true); avaliar();
        cancelar.disabled = inp.disabled = true;
        caixas.forEach((c) => { c.disabled = true; });
        msg.style.color = '';
        let enviando = false;
        try {
          fecharModulosOcultos();   // módulos abertos em segundo plano não regravam dados antigos
          const atual = {}, up = {};
          let conflitos = 0;
          for (const x of alvo) {
            msg.textContent = `Copiando dados atuais: ${x.nome}…`;
            atual[x.id] = await coletar(x, j.modulos[x.id]);
            const p = planoModulo(x, j.modulos[x.id], atual[x.id], S.me.login);
            Object.assign(up, p.up); conflitos += p.conflitos;
          }
          if (!Object.keys(up).length) throw new Error('Nada a recuperar neste arquivo.');
          for (const x of alvo) { salvar({ [x.id]: atual[x.id] }, `antes-da-recuperacao_${x.id}`); await espera(500); }
          msg.textContent = 'Gravando no banco… não feche esta janela.';
          enviando = true;
          await rest('', { method: 'PATCH', body: JSON.stringify(up) });
          await auditar('backup_recuperado', `${alvo.map((x) => x.id).join(', ')} (${arquivo})`);
          travar(false);
          msg.textContent = `Recuperado.${conflitos ? ` ${conflitos} usuário(s) com CPF em uso por outra conta ficaram como estão hoje (CPF não alterado ou conta antiga não recriada).` : ''}`;
          msg.style.color = 'var(--ok)';
          bt.remove(); cancelar.disabled = false; cancelar.textContent = 'Recarregar portal';
          document.removeEventListener('keydown', tecla);
          m.onclick = null;
          cancelar.onclick = () => location.reload();
        } catch (err) {
          console.error(err);
          const rede = enviando && err instanceof TypeError;
          msg.textContent = rede ? 'A conexão caiu durante a gravação: ela pode ter sido concluída ou não. Confira os dados e, se preciso, repita.' : `Nada foi alterado. ${traduz(err)}`;
          msg.style.color = 'var(--erro)';
          travar(false);
          cancelar.disabled = inp.disabled = false;
          caixas.forEach((c) => { c.disabled = false; });
          avaliar();
        }
      };
      document.body.appendChild(m);
      inp.focus();
    }

    // ---- lista de usuários ----
    const souAdmin = () => S.me?.grupo === 'admin';
    const MOD_CONTAS = MODULOS.find((x) => x.id === 'contas');

    async function exportarUsuarios() {
      if (ocupado || !souAdmin()) return;
      travar(true);
      try {
        stU('Exportando lista de usuários…');
        const contas = await coletar(MOD_CONTAS);
        const grupos = (await rest('grupos')) || {};
        baixarArquivo({ formato: FORMATO_USR, versao: VERSAO_USR, projeto: cfg.firebase.projectId, gerado_em: Date.now(), por: S.me.login, contas, grupos },
          `usuarios_lamic_${carimbo()}.json`);
        const n = contar(contas.usuarios);
        auditar('usuarios_exportados', `${n} usuário(s)`);
        stU(`Lista exportada: ${n} usuário(s) e ${contar(grupos)} grupo(s). Guarde em local seguro: contém CPFs.`);
      } catch (e) { console.error(e); stU(`Exportação interrompida: ${traduz(e)}`, true); }
      finally { travar(false); }
    }

    function escolherListaUsuarios() {
      if (ocupado || !souAdmin()) return;
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = '.json,application/json';
      inp.onchange = async () => {
        const f = inp.files?.[0]; if (!f) return;
        travar(true);
        try {
          let j;
          try { j = JSON.parse(await f.text()); } catch { throw new Error('Arquivo JSON inválido.'); }
          const b = lerListaUsuarios(j);
          stU('Comparando com o banco atual…');
          const atual = await coletar(MOD_CONTAS, b);
          const gruposAtuais = (await rest('grupos')) || {};
          stU('');
          travar(false);
          confirmarImportacao(f.name, b, atual, gruposAtuais);
        } catch (e) { console.error(e); travar(false); stU(traduz(e), true); toast(traduz(e)); }
      };
      inp.click();
    }

    async function criarComVersao(login, v0, senha) {
      // e-mail login.v já usado no Auth (conta antiga sem vínculo no banco): tenta a versão seguinte
      for (let v = v0; v < v0 + 6; v++) {
        try { return { v, conta: await criarContaAuth(login, v, senha) }; }
        catch (e) { if (e?.code !== 'auth/email-already-in-use') throw e; }
      }
      throw new Error('o e-mail de acesso já existe no Firebase Auth em várias versões');
    }

    function confirmarImportacao(arquivo, b, atual, gruposAtuais) {
      const projeto = cfg.firebase.projectId;
      const outroProjeto = !!b.projeto && b.projeto !== projeto;
      const nInativos = Object.values(b.usuarios).filter((u) => ehObj(u) && !u.ativo).length;
      const ROT = { criar: 'Criar acesso', recriar: 'Recriar acesso', ja: 'Já tem acesso', ignorar: 'Ignorado' };
      let plano = null, rodando = false, terminou = false;

      const m = document.createElement('div');
      m.className = 'modal';
      m.innerHTML = `<form class="modal-box largo" autocomplete="off">
        <h2>Importar lista de usuários</h2>
        <p class="sub" style="margin-bottom:8px"><b>${esc(arquivo)}</b> · gerado em ${esc(dataBR(b.gerado_em))} por ${esc(b.por || '—')}<br>
          Banco de origem: <b>${esc(b.projeto || 'não informado')}</b>${outroProjeto ? ' <span style="color:var(--erro)">(outro banco de dados)</span>' : ' (este banco)'}</p>
        <p data-resumo style="font-size:13.5px;margin-bottom:8px"></p>
        ${outroProjeto ? `<label style="display:flex;gap:8px;align-items:center;font-size:13.5px;margin-bottom:8px"><input type="checkbox" data-semauth> As contas de acesso (Firebase Auth) <b>não</b> foram migradas para este banco: recriar o acesso de quem veio com o UID do banco de origem</label>` : ''}
        ${nInativos ? `<label style="display:flex;gap:8px;align-items:center;font-size:13.5px;margin-bottom:8px"><input type="checkbox" data-inativos checked> Incluir usuários inativos (${nInativos}): ganham conta, mas continuam inativos</label>` : ''}
        <div class="scroll-x" style="max-height:42vh;overflow:auto"><table class="tabela"><thead><tr><th>Nome</th><th>Login</th><th>Ação</th><th>Obs.</th></tr></thead><tbody data-linhas></tbody></table></div>
        <label class="field" style="margin-top:14px"><span>Senha provisória das contas criadas</span>
          <input data-senha type="text" spellcheck="false" autocomplete="off" placeholder="Ex.: Lamic2026"></label>
        <small style="display:block;color:var(--txt-2);font-size:12.5px">${esc(regrasSenha.join(' · '))}. Cada pessoa troca a senha (e informa o CPF, se faltar) no primeiro acesso.</small>
        <p style="font-size:12.5px;color:var(--txt-2);margin-top:8px">Perfis, CPFs e grupos que já existem neste banco não são alterados. Uma cópia dos usuários atuais é baixada antes. ${outroProjeto ? 'No fim é baixado o mapa de UIDs (antigo → novo), para corrigir dados guardados por UID.' : ''}</p>
        <label class="bk-sim">Digite <b>SIM</b> para confirmar<input data-sim autocomplete="off" spellcheck="false" maxlength="3" placeholder="SIM"></label>
        <p data-st role="status" style="font-size:13px;margin-top:10px;white-space:pre-line"></p>
        <div class="modal-acoes"><button type="button" class="btn ghost" data-x>Fechar</button><button class="btn turq" data-ok disabled></button></div></form>`;
      const q = (s) => $(s, m);
      const ok = q('[data-ok]'), fechar = q('[data-x]'), senha = q('[data-senha]'), sim = q('[data-sim]'), msg = q('[data-st]'), chkIn = q('[data-inativos]'), chkSemAuth = q('[data-semauth]');
      const pend = () => plano.itens.filter((x) => x.acao === 'criar' || x.acao === 'recriar');
      const conta = (a) => plano.itens.filter((x) => x.acao === a).length;
      const pronto = () => !rodando && !terminou && pend().length > 0 && senhaForte(senha.value) && sim.value.trim() === 'SIM';
      const avaliar = () => { ok.disabled = !pronto(); };

      function desenhar() {
        plano = planoUsuarios(b, atual, gruposAtuais, { eu: S.me.login, outroProjeto, inativos: chkIn ? chkIn.checked : true, authNaoMigrado: !!chkSemAuth?.checked });
        const nG = Object.keys(plano.gruposNovos).length;
        q('[data-resumo]').innerHTML = `Criar acesso: <b>${conta('criar')}</b> · Recriar acesso: <b>${conta('recriar')}</b> · Já têm acesso: <b>${conta('ja')}</b> · Ignorados: <b>${conta('ignorar')}</b>${nG ? ` · Grupos novos: <b>${nG}</b>` : ''}`;
        q('[data-linhas]').innerHTML = plano.itens.map((x) => `<tr><td>${esc(x.nome)}${x.ativo ? '' : ' <small>(inativo)</small>'}</td><td>@${esc(x.login)}</td><td>${ROT[x.acao]}</td><td><small>${esc(x.obs.join('; '))}</small></td></tr>`).join('')
          || '<tr><td colspan="4">O arquivo não tem usuários.</td></tr>';
        const n = pend().length;
        ok.innerHTML = `<i class="fas fa-file-import"></i> ${n ? `Importar ${n}` : 'Nada a importar'}`;
        avaliar();
      }
      const sair = () => { if (rodando) return; document.removeEventListener('keydown', tecla); m.remove(); if (terminou) tela(el, ctx); };
      const tecla = (e) => { if (e.key === 'Escape') sair(); };
      document.addEventListener('keydown', tecla);
      fechar.onclick = sair;
      m.addEventListener('click', (e) => { if (e.target === m) sair(); });
      senha.oninput = avaliar;
      sim.oninput = () => { sim.value = sim.value.toUpperCase(); avaliar(); };
      if (chkIn) chkIn.onchange = desenhar;
      if (chkSemAuth) chkSemAuth.onchange = desenhar;

      q('form').onsubmit = async (e) => {
        e.preventDefault();
        if (!pronto() || ocupado || !souAdmin()) return;
        const lista = pend(), senhaProv = senha.value;
        rodando = true; travar(true); avaliar();
        fechar.disabled = senha.disabled = sim.disabled = true;
        if (chkIn) chkIn.disabled = true;
        if (chkSemAuth) chkSemAuth.disabled = true;
        msg.style.color = '';
        const mapa = [], erros = [];
        let parou = '';
        try {
          fecharModulosOcultos();
          salvar({ contas: atual }, 'antes-da-importacao-usuarios');
          await espera(500);
          const nG = Object.keys(plano.gruposNovos);
          if (nG.length) {
            msg.textContent = `Criando ${nG.length} grupo(s)…`;
            await rest('', { method: 'PATCH', body: JSON.stringify(Object.fromEntries(nG.map((id) => [`grupos/${id}`, plano.gruposNovos[id]]))) });
          }
          const dep = { criarComVersao, ler, espera, gravar: (up) => rest('', { method: 'PATCH', body: JSON.stringify(up) }) };
          let negadosSeguidos = 0;
          for (const [i, it] of lista.entries()) {
            msg.textContent = `Criando acesso ${i + 1} de ${lista.length}: ${it.nome}… não feche esta janela.`;
            try {
              const r = await importarUsuario(it, senhaProv, dep);
              negadosSeguidos = 0;
              mapa.push({ login: it.login, nome: it.nome, uid_antigo: it.uidAntigo, uid_novo: r.uid, v: r.v });
            } catch (err) {
              console.error(err);
              erros.push(`@${it.login}: ${traduz(err)}${err?.contaMantida ? ' (a gravação pode não ter terminado: confira este usuário antes de importar de novo)' : ''}`);
              // 3 recusas seguidas = regras não publicadas ou sem permissão (1 recusa isolada = cadastro que a regra não aceita)
              if (err?.negado && ++negadosSeguidos >= 3) { parou = 'O banco recusou as gravações.'; break; }
              if (!err?.negado) negadosSeguidos = 0;
              // limite de criação de contas do Firebase ou sem rede: para aqui; rodar de novo continua de onde parou
              if (err?.parar) {
                parou = err?.code === 'auth/network-request-failed' || err instanceof TypeError
                  ? 'A conexão caiu.' : 'O Firebase limitou a criação de contas. Aguarde cerca de 1 hora.';
                break;
              }
            }
            await espera(250);
          }
        } catch (err) {
          console.error(err);
          erros.push(traduz(err));
          parou = 'A importação parou antes de criar as contas.';
        }
        if (mapa.length) {
          baixarArquivo({ formato: 'lamic-mapa-uids', projeto_origem: b.projeto, projeto_destino: projeto, gerado_em: Date.now(), por: S.me.login, contas: mapa },
            `mapa_uids_${carimbo()}.json`);
          auditar('usuarios_importados', `${mapa.length} de ${lista.length} (${arquivo}${outroProjeto ? `, origem ${b.projeto}` : ''})`);
        }
        rodando = false; terminou = true; travar(false);
        fechar.disabled = false; fechar.textContent = 'Concluir';
        ok.remove();
        const faltam = lista.length - mapa.length;
        msg.style.color = erros.length ? 'var(--erro)' : 'var(--ok)';
        msg.textContent = [
          `${mapa.length} de ${lista.length} conta(s) criada(s). Senha provisória: a que você digitou.`,
          parou && `${parou} Importe o mesmo arquivo de novo: quem já tem acesso é pulado.`,
          !parou && faltam ? `${faltam} com erro:` : '',
          ...erros.slice(0, 20), erros.length > 20 ? `… e mais ${erros.length - 20}.` : '',
        ].filter(Boolean).join('\n');
        stU(`Importação concluída: ${mapa.length} conta(s) criada(s).`, !!erros.length);
      };

      desenhar();
      document.body.appendChild(m);
      senha.focus();
    }

    el.innerHTML = `<div class="card">
      <div class="secao-head bk-topo"><div><h2>Backups</h2><p>Um arquivo por módulo. Se o navegador pedir, permita vários downloads. Arquivos anexados no Google Drive e senhas não entram.</p></div>
        <span><button class="btn turq" id="bk-tudo"><i class="fas fa-download"></i> Baixar todos os módulos</button>
        <button class="btn ghost" id="bk-rec"><i class="fas fa-clock-rotate-left"></i> Recuperar arquivo</button></span></div>
      <p id="bk-st" role="status"></p>
      <div class="bk-grade">${MODULOS.map((x) => `<div class="bk-card"><span class="perm-ic"><i class="${x.icone}"></i></span><div><b>${esc(x.nome)}</b>${x.nota ? `<small>${esc(x.nota)}</small>` : ''}</div>
        <div class="bk-bts"><button class="btn sm ghost" data-bx="${x.id}"><i class="fas fa-download"></i> Baixar</button>
        ${x.soBaixar ? '' : `<button class="btn sm ghost" data-rc="${x.id}"><i class="fas fa-clock-rotate-left"></i> Recuperar</button>`}</div></div>`).join('')}</div></div>
      <div class="card" style="margin-top:16px">
      <div class="secao-head bk-topo"><div><h2>Lista de usuários</h2><p>Exporta cadastros, grupos e CPFs dos usuários do portal. A importação cria o acesso de quem ainda não tem conta neste banco, inclusive vindo de outro banco de dados (outro projeto Firebase), para uma migração de emergência. Senhas não saem do Firebase Auth: cada conta criada recebe uma senha provisória, com troca obrigatória no primeiro acesso.</p></div>
        <span><button class="btn turq" id="usr-exp"><i class="fas fa-file-export"></i> Exportar lista</button>
        <button class="btn ghost" id="usr-imp"><i class="fas fa-file-import"></i> Importar lista</button></span></div>
      <p id="usr-st" role="status" style="min-height:1.5em;margin:8px 0 0;font-size:13px;color:var(--txt-2)"></p></div>`;
    $('#usr-exp', el).onclick = () => exportarUsuarios();
    $('#usr-imp', el).onclick = () => escolherListaUsuarios();
    const achar = (id) => MODULOS.find((x) => x.id === id);
    $('#bk-tudo', el).onclick = () => baixar(MODULOS);
    $('#bk-rec', el).onclick = () => escolher(null);
    $$('[data-bx]', el).forEach((b) => { b.onclick = () => baixar([achar(b.dataset.bx)]); });
    $$('[data-rc]', el).forEach((b) => { b.onclick = () => escolher(achar(b.dataset.rc)); });
    if (ocupado) st('Há uma operação de backup em andamento. Aguarde.');
  }

  window.LamicBackup = { tela, MODULOS, planoModulo, validarArquivo, lerListaUsuarios, planoUsuarios, gravacaoUsuario, importarUsuario };
})();
