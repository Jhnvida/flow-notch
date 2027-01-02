# FlowNotch — Notch Inteligente Modular para Windows

Utilitário desktop open-source para Windows 10 e Windows 11 que traz um **notch unificado acoplado fisicamente às bordas da tela** em acabamento **Monochrome Architectural Glass** com encaixes côncavos (_inverted corners_) e opacidade calibrada para WCAG AA, reunindo controle universal de mídia (Windows SMTC multi-sessão + espectro FFT via WASAPI), bandeja temporária de arquivos e clipboard (_File Shelf_), sensor dinâmico de microfone e modo foco (Pomodoro) em um único overlay ultraleve — construído com **Tauri v2**, **Rust**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **GSAP** e **Zustand**.

---

[![Release](https://img.shields.io/badge/Release-v1.1.0-000000?style=flat)](https://github.com/Jhnvida/flow-notch/releases)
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

## Visão Geral

O **FlowNotch** atua como uma **camada ambiental de produtividade** (_ambient layer_) para Windows 10 e Windows 11. O aplicativo renderiza um **notch unificado com abas** (**Mídia**, **Arquivos** e **Foco**) em **uma única janela overlay transparente** (1 único processo WebView2) com _hit-test_ nativo em Rust — mantendo o consumo em **`~34 MB` de RAM**, _click-through_ total fora do notch, `WS_EX_NOACTIVATE` (não rouba foco no hover), CSP estrita e suporte completo a múltiplos monitores, escalas DPI e jogos em _Borderless Fullscreen_.

---

## Funcionalidades Principais

- **Notch Unificado com 8 Âncoras & Ghost Magnets:** Encosta em `0 px` em qualquer uma das **8 bordas do monitor** com curvas côncavas contínuas (`clip-path: path(...)`), preview visual das âncoras ao arrastar e seletor 3×3 acessível por teclado em Configurações.
- **Monochrome Architectural Glass (`Escuro`, `Claro` e `Sistema` em tempo real):** Paleta monocromática de alto contraste (WCAG AA) com opacidade calibrada (`68%–100%`) e sincronização automática com o tema do Windows.
- **Mídia Universal Multi-Sessão (Windows SMTC + WASAPI FFT):** Controle nativo de qualquer player (Spotify, YouTube, Edge, Chrome, VLC, Apple Music), alternância entre múltiplas sessões ativas, espectro FFT em tempo real (16/24/32-bit PCM & Float), controle de volume por scroll com mute clicável e scrubber navegável por teclado (`←`/`→` ±5s).
- **File Shelf (Bandeja de Arquivos & Clipboard):** Arraste arquivos ou cole textos/imagens (`Colar` ou `Ctrl+V`). Snippets e capturas são materializados em arquivos temporários efêmeros para permitir **drag-out nativo** individual ou em lote (**Arrastar todos**), com persistência leve de caminhos, desfazer limpeza (5s) e abertura confiável no Explorer via `SHOpenFolderAndSelectItems`.
- **Modo Foco (Pomodoro) & Orquestração:** Temporizador monotônico sem _drift_ (`25m/5m` e `50m/10m`, pausa longa automática no 4º ciclo, extensão `+5m`), alerta sonoro sintetizado via Web Audio API (opt-in) e opção de pausar mídia automaticamente ao concluir o foco.
- **Sensor Dinâmico de Microfone (WASAPI):** Materializa um controle discreto de **Mute Global do Microfone** em 1 clique sempre que um aplicativo ativa a captura de áudio (Teams, Meet, Discord).
- **Configurações Inline, Privacidade & Bandeja:** Ocultação em capturas/gravações (`WDA_EXCLUDEFROMCAPTURE`), visibilidade em tela cheia por monitor, autostart, atalho global personalizável (`Alt + Shift + N`) e menu de contexto customizado na bandeja com ações rápidas.

---

## Dimensões

| Estado / Superfície           | Horizontal (`top-*` / `bottom-*`) | Vertical (`center-left` / `center-right`) |
| :---------------------------- | :-------------------------------: | :---------------------------------------: |
| **Repouso / Foco (`idle`)**   |            `164 × 30`             |                `30 × 164`                 |
| **Compacto (Mídia/Volume)**   |            `264 × 30`             |                `30 × 264`                 |
| **Compacto Duo (Mídia+Foco)** |            `316 × 30`             |                `30 × 316`                 |
| **Módulos Expandidos (3)**    |            `408 × 188`            |                `408 × 188`                |
| **Configurações (inline)**    |     `408 × min(436, vh - 48)`     |         `408 × min(436, vh - 48)`         |

---

## Estrutura do Projeto

```text
flow-notch/
├── src/                        # Frontend React 19 + TypeScript + Tailwind CSS v4
│   ├── components/
│   │   ├── notch/              # OverlayStage, NotchShell, notchGeometry, NotchHeader, CompactNotchView, TrayContextMenu
│   │   ├── ui/                 # Button, CrossfadeImage, EmptyState, SegmentedControl, Slider, SurfaceCard, Switch
│   │   └── modules/            # focus/, media/, settings/, shelf/
│   ├── stores/                 # usePillsStore, useMediaStore, useFocusStore, useShelfStore
│   ├── styles/                 # index.css, tokens.css e motion.ts (GSAP)
│   ├── types/                  # AnchorPosition, GlassTheme
│   └── utils/                  # shelf.ts, shortcuts.ts, sound.ts, ipc.ts
├── src-tauri/                  # Backend nativo em Rust (Tauri v2)
│   ├── capabilities/           # Permissões mínimas (core:default, drag:default)
│   └── src/
│       ├── media/              # SMTC multi-sessão, analisador FFT WASAPI e volume/microfone
│       ├── settings/           # AppSettings (escrita atômica) e resolução de tema Windows
│       ├── shelf/              # Inspeção, materialização efêmera e SHOpenFolderAndSelectItems
│       ├── shortcuts/          # Validação, conflitos Win32 e registro dinâmico
│       ├── windows/            # Overlay rcWork, monitor.rs, hit-test e fullscreen por monitor
│       ├── commands.rs         # Comandos Tauri IPC
│       ├── lib.rs              # Inicialização, plugins e handlers
│       └── tray.rs             # Ícone e menu de contexto na bandeja do Windows
├── tests/                      # Suíte unitária (node --test)
├── DESIGN.md                   # Especificação do Design System (v5.0)
└── .github/workflows/build.yml # CI: tsc, pnpm test, cargo test, cargo clippy e build NSIS
```

---

## Instalação e Execução

```bash
pnpm install
pnpm tauri dev
```

### Scripts Disponíveis

| Comando                                                                          | Descrição                                                        |
| :------------------------------------------------------------------------------- | :--------------------------------------------------------------- |
| `pnpm dev`                                                                       | Servidor de desenvolvimento Vite (`http://localhost:1420`).      |
| `pnpm build`                                                                     | Checagem de tipos (`tsc`) e build de produção do frontend.       |
| `pnpm test`                                                                      | Executa a suíte de testes unitários do frontend (`node --test`). |
| `pnpm tauri dev`                                                                 | Executa o app desktop completo (Vite + Rust/Tauri v2).           |
| `pnpm tauri build`                                                               | Gera binário nativo e instaladores NSIS (`.exe`) e MSI (`.msi`). |
| `cargo test --manifest-path src-tauri/Cargo.toml`                                | Executa testes unitários do backend Rust.                        |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` | Validação estática Clippy no backend Rust.                       |

---

## Licença

Distribuído sob a licença **MIT**. Consulte [LICENSE](./LICENSE).
