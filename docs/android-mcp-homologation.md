# Homologação Android MCP, voz e widget

Este guia trata especificamente do **Android MCP (Jetpack AppFunctions)**. O **MCP Server remoto do backend também já está implementado e implantado**, mas é cadastrado no Google como outro Connected App, do tipo MCP server. São duas conexões diferentes e devem ser homologadas separadamente.

## Não confundir as duas integrações

| Integração | Onde está implementada | O que o Gemini consegue fazer | Publicação |
|---|---|---|---|
| Android MCP / AppFunctions | Aplicativo Android | Abrir a tela nativa de lançamento por voz | AAB no Google Play + Connected App Android MCP |
| MCP Server | Backend CifraWealth | Consultar categorias, criar categorias, registrar transações, consultar transações e obter resumo financeiro, após autorização | Endpoint HTTPS + OAuth/PKCE + Connected App do tipo MCP Server |

O servidor MCP é chamado diretamente pelo Gemini e não depende da AppFunction Android. A AppFunction existente não deve ser ampliada para receber parâmetros financeiros: ela continua apenas abrindo a tela de voz, onde a pessoa revisa e salva a movimentação. A ajuda dentro do app descreve essa diferença para evitar que o usuário confunda os recursos.

Este documento continua focado na homologação Android: AAB, Play Console, AppFunctions e o fluxo de voz/widget. Para configurar e testar o servidor MCP remoto, siga o guia de publicação mantido no repositório Backend: `docs/gemini-connected-app-mcp.md`.

## Estado funcional já implementado

- O app expõe a AppFunction Android `openVoiceTransactionEntry`. Ela abre `cifrawealth://assistente-voz` e não recebe nem devolve valores, descrições, categorias, saldos ou histórico.
- A fala é capturada pelo serviço de reconhecimento configurado no Android. O CifraWealth interpreta a frase no app, preenche um rascunho e exige que a pessoa revise e confirme o lançamento.
- O widget Android exibe até quatro favoritos fixos. Um toque agenda o envio em segundo plano; o backend recupera o valor e a categoria do favorito salvo e valida seu fingerprint.
- O envio do widget usa sessão própria, armazenamento cifrado com Android Keystore, WorkManager e chave de idempotência. A operação não depende de o usuário abrir o app depois do toque.
- O MCP Server remoto oferece as ferramentas de categorias, criação de categorias e transações, consulta de transações e resumo financeiro. A disponibilidade no Gemini ainda depende da configuração, dos testes e da aprovação/publicação do Connected App do tipo MCP server no Google.

**Limite importante:** atualmente a AppFunction Android pode abrir a captura de voz no CifraWealth. Ela não cria nem salva a transação por conta própria; a revisão e o salvamento acontecem no app após a confirmação do usuário. O widget é um recurso Android separado, não uma AppFunction chamada pelo Gemini.

## Testes automatizados da integração Android MCP

Na raiz do repositório, execute os testes de contrato e deep link:

```bash
npm ci
npm run test:android-mcp
```

Para validar também o projeto nativo gerado pelo Expo e a compilação Android:

```bash
npx expo prebuild --platform android --no-install
cd android
./gradlew assembleDebug --no-daemon
cd ..
npm run test:android-mcp:build
```

No Windows PowerShell, use `android\\gradlew.bat assembleDebug --no-daemon` a partir da raiz, em vez do comando com `./gradlew`.

A suíte verifica que:
- `openVoiceTransactionEntry` não recebe parâmetros financeiros e retorna um `PendingIntent` imutável;
- o destino do `PendingIntent` é `cifrawealth://assistente-voz`;
- os links de voz, nova transação e favoritos são interpretados corretamente;
- o prebuild registra o serviço AppFunctions, as permissões, os metadados e as dependências AndroidX/KSP.

O GitHub Actions executa esses testes automaticamente em cada Pull Request e também compila o APK de debug.

**Esses testes validam o lado Android do aplicativo. Eles não aprovam nem testam o Connected App MCP remoto do backend.** Para esse outro fluxo, use o modo de desenvolvedor do Gemini e a conta de teste configurada no Connected Console, conforme `docs/gemini-connected-app-mcp.md` no repositório Backend.

## Pré-requisitos no Google

1. A conta de desenvolvedor precisa ter acesso à prévia do Connected Apps e um administrador deve aceitar os termos da plataforma.
2. O app Android precisa existir no Google Play Console, na mesma conta de desenvolvedor usada no Connected Console. A página da loja padrão deve ter ícone e idiomas configurados. O direcionamento por país/idioma da página da loja influencia a disponibilidade do app conectado.
3. Use as páginas públicas do frontend para a Política de Privacidade e os Termos de Serviço:
   - Política de Privacidade: https://cifrawealth.vercel.app/politica-de-privacidade
   - Termos de uso: https://cifrawealth.vercel.app/termos-de-uso
   Antes de preencher o Connected Console, confirme que ambas retornam HTTP 200 sem login e que o deployment da Vercel já contém os textos de voz e widget da PR de frontend. Não use páginas que exijam login.
4. Prepare um ícone quadrado de 512 × 512 px em PNG ou JPEG, com até 1 MB.
5. O aparelho de homologação precisa ser Android 16 (API 36) ou superior para descobrir e executar AppFunctions. O projeto Expo SDK 58 compila com compileSdk 37.

O tipo Android MCP e a categoria do Connected App são escolhas de criação. Confirme o app do Play e a categoria antes de concluir, pois a vinculação e a categoria não são livremente alteráveis depois.

## Texto sugerido para os detalhes públicos

Use o nome exato que será registrado no Connected Console. Os prompts abaixo usam @CifraWealth como nome de exemplo.

**Descrição (uma frase, até 30 palavras):**

> Registre receitas e despesas por voz, revise os detalhes no aplicativo e mantenha seu controle financeiro atualizado.

**Capacidades (mínimo de três):**

- Iniciar um lançamento financeiro por voz dentro do aplicativo.
- Revisar descrição, valor, tipo e categoria antes de salvar.
- Registrar receitas e despesas após a confirmação do usuário.

Essas capacidades descrevem o fluxo do aplicativo. Não as apresente como três ferramentas independentes do Gemini: a AppFunction publicada hoje é `openVoiceTransactionEntry`, que abre a tela de voz.

**Prompts de exemplo (mínimo de três):**

- @CifraWealth iniciar um lançamento por voz para uma despesa.
- @CifraWealth abrir o lançamento por voz para registrar uma receita.
- Abra o CifraWealth para eu ditar uma movimentação e revisar os dados antes de salvar.

A orientação do Google exige pelo menos três capacidades e três prompts; ao menos dois prompts devem começar com @NomeDoApp, e pelo menos um deve mencionar o app naturalmente sem o prefixo.

## Build Android App Bundle

O perfil homologation foi incluído no eas.json para produzir um AAB assinado e destinado à distribuição pela loja:

    eas build --platform android --profile homologation

Antes de iniciar o build:

1. Consulte no Play Console o último versionCode enviado para esse pacote.
2. Como o projeto usa appVersionSource: local, atualize android.versionCode no app config para um número maior que o último enviado. Não reutilize um código de versão já enviado.
3. Confirme que o ambiente EAS preview usado pelo perfil contém a URL pública HTTPS da API e os Client IDs OAuth corretos.
4. Guarde o AAB gerado e o número de versão correspondente. O APK de debug do CI é útil para compilação, mas não substitui o AAB exigido pela publicação no Play.

## Ordem obrigatória no Connected Console

1. Crie o Connected App, aceite os termos (com uma conta administradora), escolha a categoria adequada e selecione o tipo Android MCP.
2. Vincule o app do Google Play correto.
3. Preencha e **salve os detalhes públicos antes de enviar o AAB**: nome, ícone, descrição, capacidades, prompts, URL da Política de Privacidade e URL dos Termos de Serviço. Se enviar o bundle primeiro, pode ser necessário excluí-lo e reenviá-lo ou gerar outro com versionCode maior.
4. No Play Console, abra a faixa de teste interno e crie ou edite um rascunho de release. Envie o AAB.
5. Na área de detecção de AppFunctions, confira nome do Connected App, versionCode, quantidade de ferramentas detectadas, idiomas e países. A função esperada é openVoiceTransactionEntry. Resolva todas as verificações bloqueantes antes de enviar.
6. Selecione Submit connected app. Durante ciclos de ajuste, mantenha o release do Play como rascunho; publicar o release trava o versionCode do bundle enviado.
7. Adicione os mesmos testadores com contas @gmail.com no Connected Console e na faixa de teste correspondente do Google Play.
8. Instale pela faixa de teste o build cujo versionCode coincide com a versão enviada ao Connected Console. Testar uma APK antiga ou um bundle diferente não valida a integração submetida.

## Matriz de homologação — voz e Gemini

- [ ] No Android 16+, o comando ADB abaixo lista CifraWealthAppFunctionService#openVoiceTransactionEntry.
- [ ] O prompt explícito @CifraWealth iniciar um lançamento por voz para uma despesa abre o CifraWealth diretamente na captura de voz.
- [ ] O prompt natural sem @ também é reconhecido conforme os exemplos cadastrados.
- [ ] Conceder e negar a permissão de microfone produz estados claros; ausência de serviço de fala mostra erro recuperável.
- [ ] Testar valores como 32,50 reais, R$ 1.500,75 e frases com quantidade e valor, como “comprei 2 cafés por 15,90 reais”.
- [ ] O rascunho apresenta descrição, valor e tipo corretos; a pessoa escolhe/confere a categoria, revisa os campos e só então salva.
- [ ] Confirmar que o áudio não é enviado pelo CifraWealth ao backend.

## Matriz de homologação — widget Android

- [ ] Após login, adicionar manualmente o widget à tela inicial do Android e confirmar que ele apresenta os favoritos configurados (máximo de quatro).
- [ ] Criar, editar e remover favoritos atualiza o conteúdo do widget.
- [ ] Um toque com rede disponível gera uma única transação confirmada sem abrir a interface principal.
- [ ] Toque offline permanece em fila; ao retornar a rede, o WorkManager conclui o envio sem duplicar a movimentação.
- [ ] Alterar/remover um favorito enquanto existe tarefa pendente não registra dados antigos ou inesperados; a API rejeita fingerprint desatualizado.
- [ ] Sessão expirada/revogada mostra orientação para abrir o app e reconectar.
- [ ] Logout apaga os dados locais cifrados e revoga a sessão remota quando existe conexão.
- [ ] Testar toques repetidos rapidamente e confirmar que a proteção contra duplicidade permanece efetiva.

## Comandos de diagnóstico no aparelho

Listar as AppFunctions registradas:

    adb shell cmd app_function list-app-functions --package com.cifrawealth.app

Abrir diretamente a tela de voz, sem depender do Gemini:

    adb shell am start -a android.intent.action.VIEW -d "cifrawealth://assistente-voz" com.cifrawealth.app

Para validar Gemini, use o app Gemini em um aparelho Android com a conta Gmail adicionada às duas listas de testadores. O Developer Mode da versão web do Gemini não testa Android MCP.

## Publicação

Depois da homologação, promova o mesmo AAB validado (ou um AAB posterior com versionCode maior) para a faixa de produção. A revisão do Connected App ocorre junto da revisão do release do Google Play; o recurso só fica disponível ao público após a aprovação e a distribuição de produção.

## Referências oficiais

- [Adicionar AppFunctions ao aplicativo](https://developer.android.com/ai/appfunctions/add-appfunctions)
- [Criar e gerenciar Connected Apps](https://developer.android.com/ai/appfunctions/create-manage-connected-apps)
- [Versões do AndroidX AppFunctions](https://developer.android.com/jetpack/androidx/releases/appfunctions)
- [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/)
- [Gerenciar versões do app no Expo](https://docs.expo.dev/build-reference/app-versions/)
