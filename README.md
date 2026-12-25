<div align="center">

<img src="web/icons/favicon.svg" width="72" alt="Ícone do Contas da Casa">

# Contas da Casa

**Gestão de contas da casa a dois: resumo do mês, lembretes antes do vencimento,<br>sincronização entre Android e iPhone e gráficos.**

[![CI](https://github.com/gustavoteixeiradossantos16-coder/contas-da-casa/actions/workflows/ci.yml/badge.svg)](https://github.com/gustavoteixeiradossantos16-coder/contas-da-casa/actions/workflows/ci.yml)
[![Deploy](https://github.com/gustavoteixeiradossantos16-coder/contas-da-casa/actions/workflows/pages.yml/badge.svg)](https://github.com/gustavoteixeiradossantos16-coder/contas-da-casa/actions/workflows/pages.yml)
![Kotlin](https://img.shields.io/badge/Kotlin-Jetpack%20Compose-7F52FF?logo=kotlin&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-JavaScript%20ES%20Modules-1F7A4D)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Edge%20Functions-3ECF8E?logo=supabase&logoColor=white)

**[▶ Abrir a demonstração](https://gustavoteixeiradossantos16-coder.github.io/contas-da-casa/)** — toque em *“Ver demonstração com dados de exemplo”*

<img src="docs/hero.webp" alt="Contas da Casa no computador e no celular" width="100%">

</div>

## Sobre o projeto

Um casal divide contas fixas — aluguel, luz, água, internet, cartões de cada um — e precisa saber, a qualquer
momento, **o que já foi pago, o que falta e o que está para vencer**. O Contas da Casa resolve isso com:

- um **resumo do mês** com quanto falta pagar, progresso e alertas de atraso;
- **lembretes** dois dias antes do vencimento (configurável) perguntando se a conta já foi paga — no Android,
  a notificação tem o botão **“Já paguei”**;
- **sincronização** entre os celulares do casal, mesmo com um em Android e o outro em iPhone;
- **gráficos** de gastos por categoria, por pessoa e a evolução mês a mês.

Feito para o uso real de um casal, o projeto tem três partes: um app **Android nativo**,
um **app web instalável (PWA)** para o iPhone e um **backend serverless no Supabase**.

## Telas

| Celular | Lista do mês | Marcar como paga | Gráficos |
|:-:|:-:|:-:|:-:|
| <img src="docs/screenshots/celular-contas.webp" width="200"> | <img src="docs/screenshots/celular-lista.webp" width="200"> | <img src="docs/screenshots/celular-pagar.webp" width="200"> | <img src="docs/screenshots/celular-graficos.webp" width="200"> |

| Computador — gráficos | Tema escuro |
|:-:|:-:|
| <img src="docs/screenshots/desktop-graficos.webp" width="420"> | <img src="docs/screenshots/desktop-contas-escuro.webp" width="420"> |

<details>
<summary>Mais telas</summary>

| Boas-vindas | Cadastro de conta | Celular (escuro) |
|:-:|:-:|:-:|
| <img src="docs/screenshots/desktop-boas-vindas.webp" width="380"> | <img src="docs/screenshots/celular-editar.webp" width="200"> | <img src="docs/screenshots/celular-contas-escuro.webp" width="200"> |

</details>

## Funcionalidades

- **Contas mensais, parceladas (3/10) e únicas**, com dono (Casa, você, seu par), categoria e código de barras/PIX copiável
- **Vencimento inteligente**: dia 31 vira o último dia em meses curtos
- **Resumo do mês** agrupado em *Vencidas*, *A pagar* e *Pagas*, com filtro por pessoa
- **“Paga por Ana em 05/12”**: cada pagamento registra quem pagou, quando e o valor real pago
- **Notificações**: antes do vencimento, no dia, em atraso e quando a outra pessoa paga uma conta
- **Gráficos**: indicadores do mês, rosca por categoria, barras por pessoa, evolução de 6/12 meses e ranking
- **Funciona sem internet** e sincroniza quando a conexão volta
- **Modo demonstração** com dados fictícios, isolado dos dados reais
- **Tema claro e escuro**, layout para celular e computador, acessível por teclado

## Arquitetura

```mermaid
flowchart LR
  subgraph Android["App Android · Kotlin + Jetpack Compose"]
    A1[Telas Compose] --> A2[Repository<br/>JSON local + fila de envio]
    A3[WorkManager<br/>lembretes diários + sync 30 min] --> A2
    A3 --> A4[Notificação local<br/>com botão Já paguei]
  end
  subgraph Web["App web (PWA) · iPhone"]
    W1[Telas em ES Modules] --> W2[store.js<br/>localStorage + fila de envio]
    W3[Service Worker<br/>offline + Web Push]
  end
  subgraph Supabase
    S1[(Postgres<br/>households · records)]
    S2[RPC sync<br/>last-write-wins + cursor]
    S3[Edge Function lembretes<br/>Deno + web-push]
    S4[pg_cron · a cada 15 min]
  end
  A2 <-->|HTTPS| S2
  W2 <-->|HTTPS| S2
  S2 --- S1
  S4 --> S3
  S3 -->|lê contas| S1
  S3 -->|Web Push VAPID| W3
```

### Decisões técnicas

**Sincronização offline-first.** Cada aparelho guarda os dados localmente e mantém uma fila de alterações.
A função `sync` recebe essa fila e devolve tudo o que mudou desde o último *cursor* do aparelho, numa única
chamada. Conflitos são resolvidos por **last-write-wins** (vence o `updatedAt` mais recente) e exclusões viram
*tombstones* (`deleted: true`), para que um aparelho saiba que algo foi apagado no outro. O servidor trava a
casa durante a sincronização (`SELECT … FOR UPDATE`) para que o cursor nunca pule registros.

**Acesso sem login, por código da casa.** Para duas pessoas, criar conta com e-mail e senha seria atrito à toa.
Um aparelho gera um código de 12 caracteres (≈60 bits, sem letras ambíguas) e o outro entra com ele. O banco
guarda só o **SHA-256** do código; as tabelas ficam com RLS ligado e sem políticas, e todo acesso passa por
funções `SECURITY DEFINER` que exigem o código. A troca é consciente: quem tiver o código vê os dados da casa.

**Notificações nas duas plataformas.** No Android, o WorkManager calcula os vencimentos localmente e mostra uma
notificação com ações. No iPhone não há app nativo, então o servidor faz esse papel: uma Edge Function roda a
cada 15 minutos via `pg_cron`, calcula os vencimentos no fuso de cada pessoa e envia **Web Push** criptografado
(VAPID, `aes128gcm`), sem repetir avisos.

**Web sem framework e sem build.** O app web usa JavaScript moderno em módulos, renderização por template
strings e delegação de eventos. São cerca de 110 KB de código próprio (≈32 KB compactado), sem dependências, servidos direto pelo GitHub Pages.
As regras de negócio (`model.js`) são funções puras e testadas sem navegador.

**Mesmo formato de dados nos dois apps.** Contas e pagamentos têm o mesmo JSON no Kotlin e no JavaScript,
o que deixa o servidor agnóstico de plataforma.

## Stack

| Camada | Tecnologias |
|---|---|
| Android | Kotlin, Jetpack Compose, Material 3, WorkManager, notificações com ações, R8 |
| Web (PWA) | JavaScript (ES Modules), CSS com variáveis e `prefers-color-scheme`, Service Worker, Web Push, SVG |
| Backend | Supabase: Postgres, funções PL/pgSQL, Row Level Security, Edge Functions (Deno), `pg_cron`, `pg_net` |
| Qualidade | `node:test` (regras e sincronização), JUnit (sincronização Android), Android Lint, GitHub Actions |

## Estrutura do repositório

```
android/    App Android (Kotlin + Jetpack Compose)
web/        App web instalável (PWA) — publicado no GitHub Pages
  js/         model.js (regras puras) · store.js · sync.js · push.js · views/
  tests/      testes com node:test
supabase/   Migrations SQL e a Edge Function de lembretes
docs/       Imagens do README
```

## Como rodar

**App web**
```bash
cd web
npm test          # testes das regras e da sincronização
npm start         # servidor local em http://localhost:8080
```

**App Android** (JDK 17 e Android SDK)
```bash
cd android
./gradlew testDebugUnitTest assembleDebug
```
O APK fica em `android/app/build/outputs/apk/debug/`. Builds de release usam uma chave guardada fora do
repositório (`android/keystore.properties`).

**Backend** — veja [`supabase/README.md`](supabase/README.md) para criar o banco, gerar as chaves VAPID e
publicar a função de lembretes.

## Próximos passos

- Importar contas a partir de um backup JSON
- Widget de tela inicial no Android com o resumo do mês
- Testes de interface (Playwright) no CI
