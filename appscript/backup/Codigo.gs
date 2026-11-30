/**
 * Dados LAMIC: backup do Realtime Database para o Google Drive.
 * Cada execução cria uma subpasta com um JSON por módulo, no formato aceito em
 * Administração › Backups › Recuperar (js/backup.js). Só lê o banco: nunca grava.
 *
 * Acesso: token OAuth da conta que executa o script, que precisa ter papel no projeto
 * Firebase "applamic" (Proprietário, Editor ou Administrador do Firebase Realtime Database).
 * As regras do banco não precisam mudar.
 *
 * MODULOS deve acompanhar a lista de js/backup.js.
 */
var PASTA_ID = '1Oe_3evoz0pQTWfPc2XecikL8pCiUoCdS';
var PROJETO = 'applamic';
var BANCO = 'https://applamic-default-rtdb.firebaseio.com';
var HORA_DIARIA = 2;                    // 0 a 23, fuso do appsscript.json
var LIMITE_BYTES = 40 * 1024 * 1024;    // o Apps Script aceita até 50 MB por arquivo

var MODULOS = {
  contas: ['meta', 'usuarios', 'privado', 'convites', 'logins', 'uids', 'cpfs'],
  portal: ['grupos', 'modulos', 'acesso_links', 'banners'],
  avisos: ['avisos', 'leituras'],
  feriados: ['feriados'],
  docs: ['docs'],
  rh: ['rh_acesso', 'rh_usuarios', 'rh_grupos', 'rh_funcionarios', 'rh_cargos', 'rh_unidades', 'rh_beneficios', 'rh_ausencias',
    'rh_ausencias_parciais', 'rh_asos', 'rh_cats', 'rh_demissoes', 'rh_treinamentos', 'rh_promocoes', 'rh_transferencias', 'rh_disciplinares',
    'rh_folha', 'rh_banco_horas', 'rh_banco_horas_quitacoes', 'rh_banco_horas_fechamentos', 'rh_extra_banco', 'rh_liberacoes', 'rh_decimos',
    'rh_parametros', 'rh_imagens', 'rh_receitas'],
  unilamic: ['uniadmin'],
  auditoria: ['auditoria'],
  agenda: ['agenda'],
  vacinas: ['vacinas'],
  comercial: ['comercial', 'comercial_acesso'],
  convenios: ['convenios'],
  manutencao: ['manutencao'],
  temperatura: ['temperatura'],
  propagandismo: ['propagandismo'],
  log: ['auditoria_log']                // somente download: o portal não recupera o log
};

/** Execute uma vez: autoriza o script, testa os acessos e agenda o backup diário. */
function instalar() {
  DriveApp.getFolderById(PASTA_ID).getName();
  lerNo_('meta');
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'fazerBackup') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('fazerBackup').timeBased().everyDays(1).atHour(HORA_DIARIA).create();
  console.log('Backup diário agendado. Execute fazerBackup para gerar o primeiro agora.');
}

/** Gera o backup completo. Pode ser executada manualmente. */
function fazerBackup() {
  var trava = LockService.getScriptLock();
  if (!trava.tryLock(1000)) throw new Error('Já existe um backup em andamento.');
  try {
    var carimbo = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd_HH-mm-ss');
    var nome = 'backup_lamic_' + carimbo;
    var pasta = DriveApp.getFolderById(PASTA_ID).createFolder('INCOMPLETO_' + nome);
    var erros = [];
    Object.keys(MODULOS).forEach(function (id) {
      try { salvarModulo_(pasta, id, carimbo); } catch (e) { erros.push(id + ': ' + e.message); }
    });
    // Com erro a pasta segue marcada como INCOMPLETO e o Google avisa a falha do gatilho por e-mail.
    if (erros.length) throw new Error('Backup incompleto.\n' + erros.join('\n'));
    pasta.setName(nome);
    console.log('Backup concluído: ' + pasta.getUrl());
  } finally {
    trava.releaseLock();
  }
}

/** Módulo grande vira vários arquivos (_parte2, _parte3...): recupere todos. "contas" nunca é dividido. */
function salvarModulo_(pasta, id, carimbo) {
  var partes = [], bytes = 0, n = 0;
  function gravar() {
    if (!partes.length) return;
    n++;
    var texto = '{"formato":"lamic-backup","versao":1,"projeto":' + JSON.stringify(PROJETO) +
      ',"gerado_em":' + Date.now() + ',"por":"Apps Script","modulos":{' + JSON.stringify(id) + ':{' + partes.join(',') + '}}}';
    pasta.createFile(Utilities.newBlob(texto, 'application/json',
      'backup_lamic_' + id + '_' + carimbo + (n > 1 ? '_parte' + n : '') + '.json'));
    partes = []; bytes = 0;
  }
  MODULOS[id].forEach(function (no) {
    var r = lerNo_(no);
    if (id !== 'contas' && bytes + r.bytes > LIMITE_BYTES) gravar();
    partes.push(JSON.stringify(no) + ':' + r.texto);   // texto original do banco, sem reconversão
    bytes += r.bytes;
  });
  gravar();
}

function lerNo_(no) {
  var ultimo = '';
  for (var i = 0; i < 3; i++) {
    if (i) Utilities.sleep(2000 * i);
    var r;
    try {
      r = UrlFetchApp.fetch(BANCO + '/' + no + '.json', {
        headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
        muteHttpExceptions: true
      });
    } catch (e) { ultimo = e.message; continue; }
    var cod = r.getResponseCode();
    if (cod === 200) {
      var texto = r.getContentText('UTF-8');
      JSON.parse(texto);   // resposta truncada ou inválida não vira backup
      return { texto: texto, bytes: r.getContent().length };
    }
    if (cod === 401 || cod === 403) {
      throw new Error('Sem acesso a "' + no + '" (' + cod + '). Confira o papel desta conta no projeto ' + PROJETO + ' e os escopos do appsscript.json.');
    }
    ultimo = 'HTTP ' + cod + ' ' + r.getContentText().slice(0, 200);
  }
  throw new Error('Falha ao ler "' + no + '": ' + ultimo);
}
