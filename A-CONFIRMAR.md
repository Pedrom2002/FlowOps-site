# O que falta confirmar

No site, o que falta aparece com a etiqueta amarela **A CONFIRMAR**. Antes de publicar, procurar no repositório por `A CONFIRMAR` não deve devolver nada visível ao público.

## Bloqueia a publicação

| # | O quê | Onde se preenche | Notas |
|---|---|---|---|
| 1 | **Nome comercial** (registo de marca) | `site.config.mjs` → `BRAND_NAME` | Se mudar, o logótipo também muda (ver "Pode ficar para depois", n.º 1). Já existe outra "FlowOps" ativa (brasileira, em `flowops-site.vercel.app`, em 9 dez. 2026): confirmar o registo de marca antes de investir no nome. |
| 2 | **Domínio** | `site.config.mjs` → `DOMAIN` | A 9 dez. 2026 `flowops.pt` não existia no DNS: qualquer pessoa o pode registar, e o site já depende dele (canónica, HSTS, remetente do email, Turnstile). Registar logo que o nome estiver confirmado. Depois: domínio no projeto da Vercel, hostnames do Turnstile, domínio no Resend, site no Umami, e os registos de segurança da secção "Segurança". Ver README → Deploy. |
| 3 | **Chaves do Turnstile** (site e segredo) | Widget na Cloudflare; valores nas variáveis da Vercel (`PUBLIC_TURNSTILE_SITE_KEY`, segredo `TURNSTILE_SECRET_KEY`) | Hoje, na Vercel: sem chaves, o formulário responde que ainda não está disponível e aponta para o WhatsApp. |
| 4 | **Resend**: domínio verificado e chave de API | Variáveis da Vercel: `RESEND_API_KEY`; desligar `CONTACT_DRY_RUN` | Hoje: envio simulado. Sem isto, os pedidos do formulário não chegam a ninguém. |
| 5 | **Endereços do formulário**: para onde vão os pedidos e de onde saem | `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL` | O remetente tem de ser do domínio verificado no Resend. |
| 6 | **NIF** de Lourenço Couto e de Pedro Marques | `site.config.mjs` → `OWNERS` | Aparecem na Política de Privacidade e nos Termos. |
| 7 | **Morada profissional** | `site.config.mjs` → `ADDRESS` | Idem. |
| 8 | **Email de contacto** | `src/content/settings.json` → `contacts.email` | Também é o contacto para os direitos RGPD. |
| 9 | **WhatsApp**: número e forma de o mostrar | `settings.json` → `contacts.whatsapp` (só dígitos, ex.: `351912345678`) e `contacts.phoneDisplay` | Sem número, os botões de WhatsApp levam ao formulário. |
| 10 | **Revisão jurídica** das páginas legais | `src/pages/privacidade.astro`, `src/pages/termos.astro` | Retirar a caixa "Rascunho" depois da revisão. |
| 11 | **Prazo de conservação** dos pedidos de contacto | `privacidade.astro`, secção 4 | O RGPD obriga a indicar o prazo. |
| 12 | **Resolução alternativa de litígios** (entidade) e **Livro de Reclamações** (se é obrigatório para esta atividade) | `termos.astro`, secção 6 | Confirmar com jurista ou contabilista. |
| 13 | **Data de publicação** das páginas legais | `privacidade.astro` e `termos.astro` → `updated` | |

## Pode ficar para depois

O site funciona sem estes pontos e não mostra etiquetas ao público por causa deles.

| # | O quê | Onde se preenche | Enquanto não houver |
|---|---|---|---|
| 1 | **Logótipo novo** | Substituir `public/brand/logo-source.svg` e correr `npm run brand` e `npm run build` | Fica o logótipo atual. Se o nome mudar, passa a bloquear. |
| 2 | **Instagram e LinkedIn** | `settings.json` → `social` | Não aparecem no rodapé. |
| 3 | **Umami** (estatísticas) | `PUBLIC_UMAMI_SRC`, `PUBLIC_UMAMI_WEBSITE_ID` | Não se recolhem estatísticas. A Política de Privacidade menciona o Umami: se não o usarem, retirar essa referência. |
| 4 | **Fotografias dos fundadores** | Feito: `src/assets/team/` e `founders.json` → `photo`. Para trocar, substituir o ficheiro com o mesmo nome. | Já aparecem as fotos. |
| 5 | **Plataforma de marcações** | `PUBLIC_BOOKING_URL` | "Marcar uma conversa" abre o WhatsApp. |
| 6 | **Preços** ("a partir de … €/mês") | `home.json` → `pricing` e `PUBLIC_SHOW_PRICING=true` | A secção fica escondida. |
| 7 | **Casos reais** | `src/content/cases/` (modelo em `_modelo-caso-real.md.txt`) | Ficam os 4 projetos de demonstração, identificados como tal. |
| 8 | **HSTS preload** | `astro.config.mjs` | Só depois de o domínio ser definitivo. Ver README → Deploy. |
| 9 | **Nome do projeto na Vercel** (`flowops-site`) | Painel da Vercel | Só se o nome mudar; não é visível no site com domínio próprio. O endereço `flowops-site.vercel.app` é de outro site: usar o que a Vercel atribuir a este projeto. |
| 10 | **`npm audit`** | `package.json` | O `astro` (7.4.13) e o `ws` já estão corrigidos. Ficam alertas só em dependências de build do adaptador da Vercel, que não chegam à função que recebe pedidos: `path-to-regexp` (sem correção nesta linha do `@astrojs/vercel`), `tar`, `glob` e `minimatch` (via `@vercel/nft`) e `cross-spawn` (via `@vercel/oidc`; afeta Windows, onde desenvolvemos). As correções de `tar` (7.5.24, publicada a 26 nov.) e `cross-spawn` (7.1.2, a 29 nov.) cumprem a regra das duas semanas a partir de **14 dez. 2026**: nessa altura, `npm audit fix --before=<data de há 14 dias>` e rever o `package-lock.json`. Quando o `npm audit --omit=dev` ficar limpo, retirar o `continue-on-error` em `.github/workflows/ci.yml`. |

## Segurança: do vosso lado

Da análise de segurança de 9 dez. 2026. O que dependia só do código já está feito (ver README → "SEO, segurança e desempenho"). Isto precisa de acesso às contas.

**Já (não depende do domínio):**

| # | O quê | Onde |
|---|---|---|
| S1 | **2FA** (app de autenticação ou chave física, não SMS) nas contas dos dois | GitHub, Vercel, Cloudflare, Resend, registo do domínio e a caixa de email que recebe os pedidos do formulário |
| S2 | **Repositório privado** (recomendado). Hoje é público: expõe os emails pessoais nos commits, o `flowops-site-kit/PROMPT.md` e todo o histórico. Não há segredos no histórico (verificado) | GitHub → Settings → General → Danger Zone. A Vercel continua a funcionar com repositório privado |
| S3 | **Emails dos commits**: usar o endereço `noreply` do GitHub nos commits futuros | GitHub → Settings → Emails ("Keep my email addresses private") e `git config user.email` |
| S4 | **Proteção do ramo `main`**: exigir pull request e o check "CI / check" (de `.github/workflows/ci.yml`) | GitHub → Settings → Branches (ou Rules) |
| S5 | **Secret scanning**, **push protection** e **alertas do Dependabot** | GitHub → Settings → Code security |
| S6 | **Vercel**: chaves reais só no ambiente *Production*; *Deployment Protection* nas pré-visualizações; aprovação obrigatória para deploys de forks | Vercel → Settings → Environment Variables / Deployment Protection / Git |
| S7 | **Resend**: chave só com permissão de envio (*Sending access*) e limitada ao domínio | Resend → API Keys |
| S8 | **Plano da Vercel**: o Hobby é para uso não comercial. Confirmar os termos para este site | Vercel → Settings → Billing |

**Quando houver domínio:**

| # | O quê | Onde |
|---|---|---|
| S9 | **SPF, DKIM** (do Resend) e **DMARC** (começar em `p=quarantine`; depois `p=reject`) | DNS do domínio |
| S10 | **CAA** (só a Let's Encrypt, que a Vercel usa, emite certificados) e **DNSSEC** | DNS e registo do domínio |
| S11 | **Turnstile** limitado ao domínio final; retirar o `*.vercel.app` | Cloudflare → Turnstile |
| S12 | **Limite de pedidos global** para `/api/contact` (ex.: 10 por minuto por IP), que complementa o limite em memória | Vercel → Firewall → regra de *Rate limit* |
| S13 | **Monitorização**: verificação de disponibilidade e alerta quando o formulário falha (procurar `[contacto]` nos logs) | Ex.: monitor gratuito de uptime + alertas de logs da Vercel |
| S14 | **Email de contacto** preenchido: o `/.well-known/security.txt` passa a ser publicado sozinho | `settings.json` → `contacts.email` |

**Rotina:** `npm audit` uma vez por mês; trocar as chaves (Resend, Turnstile) se alguém sair do projeto ou houver suspeita de fuga.

## Verificações do vosso lado

- **Firefox:** correr `npm run build && npm run verify` num terminal normal (no ambiente onde trabalho o Firefox não arranca).
- **Aparelhos reais:** iPhone e Android, antes de publicar.
- **Depois de publicar:** a lista em README → Deploy → "Depois de publicar".
