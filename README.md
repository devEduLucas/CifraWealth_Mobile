# CifraWealth Mobile 📱

Aplicativo mobile de gestão financeira pessoal e controle patrimonial desenvolvido em **React Native + Expo**, compartilhando 100% da regra de negócio, contratos de API e identidade visual com o **CifraWealth Web**.

---

## 🎨 Consistência de Design & Tokens (Figma -> Mobile)

| Token | Valor Hex | Uso no App |
|---|---|---|
| `background` | `#0A0F1D` | Fundo principal da tela (Dark Canvas) |
| `surface` | `#111827` | Cartões e painéis principais |
| `surfaceElevated` | `#1F2937` | Inputs, abas ativas, botões secundários |
| `border` | `#374151` | Bordas e divisores |
| `primary` / `positive` | `#10B981` | Acento esmeralda, receitas, saldos positivos |
| `negative` | `#EF4444` | Despesas, alertas e saídas |
| `warning` | `#F59E0B` | Metas financeiras e avisos |
| `text` | `#F9FAFB` | Tipografia primária |
| `textMuted` | `#9CA3AF` | Subtítulos e rótulos secundários |

---

## 🚀 Como Executar o App Mobile

### 1. Pré-requisitos
- Node.js 18+ instalado
- Dependências instaladas com `npm ci`
- Aplicativo **Expo Go** para fluxos compatíveis ou emulador Android Studio
- Backend local iniciado na porta 3000 ou URL pública configurada

### 2. Instalação das Dependências

Na raiz do repositório:

```bash
npm ci
```

### 3. Configurar a Conexão com o Backend

O cliente HTTP usa `EXPO_PUBLIC_API_URL`, quando definida. Sem essa variável, o app utiliza estes endereços locais:

- **Emulador Android:** `http://10.0.2.2:3000/api` (acessa o localhost do computador).
- **iOS Simulator ou Web no computador:** `http://localhost:3000/api`.
- **Celular Android físico:** informe o IP local do computador na rede Wi-Fi, por exemplo `http://192.168.1.10:3000/api`.

No Git Bash do Windows, para iniciar o Expo em um celular físico, substitua o IP pelo endereço IPv4 do computador:

```bash
EXPO_PUBLIC_API_URL=http://192.168.1.10:3000/api npx expo start
```

O celular e o computador precisam estar na mesma rede, e o firewall do Windows deve permitir conexões na porta 3000. Não coloque IPs locais ou segredos em arquivos versionados.

O perfil EAS `preview` já define a URL HTTPS pública do backend de produção. Essa configuração é independente do fallback usado durante o desenvolvimento local.

### 4. Iniciar o App

```bash
npx expo start
```

Use `a` para abrir no emulador Android ou leia o QR Code com um dispositivo compatível.

---

---

## 📁 Estrutura de Pastas Profissional

```
cifra_mobile/
├── App.tsx                     # Ponto de entrada com Providers
├── app.json                    # Configuração Expo / Branding
├── package.json
└── src/
    ├── components/             # Componentes modulares reutilizáveis
    │   └── common/             # Button, Card, Input, Header, Badge
    ├── hooks/
    │   └── useAuth.ts          # Gerenciamento de sessão e token
    ├── navigation/
    │   ├── AppNavigator.tsx
    │   ├── AuthNavigator.tsx   # Login, Cadastro, Recuperar Senha
    │   ├── TabNavigator.tsx    # Abas principais (Home, Transações, etc)
    │   └── RootNavigator.tsx   # Controle de rota protegida / pública
    ├── screens/
    │   ├── Auth/
    │   ├── Dashboard/          # Saldo, receitas, despesas, atalhos
    │   ├── Transactions/       # Listagem com filtro e nova transação
    │   ├── Categories/         # Categorias com paleta de cores
    │   ├── Goals/              # Metas com progresso e aportes
    │   ├── Reports/            # Relatórios mensais e acumulados
    │   └── Profile/            # Perfil do usuário e status do servidor
    ├── services/
    │   ├── api.ts              # Cliente HTTP sem mock (100% backend)
    │   ├── config.ts           # URL da API
    │   └── storage.ts          # Persistência de token no SecureStore
    ├── theme/                  # Paleta, espaçamentos e tipografia
    └── types/                  # Tipos TypeScript alinhados ao Prisma
```

---

## 🔒 Endpoints Consumidos (Sem Mocks)

* `POST /auth/login`
* `POST /users/register`
* `POST /auth/forgot-password`
* `POST /auth/reset-password`
* `GET /dashboard`
* `GET /transactions`
* `POST /transactions`
* `DELETE /transactions/:id`
* `GET /categories`
* `POST /categories`
* `DELETE /categories/:id`
* `GET /goals`
* `POST /goals`
* `POST /goals/:id/contribute`
* `DELETE /goals/:id`
* `GET /reports/monthly?ano=...`
* `GET /users/profile`


## Lançamento rápido

A tela de Transações aceita links internos para abrir diretamente o formulário, com o tipo já selecionado:

```text
cifrawealth://nova-transacao?tipo=despesa
cifrawealth://nova-transacao?tipo=receita
```

O formulário abre com o teclado numérico no campo de valor e sugere a categoria mais recentemente utilizada para aquele tipo de movimentação. O envio usa o endpoint autenticado `POST /transactions` com o cabeçalho `Idempotency-Key`, para que uma nova tentativa após falha de rede não crie uma duplicata.

O mesmo formulário também pode ser preenchido por voz pelo botão **Preencher por voz**. O reconhecimento em português prepara um rascunho local com tipo, descrição e valor; o usuário revisa e escolhe a categoria antes de salvar. O áudio não é enviado ao backend do CifraWealth.

## Lançamento por voz

Na tela **Transações**, abra **Nova Transação** e toque em **Preencher por voz**. Autorize o microfone e dite uma movimentação por vez, por exemplo:

- “Gastei 32 reais no almoço”.
- “Recebi mil e quinhentos reais de salário”.
- “Paguei 89,90 reais de conta de luz”.

O reconhecimento usa `pt-BR` e o serviço de voz configurado no aparelho. A interpretação local identifica receita/despesa, valor e descrição. Frases ambíguas ou sem valor/descrição pedem uma nova tentativa. A fala nunca cria uma transação automaticamente: o resultado volta ao formulário editável, onde a pessoa revisa a categoria e confirma o salvamento. É necessário gerar um novo binário nativo depois de adicionar o módulo e as permissões de microfone/reconhecimento.

## Login com Google no Android

O login Android usa um redirect URI nativo derivado do Client ID Android: `com.googleusercontent.apps.<client-id>:/oauthredirect`. O esquema reverso correspondente precisa permanecer em `expo.scheme` no `app.json`, e o Client ID deve corresponder ao OAuth Client Android configurado para o package `com.cifrawealth.app`.

Depois de alterar o esquema ou os Client IDs, execute `npx expo prebuild --clean --platform android` e gere um APK novo pelo EAS. O backend deve aceitar o Client ID que assina o ID token em `GOOGLE_CLIENT_ID` (lista separada por vírgulas, incluindo Web e Android quando ambos são usados). Nunca inclua segredo OAuth no aplicativo.

## Widget Android — Lançamento rápido

O projeto inclui um widget Android nativo, registrado por um config plugin local. O widget apresenta os atalhos **+ Despesa** e **+ Receita**, sem exibir saldos ou qualquer informação financeira na tela inicial.

### Como o widget funciona nesta primeira versão

- Ao tocar em **+ Despesa** ou **+ Receita**, o Android abre o CifraWealth diretamente no formulário de Lançamento Rápido do tipo escolhido.
- O campo de valor recebe foco automaticamente.
- O formulário sugere a última categoria utilizada daquele tipo.
- Esta versão básica abre o formulário com o tipo de movimentação escolhido. Para lançamentos sem abrir o app, use a versão de favoritos descrita na seção seguinte.

### Gerar e instalar

O widget exige um novo binário Android. Ele não aparece no Expo Go nem em APKs gerados antes da inclusão do config plugin.

```bash
npx expo prebuild --platform android
eas build -p android --profile preview
```

Depois de instalar o novo APK:
1. Pressione e segure uma área vazia da tela inicial do Android.
2. Abra **Widgets**.
3. Procure **CifraWealth - Lançamento rápido**.
4. Arraste o widget para a tela inicial.

### Teste via ADB

```bash
adb shell am start -W -a android.intent.action.VIEW -d "cifrawealth://nova-transacao?tipo=despesa" com.cifrawealth.app
adb shell am start -W -a android.intent.action.VIEW -d "cifrawealth://nova-transacao?tipo=receita" com.cifrawealth.app
```


## Widget Android — favoritos com registro em segundo plano

O widget agora oferece até quatro favoritos configuráveis. Cada favorito define nome curto, descrição, valor fixo, receita/despesa e categoria. Com a sessão do widget ativa, tocar em um favorito agenda a criação de uma transação confirmada por WorkManager, sem abrir a interface do app.

**Segurança:** o app provisiona uma credencial exclusiva do widget (não é o JWT normal do login). O backend guarda apenas o hash e limita a credencial às operações específicas do widget pertencentes à conta. A sessão não expira por inatividade: permanece válida mesmo que o app fique fechado por dias ou meses, até ser revogada no logout, na alteração das credenciais da conta (redefinição de senha ou vínculo inicial com Google) ou na exclusão da conta. O Android guarda o segredo e os dados do widget cifrados com AES-GCM usando chave Android Keystore. O logout revoga a sessão no servidor e limpa o segredo local.

**Offline:** quando não há conexão, WorkManager aguarda conectividade e tenta novamente com backoff. A tarefa mantém o snapshot e a chave de idempotência da ação original. Se o favorito for editado antes da sincronização, o backend detecta a mudança e rejeita a ação em vez de registrar valores diferentes.

**Configuração:** defina `EXPO_PUBLIC_API_URL` no EAS com a URL HTTPS pública da API, incluindo `/api`. Após instalar o APK com o novo módulo:
1. Entre no CifraWealth.
2. Acesse Transações e toque no ícone de estrela.
3. Configure até quatro favoritos.
4. Adicione ou atualize o widget na tela inicial.
5. Toque em um favorito; o app não precisa abrir.

A execução do WorkManager pode ser atrasada pelo Android/Doze, políticas de bateria ou fabricante; não é uma garantia de sincronização instantânea. Esta versão é Android. O suporte iOS exige uma implementação separada com WidgetKit/App Intents.


## Lançamento por voz pelo widget Android

O widget também oferece **Falar com Cifra**. Toque nesse botão na tela inicial para abrir uma pequena interface nativa de voz, sem abrir a tela principal do aplicativo. Diga uma receita ou despesa. O CifraWealth usa palavras-chave da descrição para sugerir a categoria, permite escolher outra ou criar uma nova ali mesmo e só salva depois da confirmação.

- O reconhecimento prefere o serviço offline do Android quando disponível; alguns aparelhos podem usar o serviço de voz configurado e exigir internet.
- O áudio e a frase reconhecida não são enviados ao backend do CifraWealth.
- A API recebe somente os campos da movimentação depois da confirmação, usando a sessão restrita do widget e uma chave de idempotência.
- As categorias são sugeridas localmente por palavras-chave (por exemplo, supermercado → Alimentação; Uber → Transporte; farmácia → Saúde), sem enviar a transcrição para serviços externos.
- Quando nenhuma categoria serve, é possível criar uma categoria vinculada a receita ou despesa sem sair do fluxo de voz.
- Esta versão exige um toque no widget e uma confirmação na tela nativa. Não há escuta contínua nem palavra de ativação própria.

Consulte também a documentação do backend em `docs/android-voice-widget.md` no repositório CifraWealth_BackEnd.
