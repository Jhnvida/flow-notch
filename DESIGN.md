# FlowNotch — Design System & Especificação Visual (`v4.0`)

> **Fonte central de verdade** para o design implementado do **FlowNotch** (Windows 10/11).
> Este documento reflete exatamente os tokens, medidas, componentes, acessibilidade e animações ativos no código-fonte. **Toda evolução visual futura deve atualizar este arquivo simultaneamente.**

---

## 1. Identidade Visual e Princípios (Apple HIG adaptado ao Windows Desktop)

O FlowNotch adota um padrão de **Hardware-Integrated HUD** fundamentado nos princípios das **Apple Human Interface Guidelines (HIG)** adaptados para Windows 10/11, mouse e teclado:

1. **Integração Física à Moldura (`#000000`):** No tema padrão (*Preto* / `smoked`), o chassi usa preto puro opaco (`rgba(0, 0, 0, var(--notch-opacity, 1))`) acoplado em `0 px` à borda da tela por encaixes côncavos (*inverted corners* em `clip-path: path(...)`), fundindo-se à moldura física do monitor.
2. **Hierarquia por Elevação Sólida:** Em vez de empilhamento translúcido leitoso, o sistema usa 3 níveis sólidos claros: **Nível 0** (chassi `--notch-fill`), **Nível 1** (agrupamentos semânticos `--surface-card` + `--border-subtle`) e **Nível 2** (controles interativos `--surface-control` / `--surface-control-active`).
3. **Notch Unificado com 4 Módulos:** **Mídia**, **Arquivos (Shelf)**, **Foco (Pomodoro)** e **Agentes de IA (`Agent`)** convivem em um único chassi ancorável em 8 posições da tela, com **Configurações inline** e **Volume HUD** via scroll.
4. **Geometria Concêntrica:** Raios internos seguem $R_{\text{interno}} = R_{\text{externo}} - \text{inset}$ (`22 px` externo − `12 px` de padding `p-3` = `10 px` nos cards e capas internas), enquanto controles de ação e navegação usam formato pill (`rounded-full`).
5. **Paleta Monocromática e Contraste Garantido:** Estética neutra (preto, branco e grafites) com **contraste mínimo ≥ 4.5:1 (WCAG AA)** inclusive em metadados (`--ink-tertiary`), sem badges coloridas nem pontos pulsantes decorativos — reservando cor (`--accent-destructive`) exclusivamente para ações destrutivas e erros reais.

---

## 2. Sistema de Grid (4/8 pt) e Dimensões

Todo o espaçamento segue o grid de **4/8 pt** (`p-3 = 12 px` no chassi expandido, header `h-7 = 28 px`, footer unificado `h-8 = 32 px`, gaps de `6–12 px`).

### Dimensões do Notch Unificado (`src/stores/usePillsStore.ts`)

| Estado / Módulo                  | Horizontal (`top-*` / `bottom-*`) | Vertical (`center-left` / `center-right`) | Raio Externo |
| :------------------------------- | :-------------------------------: | :---------------------------------------: | :----------: |
| **Repouso (`idle`)**             |            `116 × 32`             |                `32 × 116`                 |   `14 px`    |
| **Compacto — Mídia / HUD / IA**  |            `240 × 32`             |                `32 × 240`                 |   `14 px`    |
| **Compacto — Duo (Mídia + Foco)**|            `288 × 32`             |                `32 × 288`                 |   `14 px`    |
| **Expandido — Mídia**            |            `392 × 176`            |                `392 × 176`                |   `22 px`    |
| **Expandido — Arquivos / Foco / IA** |        `392 × 168`            |                `392 × 168`                |   `22 px`    |
| **Configurações (inline)**       | `392 × min(384, viewportH - 48)`  |      `392 × min(384, viewportH - 48)`     |   `22 px`    |

---

## 3. Tipografia (Escala Fechada de 4 Níveis — Desktop)

- **Família única:** `"Segoe UI Variable Text", "Segoe UI Variable", "Segoe UI", system-ui, -apple-system, sans-serif` (`--font-sans`).
- **Números tabulares obrigatórios:** `.tabular-nums` em timers, timestamps, porcentagens e contadores.

| Nível             | Tamanho |         Peso          | Uso                                                                    |
| :---------------- | :-----: | :-------------------: | :--------------------------------------------------------------------- |
| **Display**       | `28 px` |    `500` (Medium)     | Timer principal do Foco (`tabular-nums`)                               |
| **Título**        | `14 px` |   `600` (Semibold)    | Nome da faixa em Mídia, atividade principal do Agente                  |
| **Corpo / Ações** | `13 px` |     `400` / `500`     | Artista, rótulos de Configurações, nomes de arquivo, botões primários  |
| **Metadados**     | `11 px` | `400` / `500` / `600` | Cabeçalhos, seções, timestamps, presets, badges, keycaps, mini-pills   |

---

## 4. Paleta de Cores e Tokens (`src/styles/tokens.css`)

Ativado via `data-theme="smoked"` (**Preto** — padrão) ou `data-theme="crystal"` (**Claro**) em `<html>`.

| Token                                      | Preto (`smoked`)                         | Claro (`crystal`)                              | Uso                                                    |
| :----------------------------------------- | :--------------------------------------- | :--------------------------------------------- | :----------------------------------------------------- |
| `--notch-fill`                             | `rgba(0, 0, 0, var(--notch-opacity, 1))` | `rgba(245, 245, 247, var(--notch-opacity, 1))` | Chassi externo e orelhinhas côncavas                   |
| `--surface-card`                           | `#121214`                                | `#EAEAEF`                                      | Sub-cards sólidos (Settings, Shelf, sessão do Agent)   |
| `--surface-control`                        | `#1C1C1F`                                | `#E0E0E6`                                      | Base sólida de botões secundários, sliders e pills     |
| `--surface-control-hover`                  | `#26262A`                                | `#D5D5DC`                                      | Hover tátil em controles                               |
| `--surface-control-active`                 | `#323236`                                | `#FFFFFF`                                      | Segmento ativo e indicador deslizante                  |
| `--border-subtle`                          | `#222226`                                | `#D8D8DF`                                      | Contorno e divisores internos                          |
| `--rim-base` / `--rim-top`                 | `rgba(255,255,255,0.07)` / `0.24`        | `rgba(0,0,0,0.09)` / `0.22`                    | Keyline externa do chassi e destaque em drag/alerta    |
| `--ink-primary` / `secondary` / `tertiary` | `#F5F5F7` / `#AEAEB2` / `#8E8E93`        | `#1D1D1F` / `#48484A` / `#636366`              | Hierarquia tipográfica (todos ≥ 4.5:1)                 |
| `--btn-primary-bg` / `--btn-primary-fg`    | `#FFFFFF` / `#000000`                    | `#1D1D1F` / `#FFFFFF`                          | CTA primário único por vista                           |
| `--accent-destructive`                     | `#FF453A`                                | `#D70015`                                      | Ações destrutivas (`TrayContextMenu`) e erros inline   |

---

## 5. Módulos e Comportamento Visual

- **Header Unificado (`OverlayStage.tsx`):**
    - `tablist` com ícones **Hugeicons (Stroke Rounded)** em abas `h-7 w-8 rounded-full`, indicador deslizante GSAP, navegação por setas (`ArrowLeft`/`ArrowRight`/`Home`/`End`), *live dots* neutros e **mini-pill contextual única** (com ícone real do módulo, sem bolinhas coloridas).
- **Mídia (`MediaModule.tsx` + `CompactMedia.tsx` + `CompactProgressBar.tsx`):**
    - Expandido (`392 × 176 px`): capa `56 × 56 px` (`R = 10 px`), metadados limpos, scrubber em linha dedicada com thumb sempre perceptível quando `seekable`, controles de reprodução centralizados e backdrop direcional calibrado (`0.26` smoked / `0.20` crystal) com scrim de proteção de contraste.
- **Arquivos (`ShelfModule.tsx`):**
    - Estado vazio com `border-dashed`; durante `isDragOver`, entra em **Modo Drop Focus** (oculta o rodapé e expande a zona de soltura em 100% do corpo); cards em `--surface-card` (`R = 10 px`) acessíveis por teclado (`Enter`/`Space` e `Delete`/`Backspace`) e ícones neutros em `--ink-secondary` (com preview real para imagens).
- **Foco (`FocusModule.tsx` + `CompactFocus.tsx` + `CircularProgress.tsx`):**
    - `CircularProgress` monocromático, display `28 px` tabular e presets `25m / 50m` com indicador deslizante limpo.
- **Agentes de IA (`AgentModule.tsx`):**
    - Layout tipográfico direto sem card aninhado, sem badges coloridas e sem bolinha piscando: cabeçalho com agente/projeto à esquerda e estado textual discreto à direita, atividade principal em `14 px` Semibold, passo anterior em `--ink-tertiary` e rodapé com tempo decorrido + ação `Limpar` (ou `Conectar`/`Desconectar`).
- **Configurações (`SettingsModule.tsx` + `ShortcutRecorder.tsx`):**
    - Altura responsiva (`min(384, viewportH - 48)`), skeleton estrutural no carregamento e 2 blocos sólidos (**Interface** e **Sistema**).

---

## 6. Acessibilidade e Animações (`src/styles/motion.ts` + `tokens.css`)

- **Navegação por Teclado:** `:focus-visible` global (`2 px solid var(--rim-focus)`), setas em `tablist`, `TrayContextMenu` e sliders, ativação/remoção por teclado nos cards da Shelf, `Esc` para recolher.
- **Preferências do Sistema:** suporte nativo a `prefers-reduced-motion`, `prefers-reduced-transparency` (força opacidade `100%` e `blur(0px)`) e `prefers-contrast: more` (reforça bordas e contraste terciário).
- **Motion System (GSAP + `CustomEase`):** transições abaixo de `300 ms` (`EASE_SNAP`, `EASE_MORPH`, `EASE_SETTLE`, `EASE_EXIT`), `HOVER_INTENT_MS = 165 ms` para evitar expansões acidentais na borda superior, e `clip-path` atualizado em 60 fps.
