# FlowNotch — Design System & Especificação Visual (`v3.0`)

> **Fonte central de verdade** para o design implementado do **FlowNotch** (Windows 10/11).
> Este documento reflete exatamente os tokens, medidas, componentes, acessibilidade e animações ativos no código-fonte. **Toda evolução visual futura deve atualizar este arquivo simultaneamente.**

---

## 1. Identidade Visual e Princípios (Apple HIG + MacBook Notch)

O FlowNotch segue o padrão visual do **MacBook Notch** e da **Dynamic Island**, fundamentado nas **Apple Human Interface Guidelines (HIG)**:

1. **Integração Física à Moldura (`#000000`):** No tema padrão (_Preto_), o notch usa preto puro opaco (`rgba(0, 0, 0, var(--notch-opacity, 1))`) acoplado em `0 px` à borda da tela por encaixes côncavos (_inverted corners_ em `clip-path: path(...)`), fundindo-se à moldura física do monitor.
2. **Opacidade Ajustável pelo Usuário:** O controle deslizante de opacidade (`45%–100%`) permite alternar entre preto puro opaco (`100%`, zero blur na GPU) e translucidez suave (ativando `backdrop-filter: blur(...)` proporcional automaticamente abaixo de `99%`).
3. **3 Pílulas Independentes em Overlay Único:** **Mídia**, **Arquivos** e **Foco** são pílulas autônomas com ativação, estado e ancoragem independentes dentro de uma única janela transparente sobre o `rcWork` do monitor.
4. **Silêncio em Repouso (`idle`):** Em repouso, todas as três pílulas compartilham exatamente a mesma dimensão (`116 × 32 px` ou `32 × 116 px`) e exibem apenas um ícone centralizado discreto.
5. **Controles Sólidos e Consistentes:** Dentro das Configurações, seções e controles usam superfícies sólidas opacas (`--settings-card`, `--settings-control`, `--settings-control-active`), evitando empilhamento translúcido leitoso.

---

## 2. Sistema de Grid (8pt) e Dimensões

Todo o espaçamento interno segue o **grid de 8pt** (`p-4 = 16 px` nas pílulas expandidas, gaps de `8 px` e `12 px`, botões de rodapé unificados em `32 px`).

### Dimensões das Pílulas (`src/stores/usePillsStore.ts`)

| Pílula / Estado            | Horizontal (`top-*` / `bottom-*`) | Vertical (`center-left` / `center-right`) | Raio Interno |
| :------------------------- | :-------------------------------: | :---------------------------------------: | :----------: |
| **Repouso (`idle`)**       |            `116 × 32`             |                `32 × 116`                 |   `14 px`    |
| **Compacto — Mídia ativa** |            `240 × 32`             |                `32 × 240`                 |   `14 px`    |
| **Compacto — Foco ativo**  |            `116 × 32`             |                `32 × 116`                 |   `14 px`    |
| **Expandido — Mídia**      |            `392 × 168`            |                `392 × 168`                |   `18 px`    |
| **Expandido — Arquivos**   |            `376 × 160`            |                `376 × 160`                |   `18 px`    |
| **Expandido — Foco**       |            `352 × 160`            |                `352 × 160`                |   `18 px`    |
| **Configurações (inline)** |            `392 × 384`            |                `392 × 384`                |   `18 px`    |

### Fila Conectada na Mesma Borda (`OverlayStage.tsx` + `NotchShell.tsx`)

- Quando 2 ou 3 pílulas compartilham a mesma âncora, elas se alinham automaticamente ao longo daquela borda com fenda de **`3 px`** (`CLUSTER_GAP = 3`).
- As orelhinhas côncavas internas (`12 × 12 px`) são omitidas automaticamente (`earStart` / `earEnd`), mantendo curvas côncavas apenas nas duas pontas externas conectadas à moldura e cantos internos discretos de `6 px`.
- Ao expandir uma pílula da fila, as vizinhas deslizam suavemente (`220 ms`) para abrir espaço sem sobreposição.

---

## 3. Tipografia (Escala Fechada de 4 Níveis — Apple HIG)

- **Família única:** `"Segoe UI Variable Text", "Segoe UI Variable", "Segoe UI", system-ui, -apple-system, sans-serif` (`--font-sans`).
- **Números tabulares obrigatórios:** `.tabular-nums` em timers, timestamps, porcentagens e contadores.

| Nível             | Tamanho |         Peso          | Uso                                                                   |
| :---------------- | :-----: | :-------------------: | :-------------------------------------------------------------------- |
| **Display**       | `28 px` |    `500` (Medium)     | Timer principal do Foco (`tabular-nums`)                              |
| **Título**        | `14 px` |   `600` (Semibold)    | Nome da faixa em Mídia                                                |
| **Corpo / Ações** | `13 px` |     `400` / `500`     | Artista, rótulos de Configurações, nomes de arquivo, botões primários |
| **Metadados**     | `11 px` | `400` / `500` / `600` | Cabeçalhos de pílula, títulos de seção, timestamps, presets, keycaps  |

---

## 4. Paleta de Cores e Tokens (`src/styles/tokens.css`)

Ativado via `data-theme="smoked"` (**Preto** — padrão) ou `data-theme="crystal"` (**Claro**) em `<html>`.

| Token                                      | Preto (`smoked`)                         | Claro (`crystal`)                              | Uso                                                  |
| :----------------------------------------- | :--------------------------------------- | :--------------------------------------------- | :--------------------------------------------------- |
| `--notch-fill`                             | `rgba(0, 0, 0, var(--notch-opacity, 1))` | `rgba(245, 245, 247, var(--notch-opacity, 1))` | Fundo do notch e das orelhinhas côncavas             |
| `--settings-card`                          | `#111113`                                | `#EBEBEF`                                      | Blocos **Interface** e **Sistema** nas Configurações |
| `--settings-control`                       | `#1C1C1F`                                | `#E1E1E6`                                      | Base sólida de botões, chips, switches e atalho      |
| `--settings-control-active`                | `#323236`                                | `#FFFFFF`                                      | Estado selecionado em controles de Configurações     |
| `--settings-control-hover`                 | `#27272B`                                | `#D8D8DF`                                      | Hover tátil em controles de Configurações            |
| `--settings-border`                        | `#222226`                                | `#DCDCE2`                                      | Contorno e divisores internos das Configurações      |
| `--rim-base` / `--rim-subtle`              | `rgba(255,255,255,0.08)` / `0.07`        | `rgba(0,0,0,0.09)` / `0.07`                    | Keyline externa do notch e divisores sutis           |
| `--rim-focus`                              | `rgba(255,255,255,0.45)`                 | `rgba(0,0,0,0.38)`                             | Anel `focus-visible` na navegação por teclado        |
| `--ink-primary` / `secondary` / `tertiary` | `#F5F5F7` / `#98989D` / `#636366`        | `#1D1D1F` / `#6E6E73` / `#86868B`              | Hierarquia tipográfica Apple                         |
| `--btn-primary-bg` / `--btn-primary-fg`    | `#FFFFFF` / `#000000`                    | `#1D1D1F` / `#FFFFFF`                          | Ponto focal primário (contraste invertido)           |

---

## 5. Módulos e Comportamento Visual

- **Mídia (`MediaModule.tsx` + `CompactMedia.tsx` + `CompactProgressBar.tsx`):**
    - Expandido: miniatura nítida `44 × 44 px` (`R = 10 px`) com crossfade `180 ms` + capa direcional de fundo com fade adaptado à borda ancorada (topo→baixo, base→cima, esquerda→direita, direita→esquerda) cobrindo inclusive as pontas côncavas.
    - Compacto: capa `20 × 20 px`, título, 4 barras WASAPI e barrinha de progresso de `2 px` (horizontal na base ou vertical na face interna nas laterais; opacidade reduzida ao pausar; oculta em streams sem duração).
- **Arquivos (`ShelfModule.tsx`):**
    - Dropzone e cards horizontais com drag-out nativo e botões de rodapé unificados em `32 px` (`h-8`).
- **Foco (`FocusModule.tsx` + `CompactFocus.tsx`):**
    - `CircularProgress` + display `28 px`, presets `25m / 50m` com indicador GSAP e controles de rodapé `32 px`.
- **Configurações (`SettingsModule.tsx` + `ShortcutRecorder.tsx`):**
    - Integrado na pílula de Mídia (mesma largura `392 px`, sem rolagem) em 2 blocos sólidos: **Interface** (_Pílulas ativas_, _Tema_, _Opacidade_, _Monitor_) e **Sistema** (_Manter visível em tela cheia_, _Iniciar com o Windows_, _Atalho global_).

---

## 6. Acessibilidade e Animações (`src/styles/motion.ts`)

- **Navegação por Teclado:** indicador `:focus-visible` global (`2 px solid var(--rim-focus)`, `outline-offset: 2 px`) em botões, switches e sliders; scrubber de mídia e slider de opacidade operáveis por `ArrowLeft` / `ArrowRight` (`±5s` na mídia, `±5%` na opacidade), `Home` e `End`.
- **Motion System (GSAP + `CustomEase`):** todas as transições abaixo de `300 ms` (`EASE_SNAP`, `EASE_MORPH`, `EASE_SETTLE`, `EASE_EXIT`), `clip-path` atualizado em 60fps no morph, cleanup estrito em StrictMode e suporte integral a `prefers-reduced-motion`.
