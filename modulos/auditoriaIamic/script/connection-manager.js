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
        window._intentionalOffline = false;
        if (!window.firebaseGoOnline) return;
        try { window.firebaseGoOnline(); } catch (_) {}
    }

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
        document.removeEventListener('visibilitychange', _onVisibility);
        window.removeEventListener('pagehide', _onPageHide);
        window._intentionalOffline = false;
    };
})();
