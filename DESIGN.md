# FlowNotch — Design System & Especificação Visual (`v2.4`)

> **Fonte central de verdade** para o design implementado do **FlowNotch** (Windows 10/11).
> Este documento reflete exatamente os tokens, medidas, componentes e animações ativos no código-fonte. **Toda evolução visual futura deve atualizar este arquivo simultaneamente.**

---

## 1. Identidade Visual e Princípios de Design

O FlowNotch segue a linguagem **Liquid Glass (Glassmorphism 2.0)** combinada à sobriedade nativa do **Windows 11 Fluent 2**:

1. **Hierarquia (_Content First_):** A ilha é uma camada ambiental silenciosa. Em repouso (`idle`), é apenas uma cápsula vazia de vidro polido — sem texto, sem pontos decorativos e sem ruído visual.
2. **Contenção Cromática (_Zero AI Slop_):** Estrutura 100% monocromática neutra (_Smoked Glass_ no escuro; _Crystal Glass_ no claro). Proibidos gradientes arco-íris, glows neon, badges decorativos, bordas tracejadas genéricas ou **ícones presos dentro de containers quadrados** (substituídos por elementos funcionais como `CircularProgress` ou ícones livres).
3. **Concentricidade Matemática Rigorosa:** Todo raio interno obedece à fórmula `R_interno = R_externo - Padding`.
4. **Ponto Focal Único:** O botão de ação primário utiliza **contraste invertido neutro** (branco sobre vidro escuro / preto sobre vidro claro), destacando a ação principal sem quebrar a sobriedade monocromática.
5. **Consistência Estrutural entre Módulos:** Todas as abas no modo expandido compartilham a mesma silhueta (`400 × 176 px`) e a mesma arquitetura de **3 zonas fixas**, evitando saltos de altura ou mudanças abruptas de layout.

---

## 2. Sistema de Grid e Arquitetura de 3 Zonas

Todo o layout é baseado em um **grid de 4/8pt** (`4px`, `8px`, `12px`, `14px`, `16px`).

### Dimensões da Janela e Estados da Ilha

Fonte: `src/stores/useIslandStore.ts`, `src-tauri/tauri.conf.json`, `src-tauri/src/windows/mod.rs`

| Estado                               |  Largura × Altura  | `border-radius`  | Observação                                                                                                                                       |
| :----------------------------------- | :----------------: | :--------------: | :----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Janela Tauri (`main`)**            |   `480 × 244 px`   |        —         | Área transparente fixa (`p-5` interno) ancorável nos **8 pontos magnéticos** respeitando `rcWork` (Barra de Tarefas)                             |
| **Repouso (`idle`)**                 |   `104 × 24 px`    | `12px` (`h / 2`) | Cápsula 100% vazia, discreta e com _click-through_ dinâmico adaptado à âncora ativa                                                              |
| **Compacto — Mídia**                 |   `240 × 36 px`    | `18px` (`h / 2`) | **2 lados centralizados (`inset-y-0`):** esquerda com capa `20×20` + título; direita com 4 sound bars crescendo do centro em tempo real (WASAPI) |
| **Compacto — Foco**                  |   `116 × 34 px`    | `17px` (`h / 2`) | **2 lados proporcionais:** esquerda com `CircularProgress` (`18×18px`, centro vazio); direita com contador `tabular-nums`                        |
| **Expandido (Mídia / Shelf / Foco)** | **`400 × 176 px`** |    **`14px`**    | **Altura e largura unificadas nas 3 abas** (arredondamento arquitetônico preciso; seções internas `10px`; cards/alertas `8px`)                   |

### Arquitetura Interna de 3 Zonas Fixas (Estado Expandido)

Área total: `400 × 176 px` · Padding externo: `16px` (`p-4`) · Área útil interna: **`368 × 144 px`**

```text
┌────────────────────────────────────────────────────────┐  ─┐
│  16px padding superior                                 │   │
│  ┌──────────────────────────────────────────────────┐  │   │
│  │ Zona 1 — Header (30px)                           │  │   │ 44px
│  │ SegmentedTabs centralizado (Mídia | Shelf | Foco)│  │   │
│  └──────────────────────────────────────────────────┘  │   │
│  14px gap                                              │  ─┤
│  ┌──────────────────────────────────────────────────┐  │   │
│  │ Zona 2 — Corpo Principal (56px)                  │  │   │ 68px
│  │ Conteúdo protagonista do módulo                  │  │   │
│  └──────────────────────────────────────────────────┘  │   │
│  12px gap                                              │  ─┤
│  ┌──────────────────────────────────────────────────┐  │   │
│  │ Zona 3 — Rodapé / Controles (32px)               │  │   │ 32px
│  │ Linha de base unificada de ações e status        │  │   │
│  └──────────────────────────────────────────────────┘  │   │
│  16px padding inferior                                 │  ─┘
└────────────────────────────────────────────────────────┘
   16 + 30 + 14 + 56 + 12 + 32 + 16 = 176px exatos
```

---

## 3. Tipografia e Hierarquia Visual

- **Família única:** `"Segoe UI Variable Text", "Segoe UI Variable", "Segoe UI", system-ui, -apple-system, sans-serif` (`--font-sans`).
- **Números tabulares obrigatórios:** Classe `.tabular-nums` (`font-variant-numeric: tabular-nums`) em todos os timers, timestamps e contadores.
- **Regras:** Sem `ALL-CAPS` decorativo, sem fontes monoespaçadas chamativas para rótulos comuns.

| Papel                                         | Tamanho |                Peso                |           Tracking / Line-height            | Cor                                 |
| :-------------------------------------------- | :-----: | :--------------------------------: | :-----------------------------------------: | :---------------------------------- |
| **Display Timer (Foco)**                      | `28px`  |           `500` (Medium)           | `-0.03em` / `leading-none` · `tabular-nums` | `--ink-primary`                     |
| **Título Principal (Mídia)**                  | `14px`  |          `600` (Semibold)          |        `-0.015em` / `leading-tight`         | `--ink-primary`                     |
| **Subtítulo / Corpo / Abas / Botão Primário** | `12px`  | `400` (corpo) · `500` (ações/abas) | padrão / `leading-tight` ou `leading-none`  | `--ink-secondary` / `--ink-primary` |
| **Metadados / Timestamps / Contadores**       | `11px`  | `400` (Regular) · `500` (presets)  |       `leading-none` · `tabular-nums`       | `--ink-tertiary`                    |

---

## 4. Paleta de Cores e Tokens CSS

Fonte: `src/styles/tokens.css` (ativado via `data-theme="smoked"` ou `data-theme="crystal"` em `<html>`).

### Smoked Glass (`[data-theme="smoked"]` — Padrão)

| Token                 | Valor                        | Uso                                                                               |
| :-------------------- | :--------------------------- | :-------------------------------------------------------------------------------- |
| `--surface-glass`     | `rgba(14, 15, 19, 0.62)`     | Base óptica principal equilibrada para evidenciar `blur(56px)` com alto contraste |
| `--surface-elevated`  | `rgba(255, 255, 255, 0.09)`  | Pílula ativa das abas, cards internos, botões secundários, track de progresso     |
| `--surface-subtle`    | `rgba(255, 255, 255, 0.045)` | Cápsula externa de controles segmentados e área de drop                           |
| `--surface-hover`     | `rgba(255, 255, 255, 0.14)`  | Hover tátil em superfícies interativas                                            |
| `--rim-top`           | `rgba(255, 255, 255, 0.24)`  | Reflexo especular superior (`border-top` + `inset` 1px)                           |
| `--rim-base`          | `rgba(255, 255, 255, 0.09)`  | Contorno fino de definição nas demais bordas                                      |
| `--specular-cursor`   | `rgba(255, 255, 255, 0.10)`  | Brilho óptico radial acompanhando o ponteiro                                      |
| `--ink-primary`       | `rgba(255, 255, 255, 0.95)`  | Títulos, timer principal, abas ativas                                             |
| `--ink-secondary`     | `rgba(255, 255, 255, 0.58)`  | Artista, descrições, abas inativas                                                |
| `--ink-tertiary`      | `rgba(255, 255, 255, 0.38)`  | Timestamps, contadores, rótulos de apoio                                          |
| `--btn-primary-bg`    | `rgba(255, 255, 255, 0.94)`  | Fundo do botão de ação principal (contraste invertido neutro)                     |
| `--btn-primary-fg`    | `#0e0f13`                    | Texto/ícone do botão de ação principal                                            |
| `--btn-primary-hover` | `#ffffff`                    | Hover do botão de ação principal                                                  |

### Crystal Glass (`[data-theme="crystal"]` — Claro)

| Token                 | Valor                       | Uso                                                   |
| :-------------------- | :-------------------------- | :---------------------------------------------------- |
| `--surface-glass`     | `rgba(248, 249, 252, 0.66)` | Base óptica clara fosca equilibrada para `blur(56px)` |
| `--surface-elevated`  | `rgba(255, 255, 255, 0.78)` | Pílula ativa, cards e superfícies elevadas            |
| `--surface-subtle`    | `rgba(15, 23, 42, 0.045)`   | Cápsula de abas e áreas sutis                         |
| `--surface-hover`     | `rgba(15, 23, 42, 0.08)`    | Hover tátil                                           |
| `--rim-top`           | `rgba(255, 255, 255, 0.94)` | Reflexo especular superior                            |
| `--rim-base`          | `rgba(15, 23, 42, 0.10)`    | Contorno sutil sobre fundos claros                    |
| `--specular-cursor`   | `rgba(255, 255, 255, 0.45)` | Brilho óptico radial                                  |
| `--ink-primary`       | `rgba(15, 18, 24, 0.94)`    | Texto e ícones principais                             |
| `--ink-secondary`     | `rgba(15, 18, 24, 0.58)`    | Informações secundárias                               |
| `--ink-tertiary`      | `rgba(15, 18, 24, 0.40)`    | Timestamps e metadados                                |
| `--btn-primary-bg`    | `rgba(15, 18, 24, 0.92)`    | Fundo do botão primário invertido                     |
| `--btn-primary-fg`    | `#f8f9fc`                   | Texto/ícone do botão primário                         |
| `--btn-primary-hover` | `#0f1218`                   | Hover do botão primário                               |

---

## 5. Bordas, Raios, Sombras e Transparências

- **Blur & Saturação (`.liquid-glass`):** `backdrop-filter: blur(56px) saturate(190%)` com leve gradiente óptico superior (`rgba(255,255,255,0.05) → 0%`) para profundidade real de vidro.
- **Borda Especular Direcional:** `1px solid var(--rim-base)` com `border-top-color: var(--rim-top)` e `inset 0 1px 0 0 var(--rim-top)`.
- **Elevação (`--shadow-island`):**
    - _Smoked:_ `0 14px 36px -6px rgba(0, 0, 0, 0.48), 0 2px 10px -2px rgba(0, 0, 0, 0.32)`
    - _Crystal:_ `0 14px 36px -6px rgba(15, 23, 42, 0.18), 0 2px 10px -2px rgba(15, 23, 42, 0.10)`
- **Escala de Raios (`v2.3`):**
    - Cápsulas e botões/controles segmentados: `rounded-full` (ou `h / 2` numérico quando animado via GSAP: `12px` em `idle`, `17px`/`18px` em `compact`).
    - Container expandido e painel externo de Configurações: **`14px`** (`--radius-expanded`).
    - Seções internas das Configurações: **`10px`**.
    - Cards do File Shelf, dropzone e banners de alerta: **`8px`** (`--radius-inner`).
- **Camada GPU (`.liquid-glass-morph`):** `will-change: width, height, border-radius, transform; transform: translateZ(0); backface-visibility: hidden;` para evitar repaints custosos no WebView2.

---

## 6. Padrões de Componentes e Proporções

- **Iconografia (`lucide-react` exclusivamente):** Todo ícone da interface deve vir da biblioteca `lucide-react` (sem `<svg>` inline manual). Traço fino consistente de `1.6px`–`1.7px` (ícones de ação primária preenchidos quando `Play`), sempre monocromáticos e sem caixas coloridas atrás.
- **`SegmentedTabs` (`src/components/island/SegmentedTabs.tsx`):**
    - Altura externa: `30px` (`p-[3px]`), `rounded-full`, fundo `--surface-subtle`, borda `--rim-base`.
    - Botões de aba: altura `22px`, `px-3.5`, `12px font-medium`, feedback tátil `active:scale-[0.97]`.
    - Indicador deslizante: `<span>` absoluto GPU-acelerado (`will-change: transform, width`), fundo `--surface-elevated`.
- **Botão Primário (Ponto Focal):**
    - Circular (`32 × 32 px`, ex.: `Play/Pause` em Mídia) ou Pílula (`h-8 px-3.5`, ex.: `Iniciar` em Foco).
    - Fundo `--btn-primary-bg`, texto/ícone `--btn-primary-fg`.
- **Botões Secundários:**
    - Circular `28 × 28 px` (navegação de mídia) ou `32 × 32 px` (`RotateCcw` no Foco) ou pílula `h-7 px-3` (`Limpar` no Shelf), usando `--surface-elevated` / `--ink-secondary`.
- **Módulo Mídia:**
    - **Capa editorial nítida no vidro:** Sem caixa quadrada nem borrão excessivo — a capa real aparece nítida à direita (`w-[62%]`) dissolvendo suavemente da direita para a esquerda com `mask-image` + leve scrim vertical, preservando visualização clara da arte e contraste total no texto à esquerda.
    - Zona 2 (`56px`): Título (`15px`, semibold) e artista (`12px`, `--ink-secondary`) colados à esquerda com largura total livre.
    - Zona 3 (`32px`): Scrubber (`0:00` + trilha `3px` + `0:00`) à esquerda + controles (`SkipBack`, `Play/Pause` primário, `SkipForward`) à direita.
- **Módulo Shelf:**
    - Zona 2 (`56px`): Superfície limpa (`R = 10px`, fundo `--surface-subtle`, borda sólida fina `--rim-base`, sem borda tracejada genérica) ou grade horizontal de cards.
    - Zona 3 (`32px`): Contador em `tabular-nums` à esquerda + ação `Limpar` à direita.
- **Módulo Foco:**
    - Zona 2 (`56px`): `CircularProgress` CSS puro (`44 × 44 px`, `strokeWidth: 2.5`, sem quadrado) + display `28px` + subtítulo de ciclo à esquerda; seletor de preset `25m / 50m` (`h-[30px] p-[3px]`) à direita.
    - Zona 3 (`32px`): Toggle de som (`Volume2`/`VolumeX`) + status da pausa à esquerda; `RotateCcw` (`32 × 32 px`) e botão primário `Iniciar` (`h-8`) à direita.

---

## 7. Diretrizes de Animação e Transições (GSAP — Motion System v2.4)

Fonte: `src/styles/motion.ts` (`gsap` + `@gsap/react` + `CustomEase`). **Não utilizar Motion/Framer Motion.**

### 4 Personalidades Físicas (`CustomEase`)

- **`EASE_SNAP`** (`M0,0 C0.2,0.9 0.25,1 1,1`): micro-interações de alta frequência (cliques, press, hover, Play/Pause, Skip) — resposta imediata no frame 0.
- **`EASE_MORPH`** (`M0,0 C0.18,1.02 0.26,1 1,1`): morph da cápsula e indicadores deslizantes — overshoot microscópico (~1–2%) para massa orgânica sem bounce caricato.
- **`EASE_SETTLE`** (`M0,0 C0.12,0.96 0.22,1 1,1`): _follow-through_ das camadas internas (`header`, `body`, `footer`) assentando logo após a cápsula.
- **`EASE_EXIT`** (`M0,0 C0.4,0 0.9,0.5 1,1`): saídas rápidas e limpas (~25–30% mais curtas que entradas).

### Hierarquia de 4 Níveis (Todas `< 300ms`)

1. **Nível 1 — Micro-tátil (`90–150 ms`):** `hoverBreath` (`scale: 1.035`, `140ms`), `Play/Pause` micro-pop, impulso direcional `x: ±2.5px` em `SkipBack`/`SkipForward`, knob tátil no scrubber e `active:scale-[0.92–0.95]`.
2. **Nível 2 — Troca de contexto (`170–210 ms`):** `SegmentedTabs` e presets `25m/50m` com indicador deslizante (`190ms`) + _squash & stretch_ sutil (`scaleX: 1.07, scaleY: 0.94 → 1`); conteúdo entra em arco curto (`x: ±8px, y: 2px → 0`, `180ms`, `tabTlRef.current?.kill()`).
3. **Nível 3 — Morph de superfície (`210–270 ms`):**
    - **Expansão (`270 ms`):** morph de `width`/`height`/`borderRadius` + _squash & stretch_ orgânico no eixo de crescimento (`getMorphSquash`) + **follow-through** interrompível (`header` `0.04s / 180ms`, `body` `0.08s / 220ms`, `footer` `0.105s / 210ms`) sem resetar `autoAlpha` em reversões no meio do voo.
    - **Recolhimento (`210 ms`):** saída rápida das camadas (`85ms`, `EASE_EXIT`) + recolhimento com micro-compressão.
4. **Nível 4 — Feedback de evento (`220–260 ms`):** pulso no anel `CircularProgress` ao iniciar/concluir Pomodoro (`scale: 1.055–1.09 → 1`), reação do ícone do dropzone no `isDragOver` + pulso tátil no shell ao soltar arquivo, e _landing squash_ (`0.985 → 1`) ao pousar o snap magnético.

### Ergonomia, Performance 60fps e Acessibilidade

- **Doherty Threshold:** `HOVER_INTENT_MS = 130 ms` com resposta imediata no frame 0; `COLLAPSE_GRACE_MS = 320 ms` tolerando saídas rápidas (_Postel's law_).
- **Lei de Fitts:** alvos clicáveis generosos (`32×32 px` em Skip/Volume, `26 px` de altura nas abas/presets, `24×24 px` no botão `×` dos cards do Shelf e `6 px` de margem lógica no _click-through_).
- **WebView2 & Acessibilidade:** zero `filter: blur()` animado em subárvores DOM, `contain: layout style` no container morfável (`.liquid-glass-morph`), higiene estrita (`useGSAP`, `kill()`, `overwrite: "auto"`) e suporte nativo a `prefers-reduced-motion` (`motionDuration()`).

---

## 8. Regras de Consistência para Novas Telas e Módulos

1. **Todo novo módulo na ilha** deve obrigatoriamente usar a marcação `data-layer="body"` (altura `56px`) e `data-layer="footer"` (altura `32px`) para herdar automaticamente a coreografia GSAP de 3 camadas e a transição direcional entre abas.
2. **Nunca criar variações arbitrárias de altura** no estado expandido (`400 × 176 px` fixo).
3. **Nunca hardcodar cores hex/rgba avulsas** em componentes — usar exclusivamente os tokens CSS de `src/styles/tokens.css` para manter paridade automática entre _Smoked Glass_ e _Crystal Glass_.
4. **Respeitar o grid 4/8pt** e a concentricidade (`R_interno = 12px` para elementos encostados no padding externo de `16px`).
5. **Preservar o silêncio do estado `idle`:** nenhuma informação, texto ou ícone deve ser adicionado à pílula em repouso.
6. **Janelas secundárias (ex.: Configurações na Fase 5)** devem reutilizar `--font-sans`, a mesma paleta de tokens neutros, `.tabular-nums`, raios concêntricos e a mesma contenção cromática monocromática.
