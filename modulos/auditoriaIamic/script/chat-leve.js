// === BATE-PAPO LEVE (chat.html) ===
// Janela flutuante do Dados LAMIC sem carregar a Auditoria inteira.
//
// Por que existe: a Auditoria completa em ?modo=chat baixava todas as coleções de cards
// (atividades, rotinas, ocorrências, treinamentos…, ≈2 MB) a cada abertura do chat,
// só para mostrar auditoria/messages (≈60 KB). Isso pesava na cota de download do Firebase.
//
// O que carrega: auditoria/passwords (lista de pessoas), auditoria/userGroups e o chat
// (messages.js lê auditoria/messages). A marcação do chat e as versões dos scripts vêm do
// próprio index.html, para nunca ficarem diferentes da Auditoria.
//
// Segurança dos dados:
// - Não há saveAll() nem coleções de cards aqui: as únicas gravações são as do messages.js
//   (messages/{conversa} por update e imgBlobs/{id}), exatamente as mesmas da Auditoria.
// - Não cria nem liga usuários (isso grava em /passwords). Quem ainda não tem vínculo,
//   está inativo ou sem acesso cai na Auditoria completa (index.html?modo=chat), que trata o caso.
// - "Vincular card" baixa as listas de cards só quando a pessoa abre esse seletor (leitura).
(function () {
    'use strict';

    // Globais que o messages.js procura com typeof (precisam ser var no escopo global)
    window.currentuser = null;
    window.users = [];
    window.userGroups = [];
    window.activities = []; window.audits = []; window.documents = []; window.rncItems = []; window.masterLists = {};
    window.CHAT_LEVE = true;

    if (localStorage.getItem('darkMode') === 'true') document.body.classList.add('dark-mode');
    document.documentElement.classList.remove('dark-mode-pre');

    // ---------- Volta para a Auditoria completa (caminho antigo, trata todos os casos) ----------
    function completa(motivo) {
        if (motivo) console.info('[chat-leve] usando a Auditoria completa:', motivo);
        const q = new URLSearchParams(location.search);
        q.set('modo', 'chat');
        location.replace('index.html?' + q.toString());
    }

    // ---------- Substitutos das funções da Auditoria que o messages.js usa ----------
    window.showToast = function (msg, type = 'info', duration = 3500) {
        const icons = { success: 'fa-check-circle', error: 'fa-times-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
        let c = document.getElementById('toastContainer');
        if (!c) { c = document.createElement('div'); c.id = 'toastContainer'; document.body.appendChild(c); }
        const el = document.createElement('div');
        el.className = `toast-msg toast-${type}`;
        el.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i><span>${msg}</span>`;
        c.appendChild(el);
        setTimeout(() => { el.classList.add('toast-hide'); setTimeout(() => el.remove(), 250); }, duration);
    };
    window.generateId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);   // igual a utils.js
    window.normalizeText = (input) => {
        let s = (input ?? '').toString().replace(/[\u200B-\u200D\uFEFF]/g, '').trim().toLowerCase();
        try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (_) {}
        return s.replace(/\s+/g, ' ');
    };
    window.userIsAdmin = () => !!currentuser && (String(currentuser.user || '').trim().toLowerCase() === 'admin' || currentuser.isAdmin === true);
    window.getUserGroup = (id) => (id && userGroups.find(g => g.id === id)) || null;

    // Contas do Dados (unidade do RH) para marcar por setor: só quando o popup de menções pede
    let contasDados = null;
    window._contaDados = (login) => (login && contasDados && contasDados[login]) || null;
    window._carregarContasDados = async () => {
        if (contasDados) return;
        try {
            const s = await window.firebaseGet(window.firebaseRefRaiz(window.firebaseDatabase, 'usuarios'));
            contasDados = s.exists() ? s.val() : {};
        } catch (_) { contasDados = {}; }
    };

    const arr = (v) => !v ? [] : Array.isArray(v) ? v.filter(Boolean) : typeof v === 'object' ? Object.values(v).filter(Boolean) : [];
    const normUser = (u) => {
        const user = String(u.user || u.User || '');
        const out = { ...u, name: u.name || u.Name || user || '', user, active: u.active !== false,
            isAdmin: !!u.isAdmin || user.trim().toLowerCase() === 'admin' };
        delete out.password;
        return out;
    };

    // ---------- "Vincular card": listas de cards só sob demanda, só leitura ----------
    let cardsP = null;
    function carregarCards() {
        if (cardsP) return cardsP;
        const ler = (p) => window.firebaseGet(window.firebaseRef(window.firebaseDatabase, p)).then(s => (s.exists() ? s.val() : null));
        showToast('Carregando cards…', 'info', 2000);
        cardsP = Promise.all(['activities', 'audits', 'documents', 'rncItems', 'masterLists'].map(ler)).then(([a, au, d, r, ml]) => {
            window.activities = arr(a); window.audits = arr(au); window.documents = arr(d); window.rncItems = arr(r);
            window.masterLists = ml || {};
        }).catch(e => { cardsP = null; throw e; });
        return cardsP;
    }

    // ---------- Carga ----------
    const esperar = (cond) => new Promise(ok => { (function t() { if (cond()) ok(); else setTimeout(t, 80); })(); });
    const carregarScript = (src) => new Promise((ok, erro) => {
        const s = document.createElement('script');
        s.src = src; s.onload = ok; s.onerror = () => erro(new Error('falha ao carregar ' + src));
        document.body.appendChild(s);
    });
    // Mesmo endereço (com ?v=) que o index.html usa: mesma versão e mesmo cache
    const srcDe = (html, nome) => {
        const m = html.match(new RegExp('src="(script/' + nome.replace('.', '\\.') + '(?:\\?[^"]*)?)"'));
        return m ? m[1] : 'script/' + nome;
    };

    async function iniciar() {
        await esperar(() => window.firebaseDatabase && window.dadosUsuario);
        const user = await window.dadosUsuario;
        if (!user) return completa('sem sessão');
        const db = window.firebaseDatabase, R = window.firebaseRefRaiz;
        const val = async (ref) => { const s = await window.firebaseGet(ref); return s.exists() ? s.val() : null; };

        const login = await val(R(db, `uids/${user.uid}`));
        const perfil = login && await val(R(db, `usuarios/${login}`));
        if (!perfil || perfil.ativo !== true) return completa('conta inativa');

        // Sem permissão de leitura na Auditoria → a completa mostra a tela "Sem acesso"
        let lista, grupos;
        try {
            [lista, grupos] = await Promise.all([
                val(window.firebaseRef(db, 'passwords')),
                val(window.firebaseRef(db, 'userGroups')).catch(() => null)
            ]);
        } catch (e) { return completa('sem leitura (' + (e.code || e.message) + ')'); }
        window.users = arr(lista).map(normUser);
        window.userGroups = arr(grupos).filter(g => g.id && g.name).map(g => ({ id: g.id, name: String(g.name), perms: g.perms || {} }));
        const eu = users.find(u => u.dadosLogin === login);
        if (!eu) return completa('usuário ainda sem vínculo na Auditoria');
        if (eu.active === false && perfil.grupo !== 'admin') return completa('usuário inativo na Auditoria');

        // Marcação do chat, recortada do index.html (fonte única)
        const html = await fetch('index.html', { cache: 'no-cache' }).then(r => (r.ok ? r.text() : Promise.reject(new Error('HTTP ' + r.status))));
        const ini = html.indexOf('<!-- ═══ SISTEMA DE MENSAGENS ═══ -->');
        const fim = html.indexOf('<div class="content">', ini);
        if (ini < 0 || fim < 0) return completa('marcação do chat não encontrada no index.html');
        document.getElementById('chatRaiz').innerHTML = html.slice(ini, fim);

        window.currentuser = eu;
        for (const nome of ['firebase.js', 'upload.js', 'messages.js', 'chat-embed.js']) await carregarScript(srcDe(html, nome));

        // "Vincular card" carrega as listas na primeira vez
        const abrirSeletor = window.msgOpenCardPicker;
        if (typeof abrirSeletor === 'function') {
            window.msgOpenCardPicker = function (target) {
                if (cardsP) return cardsP.then(() => abrirSeletor(target));
                carregarCards().then(() => abrirSeletor(target), () => showToast('Não foi possível carregar os cards.', 'error'));
            };
        }

        // Os scripts esperam DOMContentLoaded para ligar campos e o listener: já passou, então dispara de novo.
        // Só os scripts desta página escutam (firebase.js, upload.js, messages.js, chat-embed.js).
        document.dispatchEvent(new Event('DOMContentLoaded'));
        await esperar(() => document.body.classList.contains('modo-chat'));
        document.getElementById('chatEspera').remove();
    }

    iniciar().catch(e => { console.error('[chat-leve]', e); completa(e && e.message); });
})();
