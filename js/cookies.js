/**
 * Política de cookies do Portal LAMIC.
 * Janela obrigatória: bloqueia o portal até o usuário aceitar.
 * O aceite fica salvo em localStorage (chave + versão). Mudou a política → suba COOKIES_VERSAO.
 */
(function () {
  const COOKIES_CHAVE = 'lamic_cookies_aceite';
  const COOKIES_VERSAO = '1';

  function jaAceitou() {
    try {
      const v = JSON.parse(localStorage.getItem(COOKIES_CHAVE) || 'null');
      return !!(v && v.versao === COOKIES_VERSAO);
    } catch (e) { return false; }
  }

  const css = `
  #ck-overlay{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:16px;
    background:rgba(14,22,40,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);
    font-family:var(--font,'DM Sans',system-ui,sans-serif);animation:ckFade .3s ease}
  #ck-box{width:min(560px,100%);max-height:calc(100vh - 32px);display:flex;flex-direction:column;
    background:#fff;border-radius:20px;box-shadow:0 30px 80px rgba(0,0,0,.35);overflow:hidden;animation:ckSobe .35s cubic-bezier(.2,.9,.3,1.2)}
  #ck-topo{padding:26px 28px 20px;color:#fff;
    background:radial-gradient(500px 200px at 0% 0%,var(--azul,#1257A5) 0,transparent 70%),linear-gradient(150deg,var(--navy,#162036),var(--navy-2,#1F2D4D))}
  #ck-ico{width:52px;height:52px;border-radius:14px;display:grid;place-items:center;font-size:26px;
    background:rgba(255,255,255,.12);margin-bottom:12px}
  #ck-topo h2{margin:0;font-size:21px;font-weight:700}
  #ck-topo p{margin:6px 0 0;font-size:14px;opacity:.85}
  #ck-corpo{padding:20px 28px;overflow:auto;font-size:14px;line-height:1.55;color:var(--txt,#1E2B3A)}
  #ck-corpo h3{font-size:14px;margin:14px 0 6px;color:var(--azul,#1257A5)}
  #ck-corpo ul{margin:0;padding-left:20px}
  #ck-corpo li{margin:3px 0}
  .ck-tag{display:inline-block;font-size:11px;font-weight:700;padding:1px 8px;border-radius:99px;
    background:#E6F5F8;color:#17788A;margin-left:6px;vertical-align:1px}
  .ck-dica{margin-top:14px;padding:12px 14px;border-radius:12px;background:var(--creme,#F4F8FC);
    border:1px solid var(--borda,#E2E9F1);font-size:13px}
  .ck-dica code{background:#fff;border:1px solid var(--borda,#E2E9F1);border-radius:6px;padding:1px 6px;font-size:12px}
  #ck-rodape{padding:16px 28px 22px;border-top:1px solid var(--borda,#E2E9F1);display:flex;flex-direction:column;gap:12px}
  #ck-chk{display:flex;gap:10px;align-items:flex-start;font-size:13.5px;cursor:pointer;user-select:none}
  #ck-chk input{width:18px;height:18px;margin-top:1px;accent-color:var(--azul,#1257A5);cursor:pointer}
  #ck-btn{border:0;border-radius:12px;padding:13px;font:inherit;font-weight:700;font-size:15px;color:#fff;cursor:pointer;
    background:linear-gradient(135deg,var(--azul,#1257A5),var(--turq,#2AA7BE));transition:filter .2s,opacity .2s,transform .1s}
  #ck-btn:disabled{opacity:.45;cursor:not-allowed}
  #ck-btn:not(:disabled):hover{filter:brightness(1.08)}
  #ck-btn:not(:disabled):active{transform:scale(.98)}
  @keyframes ckFade{from{opacity:0}to{opacity:1}}
  @keyframes ckSobe{from{opacity:0;transform:translateY(24px) scale(.97)}to{opacity:1;transform:none}}
  @keyframes ckSai{to{opacity:0}}
  body.ck-travado{overflow:hidden}`;

  const html = `
  <div id="ck-box" role="dialog" aria-modal="true" aria-labelledby="ck-titulo">
    <div id="ck-topo">
      <div id="ck-ico">🍪</div>
      <h2 id="ck-titulo">Política de Cookies</h2>
      <p>Para usar o Portal LAMIC é necessário aceitar o uso de cookies.</p>
    </div>
    <div id="ck-corpo">
      <p>O portal usa cookies e armazenamento local do navegador apenas para funcionar. Nada é usado para publicidade nem vendido a terceiros.</p>

      <h3>Cookies essenciais <span class="ck-tag">obrigatório</span></h3>
      <ul>
        <li><b>Login (Firebase)</b> – mantém sua sessão autenticada.</li>
        <li><b>Preferências</b> – abas abertas, filtros e configurações dos módulos.</li>
      </ul>

      <h3>Cookies de terceiros (Google) <span class="ck-tag">obrigatório</span></h3>
      <ul>
        <li><b>Google Planilhas, Docs e Drive</b> – exibir documentos dentro do portal.</li>
        <li><b>Google Apps Script</b> – janelas de importação (PDF) e painéis abertos dentro das planilhas.</li>
      </ul>

      <div class="ck-dica">
        <b>Importante:</b> se a janela do Google mostrar “A conexão com docs.google.com foi recusada”, libere cookies de terceiros para o portal no Chrome:
        <code>chrome://settings/cookies</code> → <i>Sites permitidos a usar cookies de terceiros</i> → <b>Adicionar</b> → <code>${location.hostname || 'endereço do portal'}</code>.
      </div>

      <h3>Seus dados</h3>
      <p style="margin:0">As informações ficam restritas ao Laboratório LAMIC e são tratadas conforme a LGPD (Lei 13.709/2018). Você pode limpar os cookies a qualquer momento nas configurações do navegador; a política será exibida novamente.</p>
    </div>
    <div id="ck-rodape">
      <label id="ck-chk"><input type="checkbox" id="ck-li"> Li e concordo com a Política de Cookies do Portal LAMIC.</label>
      <button id="ck-btn" disabled>Aceitar e continuar</button>
    </div>
  </div>`;

  function mostrar() {
    const st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);

    const ov = document.createElement('div');
    ov.id = 'ck-overlay';
    ov.innerHTML = html;
    document.body.appendChild(ov);
    document.body.classList.add('ck-travado');

    const chk = ov.querySelector('#ck-li'), btn = ov.querySelector('#ck-btn');
    chk.addEventListener('change', () => { btn.disabled = !chk.checked; });
    // Obrigatório: não fecha com Esc nem clique fora.
    ov.addEventListener('keydown', e => { if (e.key === 'Escape') e.preventDefault(); });
    btn.addEventListener('click', () => {
      if (!chk.checked) return;
      try {
        localStorage.setItem(COOKIES_CHAVE, JSON.stringify({ versao: COOKIES_VERSAO, em: new Date().toISOString() }));
      } catch (e) {}
      document.cookie = 'lamic_cookies=' + COOKIES_VERSAO + ';max-age=31536000;path=/;SameSite=Lax';
      ov.style.animation = 'ckSai .25s forwards';
      setTimeout(() => { ov.remove(); st.remove(); document.body.classList.remove('ck-travado'); }, 250);
    });
    // Se alguém remover a janela pelo DevTools sem aceitar, ela volta.
    new MutationObserver(() => {
      if (!document.getElementById('ck-overlay') && !jaAceitou()) location.reload();
    }).observe(document.body, { childList: true });
  }

  if (jaAceitou()) return;
  if (document.body) mostrar();
  else document.addEventListener('DOMContentLoaded', mostrar);
})();
