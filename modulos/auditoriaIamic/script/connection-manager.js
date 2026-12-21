// === GERENCIADOR DE CONEXÃO FIREBASE (economia de conexões simultâneas) ===
// Reduz o nº de conexões WebSocket simultâneas contadas pelo RTDB:
//   (1) desconecta abas em background / ao fechar (com carência p/ não churnar
//       em troca rápida de aba);
//   (4) desconecta após inatividade prolongada e reconecta na 1ª interação.
// A conexão só é gerenciada enquanto há usuário logado (start/stop chamados no
// login/logout). Desconexões daqui são "intencionais": marcam
// window._intentionalOffline para que offline.js NÃO exiba o overlay de offline.
(function () {
    'use strict';

    // Carência antes de desconectar uma aba escondida: evita desconectar/reconectar
    // em troca rápida de aba no desktop (só reap de fato quem ficou em background).
    var HIDDEN_GRACE_MS = 60 * 1000;
    // Inatividade: 60min sem interação → desconecta; reconecta na 1ª atividade.
    var IDLE_MS = 60 * 60 * 1000;

    var _active = false;          // gerenciador ligado (usuário logado)
    var _hiddenTimer = null;
    var _idleTimer = null;
    var _activityBound = false;

    function _goOffline() {
        if (!window.firebaseGoOffline) return;
        window._intentionalOffline = true;
        try { window.firebaseGoOffline(); } catch (_) {}
    }
    function _goOnline() {
        var voltando = window._intentionalOffline === true;
        window._intentionalOffline = false;
        if (!window.firebaseGoOnline) return;
        try { window.firebaseGoOnline(); } catch (_) {}
        if (voltando) _ressincronizar();
    }

    // --- Ressincronização ao voltar de uma desconexão intencional (aba oculta, inatividade, iframe fora da tela) ---
    // Desconectada, a tela não recebeu o que outras pessoas gravaram. Sem isto, o 1º clique após voltar
    // agia sobre dado velho: gravações que regravam o nó inteiro a partir da memória (kanbanOrder,
    // kanban.js _kbPersistOrder) entravam na fila antes de a reconexão trazer as mudanças dos outros e,
    // ao reconectar, sobrescreviam a gravação mais nova. Um véu "Atualizando dados…" segura os cliques
    // até o servidor responder a uma leitura mínima (lastUpdate, poucos bytes, sem listener nela):
    // ao reconectar o SDK reenvia primeiro os listens e só depois as leituras pendentes, e o servidor
    // responde na ordem, então quando ela volta os dados novos já chegaram. Teto de 8 s: depois disso
    // libera como antes (e o aviso de offline do offline.js assume se a rede tiver caído).
    var SYNC_MAX_MS = 8000;
    var _veu = null, _veuTimer = null, _syncVez = 0;
    function _mostrarVeu() {
        try {
            if (!document.body) return;
            if (!_veu) {
                _veu = document.createElement('div');
                _veu.id = 'cm-ressync';
                _veu.setAttribute('role', 'status');
                _veu.setAttribute('aria-live', 'polite');
                _veu.style.cssText = 'position:fixed;inset:0;z-index:2147480000;background:rgba(15,23,42,.18);cursor:progress;display:flex;align-items:flex-start;justify-content:center;padding-top:18vh';
                _veu.innerHTML = '<span style="display:inline-flex;gap:10px;align-items:center;background:#fff;color:#162036;border-radius:999px;padding:10px 18px;box-shadow:0 6px 24px rgba(0,0,0,.18);font:600 14px/1.2 system-ui,sans-serif"><i class="fas fa-circle-notch fa-spin"></i> Atualizando dados…</span>';
                // engole cliques/teclas enquanto sincroniza
                ['mousedown', 'mouseup', 'click', 'touchstart', 'keydown', 'dragstart', 'drop'].forEach(function (ev) {
                    _veu.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); }, true);
                });
            }
            if (!_veu.parentNode) document.body.appendChild(_veu);
        } catch (_) {}
    }
    function _tirarVeu() {
        clearTimeout(_veuTimer); _veuTimer = null;
        try { if (_veu && _veu.parentNode) _veu.parentNode.removeChild(_veu); } catch (_) {}
    }
    function _ressincronizar() {
        var vez = ++_syncVez;
        var fim = function () { if (vez === _syncVez) _tirarVeu(); };
        _mostrarVeu();
        clearTimeout(_veuTimer);
        _veuTimer = setTimeout(fim, SYNC_MAX_MS);
        try {
            if (!window.firebaseGet || !window.firebaseRef || !window.firebaseDatabase) return fim();
            window.firebaseGet(window.firebaseRef(window.firebaseDatabase, 'lastUpdate')).then(fim, fim);
        } catch (_) { fim(); }
    }
    window.cmRessincronizando = function () { return !!(_veu && _veu.parentNode); };

    // --- (4) Inatividade ---
    function _resetIdle() {
        if (!_active) return;
        // Qualquer atividade reconecta se estávamos desconectados de propósito.
        if (_pausadoFrame) _checarFrame();   // atividade aqui = iframe à vista: o check religa
        else if (window._intentionalOffline && !document.hidden) _goOnline();
        clearTimeout(_idleTimer);
        _idleTimer = setTimeout(function () {
            if (_active && !document.hidden) _goOffline();
        }, IDLE_MS);
    }

    // --- (1) Visibilidade / fechamento ---
    function _onVisibility() {
        if (!_active) return;
        if (document.hidden) {
            clearTimeout(_hiddenTimer);
            _hiddenTimer = setTimeout(_goOffline, HIDDEN_GRACE_MS);
        } else {
            clearTimeout(_hiddenTimer);
            if (_pausadoFrame) return _checarFrame();   // aba voltou, mas o iframe segue fora da tela
            if (window._intentionalOffline) _goOnline();
            _resetIdle();
        }
    }
    function _onPageHide() {
        // Aba fechando / indo pro background (mobile): best-effort reap imediato.
        if (_active) _goOffline();
    }

    // --- (5) Aberta dentro do portal, mas fora da tela ---
    // O portal guarda sistemas minimizados (display:none) e o chat fechado (visibility:hidden)
    // em iframes que continuam conectados, recebendo cada gravação das coleções inteiras
    // (activities ~1,4 MB por gravação). Após 5 min fora da tela, desconecta; ao voltar,
    // reconecta (o SDK só reenvia o que mudou). Nunca pausa com gravação pendente,
    // card em edição ou rascunho de reunião.
    var FRAME_GRACE_MS = 5 * 60 * 1000;
    var _frameOcultoDesde = 0;
    var _pausadoFrame = false;
    var _frameTimer = null;
    function _frameVisivel() {
        try {
            var f = window.frameElement;
            if (!f) return true;
            if (!f.getClientRects().length) return false;
            return window.parent.getComputedStyle(f).visibility !== 'hidden';
        } catch (_) { return true; }
    }
    function _ocupado() {
        try {
            if (typeof _pendingSaves !== 'undefined' && _pendingSaves > 0) return true;
            if (typeof isEditingCardOpen === 'function' && isEditingCardOpen()) return true;
            if (typeof window.reuTemRascunho === 'function' && window.reuTemRascunho()) return true;
        } catch (_) { return true; }
        return false;
    }
    function _checarFrame() {
        if (!_active) return;
        if (_frameVisivel()) {
            _frameOcultoDesde = 0;
            if (_pausadoFrame) {
                _pausadoFrame = false;
                if (!document.hidden) _goOnline();
                _resetIdle();
            }
            return;
        }
        if (!_frameOcultoDesde) _frameOcultoDesde = Date.now();
        if (!_pausadoFrame && Date.now() - _frameOcultoDesde >= FRAME_GRACE_MS && !_ocupado()) {
            _pausadoFrame = true;
            _goOffline();
        }
    }

    var _ACTIVITY_EVENTS = ['mousedown', 'keydown', 'touchstart', 'scroll'];

    window.startConnectionManager = function () {
        if (_active) return;
        _active = true;
        window._intentionalOffline = false;
        document.addEventListener('visibilitychange', _onVisibility);
        window.addEventListener('pagehide', _onPageHide);
        if (!_activityBound) {
            _ACTIVITY_EVENTS.forEach(function (ev) {
                window.addEventListener(ev, _resetIdle, { passive: true });
            });
            _activityBound = true;
        }
        _resetIdle();
        clearInterval(_frameTimer);
        if (window.frameElement) _frameTimer = setInterval(_checarFrame, 5000);
    };

    window.stopConnectionManager = function () {
        _active = false;
        clearTimeout(_hiddenTimer); _hiddenTimer = null;
        clearTimeout(_idleTimer);   _idleTimer = null;
        clearInterval(_frameTimer); _frameTimer = null;
        _pausadoFrame = false; _frameOcultoDesde = 0;
        _syncVez++; _tirarVeu();
        document.removeEventListener('visibilitychange', _onVisibility);
        window.removeEventListener('pagehide', _onPageHide);
        window._intentionalOffline = false;
    };
})();
