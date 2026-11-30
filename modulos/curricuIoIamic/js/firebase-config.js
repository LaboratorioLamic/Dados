// ===== Firebase =====
// Banco unificado: o RH vive no projeto do Dados LAMIC (applamic), nos nós rh_*.
// O login é o do Dados LAMIC (mesma origem laboratoriolamic.github.io): o Firebase Auth guarda a
// sessão no IndexedDB do domínio, então quem entrou no Dados já chega logado aqui.
const firebaseConfig = {
    apiKey: "AIzaSyD38STN_vG08tlYJBXFtRUWtlcyRexw7Mc",
    authDomain: "applamic.firebaseapp.com",
    databaseURL: "https://applamic-default-rtdb.firebaseio.com",
    projectId: "applamic",
    storageBucket: "applamic.firebasestorage.app",
    messagingSenderId: "1038898074287",
    appId: "1:1038898074287:web:ec9fa6ce997d415e48fa5a"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();
const fbAuth = firebase.auth();
const DADOS_URL = 'https://laboratoriolamic.github.io/Dados/';
// E-mail interno do Firebase Auth usado pelo Dados LAMIC para cada login (ver js/app.js do Dados).
const dadosEmail = (login, v) => `${login}.${v || 0}@dados-lamic.app`;

// Upload de arquivos via Google Apps Script → Google Drive
const DRIVE_API = "https://script.google.com/macros/s/AKfycbzzqR-O-ViBpkcNtNccer2O-8PlWuFVgKd1MdJEEs94nYEfL25mMyt-fmfpmnNHXurURA/exec";

// Paths do sistema de RH
const PATHS = {
    usuarios: 'rh_usuarios',
    // Quem pode abrir o RH: rh_acesso/{loginDados} = true. Mantido pela tela de usuários; as regras
    // do banco liberam os nós rh_* só para essas contas (e para administradores do Dados).
    acesso: 'rh_acesso',
    // Grupos de acesso: as permissões vivem no GRUPO, não no usuário. Cada usuário aponta para
    // um grupo (grupoId) e herda o conjunto de permissões dele — mudou o grupo, mudam todos os
    // usuários de uma vez. Usuários legados com `perms` próprio continuam funcionando (fallback).
    grupos: 'rh_grupos',
    funcionarios: 'rh_funcionarios',
    cargos: 'rh_cargos',
    unidades: 'rh_unidades',
    beneficios: 'rh_beneficios',
    ausencias: 'rh_ausencias',
    // Ausência parcial — o funcionário sai no meio do turno (12h às 14h) ou mais cedo, com
    // declaração, e o dia continua trabalhado. Path próprio porque a unidade é HORA, não dia:
    // rh_ausencias trabalha em [inicio, retorno) com retorno exclusivo, e uma ausência no
    // mesmo dia daria `dias = 0` — número que os gráficos de dias perdidos leriam como
    // "ninguém faltou". Falta é ausência do dia; isto é ausência de horas do dia.
    ausenciasParciais: 'rh_ausencias_parciais',
    asos: 'rh_asos',
    // CAT — Comunicação de Acidente de Trabalho. Registro próprio, não é "documento" nem
    // "ausência": o acidente é o fato; o afastamento que ele possa gerar continua sendo
    // lançado em Faltas e Licenças e é só REFERENCIADO aqui (ausenciaId). Assim os dias
    // perdidos têm uma fonte só — senão a ficha e a folha contariam coisas diferentes.
    cats: 'rh_cats',
    demissoes: 'rh_demissoes',
    treinamentos: 'rh_treinamentos',
    promocoes: 'rh_promocoes',
    transferencias: 'rh_transferencias',
    // Medidas disciplinares — notificação, advertência e suspensão. Path próprio porque é a
    // aplicação do poder disciplinar (CLT art. 474), com ciência do colaborador e documento
    // assinado: não é ausência nem documento solto. A SUSPENSÃO gera dias parados, mas eles
    // continuam sendo lançados em Faltas e Licenças e aqui só se REFERENCIA a ausência
    // (ausenciaId), mesmo padrão da CAT — duas fontes para os mesmos dias fariam a ficha e a
    // folha divergirem.
    disciplinares: 'rh_disciplinares',
    folha: 'rh_folha',
    bancoHoras: 'rh_banco_horas',
    // Quitação: pagamento de meses específicos DURANTE o ciclo (o ciclo segue correndo com
    // o restante). Fechamento: encerramento do ciclo, só no fim dele ou por desligamento.
    bancoHorasQuitacoes: 'rh_banco_horas_quitacoes',
    bancoHorasFechamentos: 'rh_banco_horas_fechamentos',
    // Hora extra paga direto, fora do banco (feriado a 100%, etc.) — não entra no ciclo,
    // mas soma na folha do mês de referência.
    extraBanco: 'rh_extra_banco',
    // Liberação coletiva: a empresa dispensa uma unidade (ou todo o laboratório) mais cedo ou
    // o dia todo, por acordo, pagando o salário integral e creditando as horas como saldo
    // negativo a compensar em trabalho futuro. Registro do EVENTO — o rateio por pessoa fica
    // congelado em `itens`, porque o quadro muda (admissão, transferência, desligamento) e o
    // acordo é um fato datado: recalcular a lista depois reescreveria quem estava lá naquele dia.
    liberacoes: 'rh_liberacoes',
    // Parcelas PAGAS do 13º. Grava-se o pagamento, nunca o direito: os avos são derivados da
    // admissão/afastamentos/demissão e se autocorrigem (ver avos13 em utils.js).
    decimos: 'rh_decimos',
    parametros: 'rh_parametros',
    imagens: 'rh_imagens'
};

// ---- Segurança das gravações ----
// Forma canônica para comparar: ordem das chaves, nulos e vazios não contam como diferença.
function canonico(v) {
    if (v === null || v === undefined || v === '') return undefined;
    if (typeof v !== 'object') return JSON.stringify(v);
    const p = Object.keys(v).sort().map(k => [k, canonico(v[k])]).filter(([, c]) => c !== undefined);
    return p.length ? '{' + p.map(([k, c]) => JSON.stringify(k) + ':' + c).join(',') + '}' : undefined;
}
const mesmoValor = (a, b) => canonico(a) === canonico(b);
const camposMudados = (novos, antes) =>
    Object.fromEntries(Object.entries(novos).filter(([k, v]) => !mesmoValor(v, (antes || {})[k])));

async function exigirRegistro(path, id) {
    const s = await db.ref(`${path}/${id}`).once('value');
    if (!s.exists()) throw new Error('Este registro foi excluído por outra pessoa. Nada foi gravado.');
}

// Acompanha cada gravação: avisa se o servidor não confirma e segura o fechamento da página.
let _gravando = 0;
async function _acompanhar(fn) {
    _gravando++;
    const aviso = setTimeout(() => toast('Sem confirmação do servidor: a alteração ainda NÃO foi gravada. Não feche a página até a conexão voltar.', 'error', 10000), 8000);
    try { return await fn(); } catch (e) {
        // Erro recriado aqui: o navegador não dispara `unhandledrejection` para erros nascidos no script
        // do Firebase, que vem de outro domínio.
        throw Object.assign(new Error(e?.message || String(e)), { code: e?.code, falhaGravacao: true });
    } finally { clearTimeout(aviso); _gravando--; }
}
window.addEventListener('beforeunload', e => { if (_gravando > 0) { e.preventDefault(); e.returnValue = ''; } });
// Telas sem tratamento próprio: a falha não pode passar em silêncio.
window.addEventListener('unhandledrejection', e => {
    if (e.reason?.falhaGravacao && typeof toast === 'function') toast('A operação falhou e pode NÃO ter sido gravada: ' + (e.reason?.message || e.reason || ''), 'error', 8000);
});

// Baixa um JSON no computador (cópia antes de ações que apagam dados).
function baixarJson(nome, dados) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// Helpers de acesso
const DB = {
    async getAll(path) {
        const snap = await db.ref(path).once('value');
        const val = snap.val() || {};
        return Object.entries(val).map(([id, v]) => ({ id, ...v }));
    },
    async getObj(path) {
        const snap = await db.ref(path).once('value');
        return snap.val();
    },
    async save(path, id, data) {
        let key = id;
        if (id) await _acompanhar(async () => {
            // `update` sobre registro que outra pessoa excluiu recriaria só um pedaço dele.
            if (!path.startsWith(PATHS.bancoHoras + '/')) await exigirRegistro(path, id);
            await db.ref(`${path}/${id}`).update(data);
        });
        else { const ref = db.ref(path).push(); await _acompanhar(() => ref.set(data)); key = ref.key; }
        // O RH é a fonte de cargo e unidade dos usuários do Dados LAMIC vinculados (rh_funcionarios/{id}/login).
        if (path === PATHS.funcionarios) sincronizarDados([key]);
        else if ((path === PATHS.cargos || path === PATHS.unidades) && id && 'nome' in (data || {})) sincronizarDados(null);
        return key;
    },
    async set(path, data) { await _acompanhar(() => db.ref(path).set(data)); },
    async remove(path, id) { await _acompanhar(() => db.ref(`${path}/${id}`).remove()); },
    // Grava só os campos de `novos` que diferem de `antes` (o resto pode ter mudado por outra pessoa).
    async saveMudancas(path, id, novos, antes) {
        const mud = camposMudados(novos, antes);
        if (Object.keys(mud).length) await this.save(path, id, mud);
        return mud;
    },
    // Transação: `fn(atual)` devolve o novo valor; undefined cancela. `fn` pode rodar mais de uma
    // vez e receber null antes de o servidor responder. Devolve { ok, valor }.
    async tx(path, fn) {
        const r = await _acompanhar(() => db.ref(path).transaction(fn, undefined, false));
        return { ok: r.committed, valor: r.snapshot.val() };
    },
    // Grava vários registros de uma vez (tudo ou nada), só se `valida(lista atual)` aprovar o que está
    // no banco no instante da gravação. Cada item: { id?, dados }; sem id = novo. Devolve os ids.
    async saveSe(path, itens, valida) {
        const alvo = itens.map(i => ({ key: i.id || db.ref(path).push().key, novo: !i.id, dados: JSON.parse(JSON.stringify(i.dados)) }));
        let aprovado = false;
        const r = await this.tx(path, cur => {
            aprovado = valida(Object.entries(cur || {}).map(([id, v]) => ({ id, ...v })))
                && alvo.every(a => a.novo || (cur && cur[a.key]));
            // Nulo pode ser só o cache ainda vazio: devolver o próprio valor força a conferência no servidor.
            if (!aprovado) return cur;
            const res = { ...(cur || {}) };
            alvo.forEach(a => { res[a.key] = a.novo ? a.dados : { ...res[a.key], ...a.dados }; });
            return res;
        });
        if (!aprovado || !r.ok) throw new Error('Outra pessoa lançou ou alterou dados deste funcionário enquanto a janela estava aberta. Nada foi gravado. Feche, recarregue a página e confira antes de lançar.');
        return alvo.map(a => a.key);
    },
    // Altera uma lista do registro sobre o conteúdo atual do banco. `fn(lista)` devolve a nova
    // lista, ou null quando o item a mudar não está mais lá.
    async txLista(path, id, campo, fn) {
        await _acompanhar(() => exigirRegistro(path, id));
        let achou = true;
        const r = await this.tx(`${path}/${id}/${campo}`, cur => {
            const nova = fn(Object.values(cur || {}).filter(x => x != null));
            achou = nova !== null;
            return achou ? JSON.parse(JSON.stringify(nova)) : cur;
        });
        if (!achou || !r.ok) throw new Error('Este item foi alterado ou excluído por outra pessoa. Nada foi gravado; recarregue a página.');
        return Object.values(r.valor || {});
    },
    watch(path, cb) { db.ref(path).on('value', snap => cb(snap.val())); }
};

// Ao abrir o RH, completa uma vez o unidadeId de quem ainda não tem (cadastros anteriores a esse campo).
if (typeof firebase !== 'undefined') firebase.auth().onAuthStateChanged(u => { if (u) setTimeout(() => sincronizarDados(null), 4000); });

// Copia cargo e unidade (nomes) do funcionário vinculado para usuarios/{login} no Dados LAMIC.
// ids = lista de funcionários alterados; null = todos os vinculados (renomeou cargo/unidade).
// Falha aqui não pode travar o salvamento do RH: só registra no console.
async function sincronizarDados(ids) {
    try {
        const [funcs, cargos, unidades, usuarios] = await Promise.all([
            ids ? Promise.all(ids.map(i => db.ref(`${PATHS.funcionarios}/${i}`).once('value').then(s => [i, s.val()])))
                : db.ref(PATHS.funcionarios).once('value').then(s => Object.entries(s.val() || {})),
            db.ref(PATHS.cargos).once('value').then(s => s.val() || {}),
            db.ref(PATHS.unidades).once('value').then(s => s.val() || {}),
            db.ref('usuarios').once('value').then(s => s.val() || {})
        ]);
        const up = {};
        funcs.forEach(([, f]) => {
            if (!f || !f.login || !usuarios[f.login]) return;   // conta inexistente no Dados: não cria registro parcial
            const u = usuarios[f.login];
            const unidadeId = unidades[f.unidadeId] ? f.unidadeId : '';
            if (u.cargo === (cargos[f.cargoId]?.nome || '') && u.unidade === (unidades[f.unidadeId]?.nome || '') && (u.unidadeId || '') === unidadeId) return;
            up[`usuarios/${f.login}/cargo`] = cargos[f.cargoId]?.nome || '';
            up[`usuarios/${f.login}/unidade`] = unidades[f.unidadeId]?.nome || '';
            // id da unidade (rh_unidades): as regras do banco usam para liberar dados por unidade (ex.: Temperatura)
            up[`usuarios/${f.login}/unidadeId`] = unidadeId;
        });
        if (Object.keys(up).length) await db.ref().update(up);
    } catch (e) { console.warn('Sincronização com o Dados LAMIC falhou:', e); }
}
