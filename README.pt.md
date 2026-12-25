# FIFA 14 — Base real de olheiros + Editor de carreira

**Idiomas:** [中文](README.md) · [English](README.en.md) · [Español](README.es.md) · [日本語](README.ja.md) · **Português** · [Русский](README.ru.md) · [العربية](README.ar.md)

**Novo 2026-12-26:** [FIFA14 Plus: edição de números adicionada dentro da própria janela do FIFA14 (v0.11, sem segundo ícone; regras de números e escolha manual)](fifa14-apk-plus/README.md). APK: `fifa14-apk-plus/apk/fifa14-plus-v0.11.apk`. A assinatura muda; leia o README antes de instalar.

Este repositório contém duas partes independentes:

1. **Base de jogadores reais para olheiros** — substitui todos os 16.282 jogadores fictícios (`400000–416281`) da base original do FIFA 14 por jogadores profissionais reais (convocações de torneios 2014–2026 + notas FIFA15–FC26) e grava o potencial máximo histórico para os 1.826 jogadores já existentes na base original. Inclui dois arquivos `fifa.db` prontos e scripts de envio.
2. **App editor de carreira (2.6, com editor de atributos embutido)** — ferramenta flutuante para Android. No modo carreira aparece um botão **改** (editar), que pode ser ocultado e removido. Selecione um jogador, digite um número de camisa e o save de carreira é alterado diretamente; se o número estiver ocupado, os dois jogadores trocam de número. Desde a 2.1 os nomes são lidos em tempo real do `fifa.db` do tablet (sem índice embutido). Desde a 2.2 o editor de atributos/potencial abre na **lista do time atual da carreira** e pesquisa em todo o save. A versão 2.3 adiciona resumos de atributos por posição nas linhas do elenco, um editor de atributos agrupado como no FIFA14 em grade multicoluna com recomendações por posição, e um botão **收起键盘** (ocultar teclado) para fechar o teclado numérico. A versão 2.4 melhora a usabilidade após um teste real com adb + Android CLI: campos numéricos de 44dp com rótulos acessíveis, confirmação ao voltar com alterações não salvas, linha de estado persistente, 还原 (restaurar) devolve os valores da base, 清空 limpa a busca e a rolagem da lista é mantida; valores alterados ficam azuis. A versão 2.5 remove a exigência de root: com permissão de armazenamento, editar número e atributos funciona sem root; o root só é usado para forçar o fechamento e como alternativa. Verificado no aparelho via Android CLI (negando o root no Magisk) e no FIFA 14. A versão 2.6 adiciona um diálogo de **regras de proteção de camisas** (cada linha: idDoTime|númerosVagos|camisa=idDoJogador; p. ex. 47|3,6|2=206058) e um patch que desbloqueia transferências entre rivais no historicrivalries; consulte o detalhamento chinês da 2.6.

> Testado em um Xiaomi Mi Pad 4 com root (Magisk), Android 10, FIFA 14 original (pacote `com.ea.game.fifa14_row`). Para outros aparelhos ou pacotes, ajuste os caminhos nos scripts.

> Notas técnicas detalhadas (em chinês): [correção do índice ao vivo 2.1](docs/jersey_live_index_fix_20261224.md) · [lista de time do editor 2.2](docs/attr_team_list_20261224.md) · [Experiência de trabalho / lições de engenharia](docs/work_experience.md) · [Manual detalhado do app (chinês)](jersey-app/README.md) · [editor de atributos agrupado 2.3](docs/attr_editor_2_3_20261225.md) · [usabilidade 2.4 + teste com Android CLI](docs/attr_editor_2_4_20261225.md) · [pesquisa de número sem root 2.5](docs/nonroot_jersey_20261225.md) · [2.6 proteção de camisas / transferências entre rivais](docs/jersey_rules_20261225.md)

---

## Parte 1 — Base de jogadores reais para olheiros

### Arquivos

| Arquivo | Onde colocar no tablet |
|---|---|
| `scout/main_fifa.db` | `Android/data/com.ea.game.fifa14_row/data/cmn/fifa.db` |
| `scout/newdb_fifa.db` | `Android/data/com.ea.game.fifa14_row/data/cmn/New DB/fifa.db` |

Caminhos completos (`/sdcard` é `/data/media/0`):

```text
/sdcard/Android/data/com.ea.game.fifa14_row/data/cmn/fifa.db
/sdcard/Android/data/com.ea.game.fifa14_row/data/cmn/New DB/fifa.db
```

MD5:

```text
dfa2df76162b8fa0221b0bc727e758e8  main_fifa.db   (4,141,385 B)
11e2438f72f1c5966f26dc4033a29a6f  newdb_fifa.db  (4,742,345 B)
```

> Reconstrução completa de 2026-11-29: o conjunto de candidatos é deduplicado por Sofifa / data de nascimento / nome; os doadores são filtrados rigorosamente por posição real + identidade (data de nascimento + nome); potencial do doador ≤ potencial do jogador; a meta de habilidade atual é o Overall máximo histórico; jogadores de 4–9 anos têm o aniversário ajustado para 9,5 anos; nomes muito longos são encurtados. Auditoria e detalhes: [docs/scout_donor_fix_20261129.md](docs/scout_donor_fix_20261129.md). Depois desta reconstrução o mapeamento pid → jogador mudou em relação às bases antigas, então **é obrigatório começar uma nova carreira**.

### Envio em um clique (recomendado)

Requer `adb` no computador, tablet com root e FIFA 14 original instalado.

```bash
python tools/push_db.py --adb "C:\path\to\adb.exe"
```

O script para o FIFA 14 → envia as duas bases para `/data/local/tmp` → faz backup dos dois `fifa.db` existentes no tablet (com carimbo de tempo) → sobrescreve → restaura o uid/gid original e as permissões `664` → imprime o MD5 para conferência.

No macOS/Linux use `tools/push_db.sh`. Se copiar manualmente, mantenha o dono e as permissões originais.

### Observações

- **Saves de carreira antigos são incompatíveis com este conjunto de bases; é preciso criar uma nova carreira** (o mapeamento de pid mudou após a reconstrução de 2026-11-29). Saves antigos servem apenas para diagnóstico.
- As bases contêm apenas dados de jogadores (nome, nascimento, nacionalidade, posição, atributos, potencial…). Não incluem OBB nem texturas.
- `scout/assignment.csv` — lista completa dos 16.282 jogadores (pid, seção, nome, nascimento, nacionalidade, posição 2026, potencial, doador).
- `scout/scout_guide.md|csv` — listas de busca de olheiros por temporada × seção (considerando a regra de estreia aos 16 anos).
- `scout/FIFA14_球探球员_按年份板块.xlsx` — planilha antiga por ano/seção. Os dados definitivos são `scout_guide.csv` e `scout/assignment.csv`.
- `scout/ballon_verification.csv` — verificação jogador a jogador de 140 jogadores de nível Bola de Ouro.
- Os scripts de build estão em `scout/scripts/` (precisam de bases locais; ajuste os caminhos). Detalhes: [scout/SCOUT_BUILD.md](scout/SCOUT_BUILD.md), [docs/scout_full_notes.md](docs/scout_full_notes.md), [docs/scout_donor_fix_20261129.md](docs/scout_donor_fix_20261129.md).

### Problemas conhecidos (2026-11-29)

- **Travamento no fim da temporada não corrigido**: a base reparada ainda gera SIGSEGV na troca de temporada (corrupção de heap do allocator de `libFIFA14.so`), sem relação com os dados dos doadores. O tablet está testando um OBB v4 (`MAX_PER_TEAM_BUYS/SALES` 12→3) com carreira nova.
- **O mapeamento final pid → jogador difere das bases antigas**; carreiras antigas não podem continuar — crie uma nova carreira.
- Evidência completa, tabela de overall do save, OBB v4 e comandos de rollback: [docs/FIFA14_球探池与闪退修复_20261129.md](docs/FIFA14_球探池与闪退修复_20261129.md).

---

## Parte 2 — App editor de carreira (números de camisa, atributos, potencial)

APK: `jersey-app/apk/jersey-app.apk` (versão 2.5, versionCode 7). Manual detalhado em chinês: [jersey-app/README.md](jersey-app/README.md).

### O que o app faz

- Um único botão redondo **改** de 46 dp flutua sobre a tela, pode ser arrastado para qualquer lugar e lembra a posição. Toque para abrir o painel.
- O painel localiza automaticamente o **time atual da carreira** pelo cabeçalho do save e lista o elenco ordenado por número. Times e jogadores aceitam busca difusa; a busca de jogadores cobre todo o save e mostra o time de cada um; a de times ignora a ordem das palavras (`AC Milan` / `Milan AC` / `milan` funcionam).
- Toque em **改** ao lado de um jogador → digite um número 1–99 → confirme. Se o número estiver ocupado, os dois jogadores trocam (`已与 XXX 交换 a↔b`).
- **收起** oculta o painel e deixa só o botão. Toque longo no botão: **移除按钮** (restaura pela notificação), **恢复改号前的备份** ou **退出面板**.
- Antes da primeira gravação o save é copiado para `<save>.bak_jersey`. Toda gravação é relida e comparada byte a byte; qualquer diferença é reportada como erro.
- Depois de editar, volte à tela **Opções de carregamento** (读取选项) do jogo e recarregue a carreira; senão o jogo não relê o save. Não edite com a carreira carregada: o jogo sobrescreve o save ao sair.

### Requisitos, instalação e primeira execução

- Android 6+ com permissão de armazenamento (root opcional: sem ele dá para editar números e atributos; só forçar o fechamento exige root); permissão de sobreposição (solicitada na primeira execução); FIFA 14 original `com.ea.game.fifa14_row` com saves em `/sdcard/Android/data/com.ea.game.fifa14_row/SAVECAREER.*`. Testado em Mi Pad 4 (Android 10 / crDroid) com Magisk.
- Instalação: `python tools/install_app.py --adb adb`, ou `adb install -r jersey-app/apk/jersey-app.apk`.
- Abra **FIFA14 改号**; confirme que as três linhas de status indicam autorizado / em execução / ativado (已授权 / 运行中 / 已开启); toque em **开启改号面板**; volte ao modo carreira do FIFA 14.

### Editor de atributos / potencial (desde 2.0; lista do time na 2.2; 2.3 com grupos, recomendações, grade e teclado; 2.4 usabilidade) + 2.5 sem root
- Linhas da 2.3: cinco atributos relacionados à posição (GK → defesa, reflexos, posicionamento do goleiro, manejo, reações; demais → velocidade de sprint, aceleração + três sugestões da posição).
- Editor 2.3: 26 atributos agrupados como no FIFA14 (velocidade, finalização, passe, drible, defesa, físico, mental, goleiro) numa grade de até 4 colunas conforme a largura da tela (Mi Pad 4 na horizontal usa 4); o potencial fica na linha de controles superior. A linha `位置建议（RB 右后卫）· 优先修改：…` e as ★ laranja marcam os campos recomendados e mudam ao alterar o seletor de posição.
- Teclado e gravação 2.3: botão fixo **收起键盘**, a tecla ✓ do teclado (IME done) e tocar numa área vazia fecham o teclado numérico; `adjustResize` mantém a barra inferior acima do teclado.
- Usabilidade 2.4: campos numéricos de 44dp e rótulos clicáveis; ao voltar, confirma antes de descartar alterações; a linha inferior mostra `已改动 N 项 · 尚未保存` ou `已保存并校验…`; 还原 restaura os valores da base, 清空 limpa a busca e a rolagem é mantida. Testado com adb + Android CLI.
- 2.5 sem root: `SaveBackend` lê/escreve `SAVECAREER` diretamente com permissão de armazenamento (temporário+rename, backup e leitura de verificação byte a byte), com root como alternativa; o botão de iniciar não é mais bloqueado pela falta de root; sem root o app pede para voltar a «Opções de leitura» em vez de forçar o fechamento. Testado: De Sciglio #2→#99 visível na escalação do FIFA 14 com root negado.

- Abra pela tela principal: **打开改能力 / 潜力编辑器** (`AttrEditorActivity`). Desde a 2.1 vem no mesmo APK; não é preciso instalar o `attr-app` separado.
- Tela padrão na 2.2: **elenco do time atual da carreira** — número, nome, posição, potencial — ordenado por número; toque num jogador para editar. O cabeçalho mostra p. ex. `当前球队：Milan (id 47) · 23 人` e as contagens `主库 32564 人 / New DB 32565 人`.
- Ao digitar na busca, é feita uma busca difusa em todo o save (mostra o time de cada jogador); limpar volta ao time atual; **刷新** relê as bases e o save atual; Voltar da página de edição mantém o texto da busca.
- Jogadores gerados pela carreira e ausentes do `fifa.db` (p. ex. pid 213666) são marcados como **生涯生成球员**; ao tocar aparece `该球员是生涯生成球员，不在 fifa.db 中，无法改能力/潜力` e o editor não abre.
- Edição: 26 atributos (aceleração, agressividade, controle de bola, cruzamento, drible, finalização, faltas, cabeceio, passe longo, chutes de longe, marcação, compostura, posicionamento, potencial, reações, passe curto, força do chute, velocidade de sprint, resistência, força, desarme, consciência tática, defesa de mergulho, posicionamento do goleiro, manejo do goleiro, reflexos do goleiro), 12 posições (GK, RB, CB, LB, CDM, RM, CM, LM, LW, CAM, RW, ST). Informe um valor-alvo e toque em **全部补到目标值** (sobe os atributos abaixo do alvo); padrão 80. O overall é recalculado pelo próprio jogo.
- **Feche o FIFA 14 completamente antes de salvar.** O app edita cópias em memória das duas bases e grava a base principal e a New DB. O primeiro salvamento cria backup `.bak_attr` de cada uma; a gravação usa arquivo temporário e releitura byte a byte.
- Sem root o app grava diretamente com permissão de armazenamento em `/storage/emulated/0/Android/data/com.ea.game.fifa14_row/data/cmn/`; com root pode forçar o fechamento do FIFA 14 antes de salvar.
- Ler o time atual lê `SAVECAREER` diretamente com permissão de armazenamento (2.5: sem root; só recorre ao root se a leitura direta falhar).
- Estado de verificação: o editor agrupado da 2.3 foi verificado no Mi Pad 4 (Android 10): resumos de atributos no elenco, grade de 4 colunas, recomendações por posição e fechamento do teclado. A gravação foi verificada no aparelho com De Sciglio (pid 206058): alvo 80 → salvar nas duas bases → defesa 10→80, desarme 79→80, cruzamento 78→80, potencial 78→80, velocidade de sprint 85 inalterada; ambas as bases coincidiram. Depois as bases originais foram restauradas de `.bak_attr` e verificado o md5. O fluxo de gravação da 2.0 foi verificado antes em emulador Android 14 (Maignan). **O overall dentro do FIFA 14 não foi conferido após a edição.**

### Opcional: botão automático ao iniciar o jogo (módulo Magisk)

Instale `magisk-module/`; toda vez que o FIFA 14 inicia o botão **改** aparece sem precisar abrir o app antes. Veja [magisk-module/README.md](magisk-module/README.md); ele também explica por que o APK do jogo não foi modificado.

### Nota sobre a assinatura

A versão 2.1 passou a usar um novo certificado de assinatura (a keystore antiga foi perdida), então não é possível instalar por cima das versões antigas. Faça backup de `jersey.xml` (id do time, posição do botão flutuante), desinstale o app antigo, instale a 2.2 e conceda root de novo no Magisk. A nova keystore fica fora do repositório e nunca é commitada.

### Limitações conhecidas

- Só foi testado `com.ea.game.fifa14_row` e saves originais; outras versões exigem mudar `SaveBackend.DIR`.
- Os nomes vêm ao vivo das duas bases do aparelho; jogadores gerados pela carreira vêm do save. Só se o formato do save mudar e a análise falhar o app recorre a `pid N`.
- Faixa de números 1–99. As gravações do save rodam em thread de fundo; a interface lembra de recarregar a carreira.
- A edição de atributos de jogadores gerados pela carreira não é suportada de propósito (não há linha na base para editar).

## Principais lições de engenharia

- Verifique no jogo, não apenas no disco: releitura, CRC e permissões são necessários, mas não suficientes.
- Leia os dados do aparelho ao vivo: um índice embutido ficou desatualizado e errou o nome de 12.139 de 32.564 jogadores; a correção lê as bases do tablet em tempo de execução.
- Valide a identidade do doador por posição real + data de nascimento + nome; uma reconstrução muda o mapeamento de pid, então uma nova carreira é obrigatória.
- Recalcule o CRC do save, mantenha dono/permissões, faça backup antes e releia cada gravação.
- Cada correção deixa uma guarda executável; o verificado, o não verificado e o não feito são relatados separadamente.

Lições completas: [docs/work_experience.md](docs/work_experience.md) (chinês, com resumo em inglês).

---

## Estrutura do repositório

```text
scout/         bases da base de olheiros, lista completa, guias de olheiros, tabela de verificação, scripts
jersey-app/    código do app editor, script de build, APK assinado
magisk-module/ módulo Magisk: mostra o botão automaticamente ao iniciar o FIFA 14
tools/         push_db (enviar bases), verify_md5, patch_career_cpu (opcional), verify_live_index (guarda)
docs/          formato do save, pesquisa de números de camisa, notas da base de olheiros, lições de engenharia
```

Documentos principais: [docs/README.md](docs/README.md) (índice) · [docs/work_experience.md](docs/work_experience.md) (experiência de trabalho / lições, chinês com resumo em inglês) · [docs/save_format.md](docs/save_format.md).

## Aviso legal

Somente para uso pessoal offline. Tenha uma cópia legítima do jogo; alterar arquivos e saves envolve riscos — faça backup antes. Os arquivos de base são versões modificadas de dados originais do jogo; os direitos autorais pertencem aos titulares originais. Este repositório é apenas para troca técnica e uso pessoal.
