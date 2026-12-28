# FlowNotch — Notch Inteligente Modular para Windows

Utilitário desktop open-source para Windows 10 e Windows 11 que traz **pílulas independentes acopladas fisicamente às bordas da tela** em acabamento **MacBook Black (`#000000`)** com encaixes côncavos (_inverted corners_) e opacidade ajustável, reunindo controle universal de mídia via Windows SMTC + WASAPI, bandeja temporária de arquivos (_File Shelf_) e modo foco (Pomodoro) em um único overlay ultraleve — construído com **Tauri v2**, **Rust**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **GSAP** e **Zustand**.

---

[![Release](https://img.shields.io/badge/Release-v1.0.0-000000?style=flat)](https://github.com/Jhnvida/flow-notch/releases)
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
- [Pílulas e Dimensões](#pílulas-e-dimensões)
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

O **FlowNotch** atua como uma **camada ambiental de produtividade** (_ambient layer_) para Windows 10 e Windows 11. Inspirado no **MacBook Notch**, na **Dynamic Island** e nas **Apple Human Interface Guidelines (HIG)**, o aplicativo renderiza **três pílulas independentes** (**Mídia**, **Arquivos** e **Foco**) acopladas fisicamente às bordas da tela com encaixes côncavos contínuos (`clip-path: path(...)`).

Todas as pílulas compartilham **uma única janela overlay transparente** (1 único processo WebView2) com _hit-test_ multi-retângulo nativo em Rust — mantendo o consumo em **`~34 MB` de RAM**, _click-through_ total fora das pílulas para jogos e aplicativos, `WS_EX_NOACTIVATE` (nunca rouba foco) e suporte completo a múltiplos monitores, escalas DPI e jogos em _Borderless Fullscreen_.

---

## Funcionalidades Principais

- **3 Pílulas Independentes em Overlay Único:** **Mídia**, **Arquivos** e **Foco** possuem estado, expansão, ativação e posicionamento magnético independentes dentro de 1 único WebView2.
- **Notch Acoplado com Encaixes Côncavos & Fila Conectada:** Cada pílula encosta em `0 px` na borda do monitor em qualquer uma das **8 âncoras** (topo, base, cantos e laterais). Quando duas ou três pílulas compartilham a mesma borda, elas se conectam automaticamente em fila com fenda de `3 px`, mantendo curvas côncavas apenas nas pontas externas.
- **Acabamento MacBook Black (`#000000`) + Opacidade Configurável:** Paleta opaca de alto contraste alinhada à Apple HIG nos temas **Preto**, **Claro** e **Sistema**, com controle deslizante de **Opacidade (`45%–100%`)** que ativa blur suave automaticamente quando translúcido e mantém `0 px` de blur em `100%`.
- **Mídia Universal (Windows SMTC + WASAPI):** Controle nativo de qualquer player do sistema (Spotify, YouTube, Edge, Chrome, VLC, Apple Music) sem login ou chaves de API, com miniatura `44 × 44 px`, capa direcional com crossfade de `180 ms`, barrinha de progresso de `2 px` no modo compacto, medidor WASAPI em tempo real e scrubber navegável por teclado (`←`/`→` em incrementos de `5s`).
- **File Shelf (Bandeja Temporária):** Arraste arquivos de qualquer janela até a pílula de Arquivos para estacioná-los temporariamente e arraste-os individualmente ou em lote para navegadores, chats ou IDEs via drag-out nativo (`tauri-plugin-drag`).
- **Modo Foco (Pomodoro):** Temporizador sem _drift_ (`25m/5m` e `50m/10m`) com anel de progresso circular e alerta sonoro sintetizado via Web Audio API.
- **Configurações Inline & Tela Cheia:** Acessíveis pelo ícone de engrenagem na pílula de Mídia ou pelo clique esquerdo no ícone da bandeja do Windows, organizadas em **Interface** (_Pílulas ativas_, _Tema_, _Opacidade_, _Monitor_) e **Sistema** (_Manter visível em tela cheia_, _Iniciar com o Windows_, _Atalho global configurável_).
- **Atalho Global Dinâmico:** Abre e recolhe a pílula principal de qualquer aplicativo com `Alt + Shift + N` (personalizável direto pelo teclado com validação de atalhos reservados e detecção de conflitos Win32).

---

## Pílulas e Dimensões

| Pílula / Estado            | Horizontal (`top-*` / `bottom-*`) | Vertical (`center-left` / `center-right`) | Descrição                                                                         |
| :------------------------- | :-------------------------------: | :---------------------------------------: | :-------------------------------------------------------------------------------- |
| **Repouso (`idle`)**       |            `116 × 32`             |                `32 × 116`                 | Largura unificada para Mídia, Arquivos e Foco com ícone centralizado limpo.       |
| **Compacto — Mídia ativa** |            `240 × 32`             |                `32 × 240`                 | Capa `20×20` com crossfade `180ms`, título, 4 barras WASAPI e progresso `2px`.    |
| **Compacto — Foco ativo**  |            `116 × 32`             |                `32 × 116`                 | Anel circular `18×18` e contador `tabular-nums` do ciclo Pomodoro.                |
| **Expandido — Mídia**      |            `392 × 168`            |                `392 × 168`                | Miniatura `44×44`, capa direcional com fade, scrubber acessível (`±5s`) e botões. |
| **Expandido — Arquivos**   |            `376 × 160`            |                `376 × 160`                | Dropzone e carrossel horizontal de cards com drag-out nativo e `Limpar`.          |
| **Expandido — Foco**       |            `352 × 160`            |                `352 × 160`                | Display `28px`, presets `25m / 50m`, alerta sonoro e controles de ciclo.          |
| **Configurações (inline)** |            `392 × 384`            |                `392 × 384`                | Mesma largura da Mídia; blocos **Interface** e **Sistema** sem rolagem.           |

---

## Performance e Pegada

Métricas medidas na build de produção (Windows 11 x64):

| Métrica                             |  FlowNotch (Tauri v2 + Rust)  | Equivalente típico em Electron |
| :---------------------------------- | :---------------------------: | :----------------------------: |
| **Instalador NSIS (`.exe`)**        |          **1,63 MB**          |          80 – 140 MB           |
| **Instalador MSI (`.msi`)**         |          **2,35 MB**          |          90 – 150 MB           |
| **Memória RAM (overlay 3 pílulas)** |          **~34 MB**           |          180 – 350 MB          |
| **Blur GPU em 100% opaco**          |           **Zero**            |              Alto              |
| **Roubo de foco da janela ativa**   | **Zero (`WS_EX_NOACTIVATE`)** |           Frequente            |

---

## Tecnologias Utilizadas

### Desktop & Backend Nativo

- **[Tauri v2](https://v2.tauri.app/):** Framework desktop ultraleve baseado em WebView2 e Rust.
- **[Rust (Edition 2024)](https://www.rust-lang.org/):** Overlay no work-area do monitor, _hit-test_ multi-retângulo 60Hz, detecção de tela cheia (_Borderless Fullscreen_ `HWND_TOPMOST`), SMTC/WASAPI e atalhos globais.
- **[windows-rs](https://github.com/microsoft/windows-rs):** Bindings oficiais Win32/WinRT para integração nativa com o Windows.
- **[Serde & Serde JSON](https://serde.rs/):** Serialização IPC e persistência em `%APPDATA%\com.joaov.flow-notch\settings.json`.

### Frontend & Interface

- **[React 19](https://react.dev/)** + **[TypeScript](https://www.typescriptlang.org/):** Interface declarativa e tipagem ponta a ponta.
- **[Lucide React](https://lucide.dev/):** Iconografia vetorial monocromática consistente.
- **[Tailwind CSS v4](https://tailwindcss.com/):** Motor CSS integrado ao Vite com tokens semânticos em `tokens.css`.
- **[GSAP (`gsap` + `@gsap/react`)](https://gsap.com/):** Coreografia de animações com `CustomEase`, `clip-path` contínuo e respeito a `prefers-reduced-motion`.
- **[Zustand](https://zustand-demo.pmnd.rs/):** Estado leve e independente para pílulas, mídia, arquivos e foco.

### Tooling & Build

- **[Vite 8](https://vite.dev/)** + **[pnpm](https://pnpm.io/):** HMR instantâneo e builds determinísticos.

---

## Estrutura do Projeto

```text
flow-notch/
├── src/                        # Frontend React + TypeScript
│   ├── components/
│   │   ├── notch/              # NotchShell (clip-path côncavo + drag) e OverlayStage (fila)
│   │   ├── ui/                 # CrossfadeImage (180ms)
│   │   └── modules/            # Módulos funcionais
│   │       ├── focus/          # CircularProgress, CompactFocus, FocusModule
│   │       ├── media/          # CompactMedia, CompactProgressBar, MediaModule
│   │       ├── settings/       # SettingsModule (Interface/Sistema), ShortcutRecorder
│   │       └── shelf/          # ShelfModule (drag-in / drag-out)
│   ├── hooks/                  # useMediaProgress (interpolação local sem IPC extra)
│   ├── stores/                 # usePillsStore, useMediaStore, useFocusStore, useShelfStore
│   ├── styles/                 # index.css, tokens.css e motion.ts (GSAP)
│   ├── types/                  # Tipos TypeScript (AnchorPosition, GlassTheme)
│   ├── utils/                  # shortcuts.ts (+ shortcuts.test.ts) e sound.ts
│   ├── App.tsx                 # Raiz do overlay multi-pílula
│   └── main.tsx                # Ponto de entrada React
├── src-tauri/                  # Backend nativo em Rust (Tauri v2)
│   ├── capabilities/           # Permissões e capacidades do runtime Tauri
│   ├── icons/                  # Ícones quadrados oficiais (.ico, .icns, PNGs)
│   ├── src/
│   │   ├── media/              # Windows SMTC e medidor WASAPI em tempo real
│   │   ├── settings/           # AppSettings, PillsSettings, opacidade e tema do Windows
│   │   ├── shelf/              # Inspeção de arquivos e integração com o Explorador
│   │   ├── shortcuts/          # Validação, conflitos Win32 e registro dinâmico
│   │   ├── windows/            # Overlay rcWork, click-through multi-rect, fullscreen
│   │   ├── commands.rs         # Comandos Tauri IPC
│   │   ├── lib.rs              # Inicialização, plugins e handlers
│   │   ├── main.rs             # Ponto de entrada Windows
│   │   └── tray.rs             # Ícone minimalista na bandeja (clique esquerdo → Configurações)
│   ├── Cargo.toml              # Manifesto de crates e perfil release (LTO + strip)
│   └── tauri.conf.json         # Configuração da janela overlay e instaladores
├── DESIGN.md                   # Especificação viva do Design System (Apple HIG)
├── LICENSE                     # Licença MIT
├── index.html                  # Documento HTML raiz
├── package.json                # Manifesto de dependências e scripts pnpm
├── pnpm-lock.yaml              # Lockfile determinístico
├── tsconfig.json               # Configuração TypeScript
└── vite.config.ts              # Configuração Vite + Tailwind CSS v4
```

---

## Pré-requisitos

Antes de executar o projeto localmente no Windows 10 (build 1903+) ou Windows 11 (64-bit), certifique-se de possuir:

- [Node.js](https://nodejs.org/) (versão 22.0.0 ou superior recomendada)
- [pnpm](https://pnpm.io/) (versão 10 ou superior recomendada)
- [Rust e Cargo](https://www.rust-lang.org/tools/install) instalados via `rustup`
- [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) (toolchain MSVC para compilação nativa no Windows)
- [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) (incluso nativamente no Windows 11)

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

- `feat:` Novas funcionalidades, pílulas ou integrações nativas.
- `fix:` Correções de bugs na interface, posicionamento ou comandos Rust.
- `docs:` Alterações e melhorias na documentação técnica.
- `style:` Ajustes visuais, tokens de tema ou formatação sem impacto comportamental.
- `refactor:` Refatorações na arquitetura de componentes, stores ou módulos Rust.
- `perf:` Otimizações de memória, renderização, animações ou tempo de compilação.
- `build:` Modificações nas dependências, Cargo ou empacotamento Tauri.
- `chore:` Tarefas rotineiras de manutenção e infraestrutura.

---

## Licença

Este projeto é distribuído sob a licença **MIT**. Consulte o arquivo [LICENSE](./LICENSE) para mais detalhes.
