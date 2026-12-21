# Plano de emergência: mudar o Dados LAMIC do `applamic` para o `dados-lamic`

Use este plano se o banco `applamic` for desativado ou ficar inacessível (cota estourada, restrição da conta Google). Ele leva os dados de todos os módulos e os cadastros de usuários para o Realtime Database do projeto `dados-lamic` e cria de novo a conta de acesso de cada usuário com a senha padrão.

Tempo estimado: 1 a 2 horas, fora do expediente.

## O que vai e o que não vai

| Vai | Não vai (e por quê) |
|---|---|
| Todos os nós dos módulos do portal (Avisos, Documentos, RH, UniLAMIC, Gestão Operacional, Agenda, Vacinas, Comercial, Convênios, Manutenção, Temperatura, Canal do Cliente, Propagandismo, log) | **Senhas**: ficam no Firebase Auth do `applamic` e não podem ser lidas. Todos recebem a senha padrão e trocam no 1º acesso. |
| Perfis, grupos e permissões, CPFs e convites | **Anexos do Firebase Storage** da Gestão Operacional (bucket `applamic`): os links antigos funcionam enquanto o projeto `applamic` existir; os anexos novos vão para o bucket do `dados-lamic`. |
| | **Gravações feitas depois do backup**: por isso o sistema fica fechado entre o passo 1 e o passo 7. |

## Pré-requisitos

- Uma conta Google com acesso de **Proprietário** ao projeto `dados-lamic` que **não** esteja com restrição do Google Cloud. A conta do laboratório está restrita desde 21/12/2026: confira antes se ela abre o console do `dados-lamic`.
- O portal ainda abrindo com o `applamic` para gerar o backup (passo 1). Se o `applamic` já tiver caído, use o backup mais recente do Google Drive gerado pelo Apps Script (`appscript/backup`). Ele tem o mesmo formato, mas vem em um arquivo por módulo: junte-os num só antes do passo 4.
- Node.js instalado no computador (já usado pelo Firebase CLI).

## Passo a passo

### 1. Fechar o sistema e baixar o backup do `applamic`
1. Avise a equipe e peça para fecharem o portal.
2. Entre no portal como administrador: **Administração › Backups › Baixar todos os módulos**.
3. Guarde o arquivo `backup_lamic_*.json` fora do Git (ele tem CPFs).

### 2. Guardar o que existe hoje no `dados-lamic`
No console do `dados-lamic`, abra **Realtime Database › Dados › ⋮ › Exportar JSON** e guarde o arquivo. A importação do passo 5 substitui o banco inteiro.

### 3. Preparar o Auth do `dados-lamic`
1. **Authentication › Método de login**: ative **E-mail/senha**.
2. **Authentication › Configurações › Domínios autorizados**: adicione `laboratoriolamic.github.io`.
3. **Authentication › Usuários › Adicionar usuário** (administrador inicial):
   - e-mail: `<seu login>.0@dados-lamic.app` (ex.: `pedro.0@dados-lamic.app`);
   - senha: a senha padrão.
   - Se o e-mail já existir, use `.1` no lugar de `.0` (e `--v 1` no passo 4).
4. Copie o **UID** da conta criada.

### 4. Montar o banco a partir do backup
No terminal, na pasta do repositório:

```
node firebase/migracao/montar-banco.js caminho\backup_lamic_XXXX.json --admin pedro --uid <UID copiado> --saida banco-novo.json
```

O script confere o arquivo e mostra os nós, o total de usuários e o administrador inicial. Ele só lê o backup e grava `banco-novo.json`, sem acessar o Firebase.

### 5. Importar no `dados-lamic`
1. **Realtime Database › Dados › ⋮ › Importar JSON**: escolha `banco-novo.json` e confirme.
2. **Realtime Database › Regras**: cole o conteúdo de `firebase/database.rules.json` e publique. Se o CLI estiver logado com uma conta de acesso, o equivalente é:
   ```
   cd firebase
   firebase deploy --only database --project dados-lamic
   ```

### 6. Apontar o portal para o `dados-lamic`
```
node firebase/migracao/trocar-projeto.js applamic dados-lamic            (mostra o que muda)
node firebase/migracao/trocar-projeto.js applamic dados-lamic --aplicar  (grava)
```
Troca a configuração do Firebase em 23 arquivos e sobe a versão do cache do portal. Confira com `git diff --stat`, faça o commit e o push. O GitHub Pages publica em 1 a 2 minutos.

### 7. Recriar as contas de todos os usuários
1. Abra o portal (Ctrl+F5) e entre com o seu login e a senha padrão. O portal pede uma senha nova.
2. **Administração › Backups › Lista de usuários › Importar lista**: escolha o **mesmo** `backup_lamic_*.json` do passo 1.
3. Na prévia, confira se cada usuário aparece como "criar". A caixa **"Incluir usuários inativos"** vem marcada; desmarque-a se não quiser criar acesso para quem está inativo.
4. Em **Senha provisória**, digite a senha padrão. Digite SIM e importe.
5. Ao terminar, o portal baixa `mapa_uids_*.json`: guarde junto com o backup.
6. Se o Firebase limitar a criação de contas ("aguarde cerca de 1 hora"), rode a importação de novo depois: ela continua de onde parou.

Cada usuário entra com o próprio login e a senha padrão, e o portal obriga a trocar a senha (e a informar o CPF, se faltar) no 1º acesso.

### 8. Fora deste repositório
- **Scripts do Google Apps Script** que conferem o login do portal: hoje aceitam só o projeto `applamic`. Troque o projectId para `dados-lamic` em cada um (endereços em `js/config.js` `driveEndpoint`, `modulos/auditoriaIamic/script/upload.js`, `modulos/auditoriaIamic/script/ocorrencias.js`, `modulos/comercial/script/drive.js`, `modulos/conveniosIamic/index.html`, `modulos/curricuIoIamic/js/firebase-config.js`, `modulos/manutencao/upload.js`, `modulos/respIamic/js/upload.js`). Até isso ser feito, anexos e envios ao Drive falham; o resto do portal funciona.
- **Backup diário** (`appscript/backup/Codigo.gs`): o passo 6 já trocou `PROJETO` e `BANCO` no arquivo. Cole o código novo no projeto do Apps Script e execute `instalar` com uma conta que tenha acesso ao `dados-lamic`.

### 9. Conferir
- Abra cada módulo com um usuário comum e com um administrador.
- Crie e edite um registro de teste e confira no console do `dados-lamic`.
- Apague `banco-novo.json` do computador.

## Voltar atrás
- Antes do push: `git checkout -- .`
- Depois do push: `node firebase/migracao/trocar-projeto.js dados-lamic applamic --aplicar`, depois commit e push. O que foi gravado no `dados-lamic` nesse meio tempo fica lá e não volta sozinho para o `applamic`.

## Observações
- O `dados-lamic` tem cota própria (plano Spark: 10 GB de download por mês, 1 GB armazenado, 100 conexões simultâneas). As otimizações de leitura do portal valem para ele também.
- A senha padrão não fica registrada neste repositório, que é público: a pessoa que executa digita a senha nos passos 3 e 7.
