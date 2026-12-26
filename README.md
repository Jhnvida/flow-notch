# FlowNotch — Ilha Flutuante Inteligente para Windows

Utilitário desktop open-source para Windows 10 e Windows 11 que introduz uma **ilha flutuante inteligente** em estética **Liquid Glass** com posicionamento magnético em 8 pontos da tela, reunindo controle universal de mídia via Windows SMTC + WASAPI, bandeja temporária de arquivos (_File Shelf_) e modo foco (Pomodoro), construído com **Tauri v2**, **Rust**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **GSAP** e **Zustand**.

---

[![Release](https://img.shields.io/badge/Release-v1.0.0-111318?style=flat)](https://github.com/Jhnvida/flow-notch/releases)
[![Tauri v2](https://img.shields.io/badge/Tauri-2.0-24C8D8?style=flat&logo=tauri&logoColor=white)](https://v2.tauri.app/)
[![Rust](https://img.shields.io/badge/Rust-2024-000000?style=flat&logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![React 19](https://img.shields.io/badge/React-19.1-61DAFB?style=flat&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.0-646CFF?style=flat&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4.3-06B6D4?style=flat&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![GSAP](https://img.shields.io/badge/GSAP-3.15-88CE02?style=flat&logo=greensock&logoColor=black)](https://gsap.com/)
[![Zustand](https://img.shields.io/badge/Zustand-5.1-443E38?style=flat)](https://zustand-demo.pmnd.rs/)
[![pnpm](https://img.shields.io/badge/Package_Manager-pnpm-F69220?style=flat&logo=pnpm&logoColor=white)](https://pnpm.io/)
[![Windows](https://img.shields.io/badge/Platform-Windows_10%2F11_x64-0078D6?style=flat&logo=windows&logoColor=white)](https://www.microsoft.com/windows)
[![Licença MIT](https://img.shields.io/badge/License-MIT-green?style=flat)](#licença)

---

## Sumário

- [Visão Geral](#visão-geral)
- [Funcionalidades Principais](#funcionalidades-principais)
- [Estados e Módulos da Ilha](#estados-e-módulos-da-ilha)
- [Performance e Pegada](#performance-e-pegada)
- [Tecnologias Utilizadas](#tecnologias-utilizadas)
- [Estrutura do Projeto](#estrutura-do-projeto)
- [Pré-requisitos](#pré-requisitos)
- [Instalação e Execução](#instalação-e-execução)
- [Scripts Disponíveis](#scripts-disponíveis)
- [Padrões de Versionamento](#padrões-de-versionamento)
- [Licença](#licença)

---

## Visão Geral

O **FlowNotch** atua como uma **camada ambiental de produtividade** (_ambient layer_) para Windows 10 e Windows 11. Inspirado no conceito de _Dynamic Island_, mas projetado especificamente para fluxos de trabalho com múltiplas janelas no desktop, o aplicativo permanece discreto enquanto inativo e se expande com animações fluidas somente quando agrega valor ao usuário.

Construído sobre **Tauri v2** com backend nativo em **Rust** e interface em **React 19 + Tailwind CSS v4**, o projeto prioriza leveza extrema (`~34 MB` de RAM em repouso e instalador de `1.63 MB`), transparência sem bordas com suporte a múltiplos monitores e escalas DPI, comportamento não intrusivo (`WS_EX_NOACTIVATE`, _click-through_ dinâmico e ocultação automática em tela cheia) e acabamento visual em **Liquid Glass** nos temas _Smoked Glass_ e _Crystal Glass_.

---

## Funcionalidades Principais

- **Posicionamento Magnético (8 Pontos) & Pílula Adaptativa:** Arraste a ilha livremente para qualquer um dos 8 pontos de ancoragem da tela (topo, base e todas as 6 laterais), com _ghost preview_ nativo Win32 (`WS_EX_LAYERED`), animação física _Spring Snap_ ao soltar, respeito automático à Barra de Tarefas (`rcWork`), suporte a múltiplos monitores/DPI e transposição exata `horizontal ↔ vertical` nas laterais.
- **Ilha Flutuante Sempre no Topo (`Always-on-Top`):** Janela transparente, sem moldura e sem entrada na barra de tarefas, com `WS_EX_NOACTIVATE` (nunca rouba foco), _click-through_ dinâmico fora da área real da pílula e ocultação automática em jogos ou vídeos em tela cheia.
- **Mídia Universal (Windows SMTC + WASAPI):** Controle nativo de qualquer player em execução no sistema (Spotify, YouTube, Edge, Chrome, VLC, Apple Music) sem necessidade de login ou chaves de API, exibindo capa editorial, faixa, artista, barra de progresso interativa e medidor de áudio em tempo real via WASAPI.
- **File Shelf (Bandeja Temporária):** Arraste arquivos de qualquer pasta ou aplicativo até a ilha para estacioná-los temporariamente e arraste-os individualmente ou em lote para navegadores, chats ou IDEs via drag-out nativo (`tauri-plugin-drag`).
- **Modo Foco (Pomodoro) & Modo Compacto Combinado:** Temporizador sem _drift_ (`25m/5m` e `50m/10m`) com alerta sonoro sintetizado via Web Audio API e modo `CompactDual` que exibe Mídia e Foco simultaneamente na pílula compacta.
- **Atalho Global Dinâmico:** Abre e recolhe a ilha a partir de qualquer aplicativo com `Alt + Shift + N` (padrão configurável via `settings.json`), com validação de atalhos reservados do Windows e detecção de conflitos Win32.
- **Estética Liquid Glass & Animações GSAP:** Tokens monocromáticos adaptativos (_Smoked Glass_ e _Crystal Glass_), cantos arquitetônicos de `14px` no modo expandido e coreografia GPU-acelerada com `GSAP` + `CustomEase` orientada pela âncora ativa.

---

## Estados e Módulos da Ilha

| Estado / Módulo      | Identificador | Dimensões (Horizontal / Vertical) | Descrição                                                                                |
| :------------------- | :-----------: | :-------------------------------: | :--------------------------------------------------------------------------------------- |
| **Repouso**          |    `idle`     |        `104×24` / `24×104`        | Cápsula limpa e discreta encostada na borda ancorada sem interferir nas janelas.         |
| **Compacto — Mídia** |   `compact`   |        `240×36` / `36×240`        | Capa, título e 4 barras de áudio WASAPI em tempo real (com texto vertical nas laterais). |
| **Compacto — Foco**  |   `compact`   |        `116×34` / `34×116`        | Anel de progresso circular e contador `tabular-nums` do ciclo Pomodoro ativo.            |
| **Compacto — Dual**  |   `compact`   |        `296×36` / `36×296`        | Exibição combinada de Mídia + Foco ativos simultaneamente na pílula.                     |
| **Expandido**        |  `expanded`   |      `400×176` (`R = 14px`)       | Painel completo em Liquid Glass com alternância suave entre as 3 abas.                   |
| **Mídia**            |    `media`    |                 —                 | Aba dedicada ao controle universal de reprodução via Windows SMTC.                       |
| **Arquivos (Shelf)** |    `shelf`    |                 —                 | Aba para estacionamento temporário e arraste nativo de arquivos entre aplicações.        |
| **Foco**             |    `focus`    |                 —                 | Aba com timer Pomodoro, presets `25m / 50m` e controle de ciclos.                        |

---

## Performance e Pegada

Métricas medidas na build de produção (`v1.0.0`, Windows 11 x64):

| Métrica                           |  FlowNotch (Tauri v2 + Rust)  | Equivalente típico em Electron |
| :-------------------------------- | :---------------------------: | :----------------------------: |
| **Instalador NSIS (`.exe`)**      |          **1,63 MB**          |          80 – 140 MB           |
| **Instalador MSI (`.msi`)**       |          **2,35 MB**          |          90 – 150 MB           |
| **Executável standalone**         |          **4,86 MB**          |          120 – 250 MB          |
| **Memória RAM em repouso**        |          **~34 MB**           |          180 – 350 MB          |
| **Roubo de foco da janela ativa** | **Zero (`WS_EX_NOACTIVATE`)** |           Frequente            |

---

## Tecnologias Utilizadas

### Desktop & Backend Nativo

- **[Tauri v2](https://v2.tauri.app/):** Framework desktop ultraleve baseado em WebView2 e Rust para geração de binários enxutos e baixo consumo de memória.
- **[Rust (Edition 2024)](https://www.rust-lang.org/):** Camada nativa responsável pelo posicionamento magnético, _ghost preview_ Win32 (`UpdateLayeredWindow`), _click-through_, detecção de tela cheia, controle de mídia SMTC/WASAPI e atalhos globais.
- **[windows-rs](https://github.com/microsoft/windows-rs):** Bindings oficiais Win32/WinRT para integração direta com APIs do Windows sem dependências externas pesadas.
- **[Serde & Serde JSON](https://serde.rs/):** Serialização tipada na comunicação IPC e persistência de preferências em `settings.json`.

### Frontend & Interface

- **[React 19](https://react.dev/):** Biblioteca para construção declarativa da interface da ilha e de seus módulos.
- **[TypeScript](https://www.typescriptlang.org/):** Tipagem estática ponta a ponta para estados da ilha, âncoras, abas, temas e contratos IPC.
- **[Lucide React](https://lucide.dev/):** Conjunto consistente de ícones vetoriais monocromáticos.

### Estilização, Animações & Estado

- **[Tailwind CSS v4](https://tailwindcss.com/):** Motor atômico integrado ao Vite (`@tailwindcss/vite`) combinado aos tokens Liquid Glass em `tokens.css`.
- **[GSAP (`gsap` + `@gsap/react`)](https://gsap.com/):** Coreografia de animações com `CustomEase` criticamente amortecido, sem `filter: blur()` animado e 100% acelerada por GPU.
- **[Zustand](https://zustand-demo.pmnd.rs/):** Gerenciamento de estado leve e reativo para sincronização entre os módulos da ilha.

### Tooling & Build

- **[Vite 8](https://vite.dev/):** Servidor de desenvolvimento com HMR instantâneo e empacotador do frontend.
- **[pnpm](https://pnpm.io/):** Gerenciador de pacotes rápido e determinístico.

---

## Estrutura do Projeto

```text
flow-notch/
├── src/                        # Frontend React + TypeScript
│   ├── components/
│   │   ├── island/             # IslandShell, CompactDual, SegmentedTabs
│   │   └── modules/            # Módulos funcionais da ilha
│   │       ├── focus/          # CircularProgress, CompactFocus, FocusModule
│   │       ├── media/          # CompactMedia, MediaModule
│   │       └── shelf/          # ShelfModule (drag-in / drag-out)
│   ├── stores/                 # Stores Zustand e orquestração (syncCompactSource)
│   ├── styles/                 # index.css, tokens.css (Liquid Glass) e motion.ts (GSAP)
│   ├── types/                  # Tipos TypeScript (IslandState, AnchorPosition, GlassTheme)
│   ├── utils/                  # shortcuts.ts (+ shortcuts.test.ts) e sound.ts (Web Audio)
│   ├── App.tsx                 # Alinhamento dinâmico das 8 âncoras e raiz da ilha
│   └── main.tsx                # Ponto de entrada do frontend React
├── src-tauri/                  # Backend nativo em Rust (Tauri v2)
│   ├── capabilities/           # Permissões e capacidades do runtime Tauri
│   ├── icons/                  # Ícones oficiais quadrados do FlowNotch (.ico, .icns, PNGs)
│   ├── src/
│   │   ├── media/              # Windows SMTC e medidor de áudio WASAPI em tempo real
│   │   ├── settings/           # Persistência em settings.json e tema do Windows
│   │   ├── shelf/              # Inspeção de arquivos e integração com o Explorador
│   │   ├── shortcuts/          # Validação, detecção de conflitos e registro dinâmico
│   │   ├── windows/            # Click-through, fullscreen, snap magnético e preview Win32
│   │   ├── commands.rs         # Comandos Tauri expostos via IPC para o frontend
│   │   ├── lib.rs              # Inicialização da aplicação, plugins e handlers
│   │   ├── main.rs             # Ponto de entrada do executável Windows
│   │   └── tray.rs             # Ícone minimalista na bandeja do Windows
│   ├── Cargo.toml              # Manifesto de crates e perfil release (LTO + strip)
│   └── tauri.conf.json         # Configuração da janela transparente, build e instaladores
├── DESIGN.md                   # Especificação viva do Design System Liquid Glass
├── LICENSE                     # Licença MIT
├── index.html                  # Documento HTML raiz servido pelo Vite
├── package.json                # Manifesto de dependências e scripts pnpm
├── pnpm-lock.yaml              # Bloqueio determinístico de versões do pnpm
├── tsconfig.json               # Configuração do compilador TypeScript
└── vite.config.ts              # Configuração do Vite e plugin Tailwind CSS v4
```

---

## Pré-requisitos

Antes de executar o projeto localmente no Windows 10 (build 1903+) ou Windows 11 (64-bit), certifique-se de possuir:

- [Node.js](https://nodejs.org/) (versão 22.0.0 ou superior recomendada)
- [pnpm](https://pnpm.io/) (versão 10 ou superior recomendada)
- [Rust e Cargo](https://www.rust-lang.org/tools/install) instalados via `rustup`
- [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) (toolchain MSVC para compilação nativa no Windows)
- [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) (já incluso nativamente no Windows 11)

---

## Instalação e Execução

### Download Direto (Usuário Final)

Baixe o instalador pronto para Windows 10/11 (64-bit) na aba **[Releases](https://github.com/Jhnvida/flow-notch/releases)**:

- **Instalador NSIS (Recomendado):** `FlowNotch_1.0.0_x64-setup.exe`
- **Pacote MSI:** `FlowNotch_1.0.0_x64_en-US.msi`

### Execução em Desenvolvimento

1. **Clone o repositório:**

    ```bash
    git clone https://github.com/Jhnvida/flow-notch.git
    cd flow-notch
    ```

2. **Instale as dependências do frontend:**

    ```bash
    pnpm install
    ```

3. **Inicie a aplicação desktop em modo de desenvolvimento:**

    ```bash
    pnpm tauri dev
    ```

4. **Gere os instaladores de produção (opcional):**

    ```bash
    pnpm tauri build
    ```

---

## Scripts Disponíveis

| Comando                                           | Descrição                                                                                  |
| :------------------------------------------------ | :----------------------------------------------------------------------------------------- |
| `pnpm dev`                                        | Inicia apenas o servidor de desenvolvimento do Vite (`http://localhost:1420`) com HMR.     |
| `pnpm build`                                      | Executa a checagem de tipos (`tsc`) e compila os ativos do frontend em `dist/`.            |
| `pnpm preview`                                    | Inicia um servidor HTTP local para inspecionar o build compilado do frontend.              |
| `pnpm test`                                       | Executa a suíte de testes unitários do frontend (`node --test`).                           |
| `pnpm tauri dev`                                  | Inicia o aplicativo desktop completo (Vite + Rust/Tauri v2) com recarregamento automático. |
| `pnpm tauri build`                                | Compila o frontend e gera o binário nativo e os instaladores NSIS (`.exe`) e MSI (`.msi`). |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Executa todos os testes unitários e Win32 do backend Rust.                                 |

---

## Padrões de Versionamento

Este repositório adota a especificação [Conventional Commits](https://www.conventionalcommits.org/pt-br/):

- `feat:` Novas funcionalidades, módulos da ilha ou integrações nativas.
- `fix:` Correções de bugs na interface, posicionamento de janela ou comandos Rust.
- `docs:` Alterações e melhorias na documentação técnica.
- `style:` Ajustes visuais, tokens de tema ou formatação sem impacto comportamental.
- `refactor:` Refatorações na arquitetura de componentes, stores ou módulos Rust.
- `perf:` Otimizações de memória, renderização, animações ou tempo de compilação.
- `build:` Modificações nas dependências, Cargo ou configurações de empacotamento Tauri.
- `chore:` Tarefas rotineiras de manutenção e infraestrutura.

---

## Licença

Este projeto é distribuído sob a licença **MIT**. Consulte o arquivo [LICENSE](./LICENSE) para mais detalhes.
