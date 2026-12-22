// Cache local dos nós grandes do Comercial (exames ~850 KB, catalogo ~2,5 MB, tabelas, laboratorios)
// para os módulos que só leem: Tabelas de Preço, Comparar Orçamentos, Proposta e L2L.
//
// Como funciona: o Comercial grava em comercial/_versoes/{nó} a hora de cada alteração
// (modulos/comercial/script/firebase.js). Aqui lemos só esse carimbo (poucos bytes) e
// baixamos o nó apenas quando o carimbo difere do guardado no navegador (IndexedDB).
//
// Segurança dos dados:
// - sem carimbo legível (regra ainda não publicada, Comercial antigo, erro) → lê do banco
//   como sempre e NÃO guarda nada: o comportamento antigo continua valendo;
// - comparação por diferença (!==), não por "maior": restauração de backup também invalida;
// - o carimbo é lido ANTES do nó: o que fica guardado é sempre igual ou mais novo que ele;
// - cópia com mais de 24 h é relida mesmo com carimbo igual (alteração feita fora do Comercial);
// - estes módulos nunca gravam esses nós: o cache só afeta o que é exibido.
(function () {
  const BANCO = 'lamic-comercial-cache', LOJA = 'nos', VALIDADE = 24 * 60 * 60 * 1000;

  let _idb = null;
  function idb() {
    if (_idb) return _idb;
    _idb = new Promise((ok) => {
      try {
        const req = indexedDB.open(BANCO, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(LOJA);
        req.onsuccess = () => ok(req.result);
        req.onerror = () => ok(null);
        req.onblocked = () => ok(null);
      } catch (e) { ok(null); }
    });
    return _idb;
  }
  async function guardado(no) {
    const db = await idb();
    if (!db) return null;
    return new Promise((ok) => {
      try {
        const r = db.transaction(LOJA, 'readonly').objectStore(LOJA).get(no);
        r.onsuccess = () => ok(r.result || null);
        r.onerror = () => ok(null);
      } catch (e) { ok(null); }
    });
  }
  async function guardar(no, valor) {
    const db = await idb();
    if (!db) return;
    try { db.transaction(LOJA, 'readwrite').objectStore(LOJA).put(valor, no); } catch (e) {}
  }

  // lerNo(caminhoRelativoAoComercial) → Promise do valor (o DB.ler de cada módulo).
  // nos: ['exames', 'catalogo', ...]. forcar: ignora o cache (botão Atualizar).
  // Devolve { valores: {no: valor}, versoes } — versoes null quando não há carimbo legível.
  async function ler(lerNo, nos, opcoes = {}) {
    let versoes = null;
    try { versoes = (await lerNo('_versoes')) || null; } catch (e) { versoes = null; }
    const valores = {};
    await Promise.all(nos.map(async (no) => {
      const v = versoes ? versoes[no] : undefined;
      if (v != null && !opcoes.forcar) {
        const c = await guardado(no);
        if (c && c.v === v && Date.now() - c.em < VALIDADE) { valores[no] = c.dados; return; }
      }
      const dados = await lerNo(no);
      valores[no] = dados;
      // vazio não é guardado: pode ser leitura que falhou e voltou null (nunca fixar "sem dados")
      if (v != null && dados != null) guardar(no, { v, em: Date.now(), dados });
    }));
    return { valores, versoes };
  }

  // guardado/guardar/VALIDADE: usados pelo próprio Comercial (modulos/comercial/script/estado.js),
  // que valida a cópia pelo carimbo vindo da escuta de _versoes antes de usá-la.
  window.ComercialCache = { ler, guardado, guardar, VALIDADE };
})();
