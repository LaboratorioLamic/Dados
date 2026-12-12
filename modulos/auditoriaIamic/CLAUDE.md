# Gestão Operacional (auditoriaIamic)

Tutoriais: [Tutorial.md](Tutorial.md).

## Central de treinamento

- O catálogo fica em `script/tutoriais.js` (fonte de verdade) e é descrito em `Tutorial.md`.
  O motor do passo a passo e o modo simulação estão em `script/tutorial.js`; o estilo em `css/tutorial.css`.
  É o mesmo modelo do módulo Comercial (`modulos/comercial/script/tutorial.js`).
- Cada tutorial declara as abas que exige (`abas`) e, se ensina a criar ou editar, a regra extra (`permitido`),
  usando as funções de permissão do módulo (`userAllowedTabs`, `userCanEditCards`, `userCanEditOc`,
  `userCanEditRnc`, `userCanManageReu`). Usuário sem a permissão não vê o tutorial.
- **Depois de alterar uma tela ou fluxo coberto por um tutorial, pergunte ao usuário se pode
  atualizar o tutorial. Não atualize sem a resposta**: o processo pode ainda estar em desenvolvimento.
- Tela ou ação nova: sugira um tutorial e pergunte se deve ser criado.
- Ao atualizar: edite `script/tutoriais.js`, rode `node ferramentas/gerar-tutorial-md.js` na pasta do módulo
  para refazer o `Tutorial.md` e troque a data de revisão no topo dele.
