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

  const contar = (v) => (v && typeof v === 'object' ? Object.values(v).filter((x) => x != null).length : v == null ? 0 : 1);
  const resumo = (mod, d) => mod.nos.reduce((n, no) => n + contar(d?.[no]), 0);

  // ---- tela ----
  let ocupado = false;   // vale mesmo se a aba for redesenhada durante uma operação
  async function tela(el, ctx) {
    const { S, cfg, $, $$, esc, ler, auditar, toast, traduz, dataBR, fecharModulosOcultos } = ctx;
    const base = cfg.firebase.databaseURL.replace(/\/$/, '');

    async function rest(caminho, opc = {}) {
      const token = await S.auth.currentUser.getIdToken();
      const r = await fetch(`${base}/${caminho}.json?${opc.method ? 'print=silent&' : ''}auth=${encodeURIComponent(token)}`, { cache: 'no-store', ...opc });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        const negado = r.status === 401 || r.status === 403 || /permission denied/i.test(j.error || '');
        throw new Error(negado ? 'O banco recusou a operação. Confira se as regras atualizadas (firebase/database.rules.json) foram publicadas.' : j.error || `Erro ${r.status} no banco.`);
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
    function salvar(modulos, rotulo) {
      const txt = JSON.stringify({ formato: FORMATO, versao: VERSAO, projeto: cfg.firebase.projectId, gerado_em: Date.now(), por: S.me.login, modulos });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' }));
      a.download = `backup_lamic_${rotulo}_${carimbo()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
    const st = (t, erro = false) => { const s = $('#bk-st', el); if (s) { s.textContent = t; s.style.color = erro ? 'var(--erro)' : ''; } };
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

    el.innerHTML = `<div class="card">
      <div class="secao-head bk-topo"><div><h2>Backups</h2><p>Um arquivo por módulo. Se o navegador pedir, permita vários downloads. Arquivos anexados no Google Drive e senhas não entram.</p></div>
        <span><button class="btn turq" id="bk-tudo"><i class="fas fa-download"></i> Baixar todos os módulos</button>
        <button class="btn ghost" id="bk-rec"><i class="fas fa-clock-rotate-left"></i> Recuperar arquivo</button></span></div>
      <p id="bk-st" role="status"></p>
      <div class="bk-grade">${MODULOS.map((x) => `<div class="bk-card"><span class="perm-ic"><i class="${x.icone}"></i></span><div><b>${esc(x.nome)}</b>${x.nota ? `<small>${esc(x.nota)}</small>` : ''}</div>
        <div class="bk-bts"><button class="btn sm ghost" data-bx="${x.id}"><i class="fas fa-download"></i> Baixar</button>
        ${x.soBaixar ? '' : `<button class="btn sm ghost" data-rc="${x.id}"><i class="fas fa-clock-rotate-left"></i> Recuperar</button>`}</div></div>`).join('')}</div></div>`;
    const achar = (id) => MODULOS.find((x) => x.id === id);
    $('#bk-tudo', el).onclick = () => baixar(MODULOS);
    $('#bk-rec', el).onclick = () => escolher(null);
    $$('[data-bx]', el).forEach((b) => { b.onclick = () => baixar([achar(b.dataset.bx)]); });
    $$('[data-rc]', el).forEach((b) => { b.onclick = () => escolher(achar(b.dataset.rc)); });
    if (ocupado) st('Há uma operação de backup em andamento. Aguarde.');
  }

  window.LamicBackup = { tela, MODULOS, planoModulo, validarArquivo };
})();
