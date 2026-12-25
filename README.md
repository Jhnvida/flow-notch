# FlowNotch — Ilha Flutuante Inteligente para Windows

Utilitário desktop open-source para Windows 10 e Windows 11 que introduz uma **ilha flutuante inteligente** no topo central da tela com estética **Liquid Glass**, reunindo controle universal de mídia via Windows SMTC, bandeja temporária de arquivos (_File Shelf_) e modo foco (Pomodoro), construído com **Tauri v2**, **Rust**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **Motion** e **Zustand**.

---

[![Tauri v2](https://img.shields.io/badge/Tauri-2.0-24C8D8?style=flat&logo=tauri&logoColor=white)](https://v2.tauri.app/)
[![Rust](https://img.shields.io/badge/Rust-2024-000000?style=flat&logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![React 19](https://img.shields.io/badge/React-19.1-61DAFB?style=flat&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.0-646CFF?style=flat&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4.3-06B6D4?style=flat&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Motion](https://img.shields.io/badge/Motion-15.0-FFF312?style=flat&logo=framer&logoColor=black)](https://motion.dev/)
[![Zustand](https://img.shields.io/badge/Zustand-5.1-443E38?style=flat)](https://zustand-demo.pmnd.rs/)
[![pnpm](https://img.shields.io/badge/Package_Manager-pnpm-F69220?style=flat&logo=pnpm&logoColor=white)](https://pnpm.io/)
[![Windows](https://img.shields.io/badge/Platform-Windows_10%2F11-0078D6?style=flat&logo=windows&logoColor=white)](https://www.microsoft.com/windows)
[![Licença MIT](https://img.shields.io/badge/License-MIT-green?style=flat)](#licença)

---

## Sumário

- [Visão Geral](#visão-geral)
- [Funcionalidades Principais](#funcionalidades-principais)
- [Estados e Módulos da Ilha](#estados-e-módulos-da-ilha)
- [Tecnologias Utilizadas](#tecnologias-utilizadas)
- [Estrutura do Projeto](#estrutura-do-projeto)
- [Pré-requisitos](#pré-requisitos)
- [Instalação e Execução](#instalação-e-execução)
- [Scripts Disponíveis](#scripts-disponíveis)
- [Padrões de Versionamento](#padrões-de-versionamento)
- [Licença](#licença)

---

## Visão Geral

O **FlowNotch** atua como uma **camada ambiental de produtividade** (_ambient layer_) para Windows 10 e Windows 11. Inspirado no conceito de _Dynamic Island_, mas projetado especificamente para fluxos de trabalho com múltiplas janelas no desktop, o aplicativo permanece discreto no topo central da tela enquanto inativo e se expande com física de mola (_spring physics_) somente quando agrega valor ao usuário.

Construído sobre **Tauri v2** com backend nativo em **Rust** e interface em **React 19 + Tailwind CSS v4**, o projeto prioriza leveza extrema (baixo consumo de RAM e binário compacto em comparação a alternativas em Electron), transparência sem bordas com suporte a DPI, comportamento não intrusivo (_click-through_ e ocultação automática em tela cheia) e acabamento visual em **Liquid Glass** nos temas _Smoked Glass_ e _Crystal Glass_.

---

## Funcionalidades Principais

- **Ilha Flutuante Sempre no Topo (`Always-on-Top`):** Janela transparente, sem moldura e sem entrada na barra de tarefas, posicionada automaticamente no topo central do monitor com suporte a escala de DPI e ocultação automática em aplicativos ou jogos em tela cheia.
- **Mídia Universal (Windows SMTC):** Controle nativo de qualquer player em execução no sistema (Spotify, YouTube, navegador, Apple Music) sem necessidade de login ou chaves de API, exibindo capa do álbum, faixa, artista, progresso e controles de reprodução.
- **File Shelf (Bandeja Temporária):** Área de arrastar e soltar no topo da tela para estacionar arquivos temporariamente e movê-los rapidamente entre janelas, pastas, navegadores ou editores.
- **Modo Foco (Pomodoro):** Temporizador integrado à pílula compacta com acompanhamento visual discreto e controles rápidos para ciclos de trabalho profundo.
- **Estética Liquid Glass & Spring Physics:** Tokens visuais adaptativos (_Smoked Glass_ e _Crystal Glass_) com alto contraste e transições elásticas orquestradas pelo **Motion**.
- **Integração com Bandeja do Sistema:** Acesso rápido a configurações, escolha de tema e preferências diretamente pela área de notificação do Windows.

---

## Estados e Módulos da Ilha

| Estado / Módulo | Identificador | Descrição                                                                           |
| --------------- | ------------- | ----------------------------------------------------------------------------------- |
| **Minimizado**  | `idle`        | Pílula compacta e discreta no topo central da tela sem interferir nas janelas.      |
| **Compacto**    | `compact`     | Exibição resumida de atividade ativa (faixa em reprodução ou timer em andamento).   |
| **Expandido**   | `expanded`    | Painel completo em Liquid Glass com alternância entre abas e controles interativos. |
| **Mídia**       | `media`       | Aba dedicada ao controle universal de reprodução via Windows SMTC.                  |
| **File Shelf**  | `shelf`       | Aba para armazenamento temporário e arraste de arquivos entre aplicações.           |
| **Modo Foco**   | `focus`       | Aba com timer Pomodoro e controle de sessões de concentração.                       |

---

## Tecnologias Utilizadas

### Desktop & Backend Nativo

- **[Tauri v2](https://v2.tauri.app/):** Framework desktop ultraleve baseado em WebView2 e Rust para geração de binários enxutos e baixo uso de memória.
- **[Rust (Edition 2024)](https://www.rust-lang.org/):** Camada nativa responsável pelo gerenciamento de janela, posicionamento com suporte a DPI, bandeja do sistema e integrações com APIs do Windows.
- **[Serde & Serde JSON](https://serde.rs/):** Serialização e desserialização tipada na comunicação IPC entre o backend Rust e o frontend.

### Frontend & Interface

- **[React 19](https://react.dev/):** Biblioteca para construção declarativa da interface da ilha e de seus módulos.
- **[TypeScript](https://www.typescriptlang.org/):** Tipagem estática ponta a ponta para estados da ilha, abas, temas e contratos IPC.
- **[Lucide React](https://lucide.dev/):** Conjunto consistente de ícones vetoriais para controles de mídia, foco e configurações.

### Estilização, Animações & Estado

- **[Tailwind CSS v4](https://tailwindcss.com/):** Motor atômico integrado diretamente ao Vite (`@tailwindcss/vite`) combinado a tokens customizados em `tokens.css`.
- **[Motion](https://motion.dev/):** Biblioteca de animações com física de mola (_spring physics_) para transições fluidas entre os estados da ilha.
- **[Zustand](https://zustand-demo.pmnd.rs/):** Gerenciamento de estado leve e reativo para sincronização entre módulos da interface.

### Tooling & Build

- **[Vite 8](https://vite.dev/):** Servidor de desenvolvimento com HMR instantâneo e empacotador do frontend.
- **[pnpm](https://pnpm.io/):** Gerenciador de pacotes rápido e determinístico.

---

## Estrutura do Projeto

```text
flow-notch/
├── public/                     # Recursos estáticos públicos
├── src/                        # Frontend React + TypeScript
│   ├── assets/                 # Imagens e vetores estáticos
│   ├── components/             # Componentes da interface organizados por domínio
│   │   ├── island/             # Container principal e shell da ilha em Liquid Glass
│   │   ├── modules/            # Módulos funcionais da ilha
│   │   │   ├── focus/          # Módulo de Modo Foco (Pomodoro)
│   │   │   ├── media/          # Módulo de Mídia Universal (Windows SMTC)
│   │   │   └── shelf/          # Módulo File Shelf (bandeja de arquivos)
│   │   └── settings/           # Painel e controles de preferências
│   ├── hooks/                  # Hooks customizados e integração com eventos Tauri
│   ├── stores/                 # Stores globais gerenciadas com Zustand
│   ├── styles/                 # Folhas de estilo globais e tokens do Design System
│   │   ├── index.css           # Diretivas Tailwind v4 e classes utilitárias Liquid Glass
│   │   └── tokens.css          # Tokens visuais (Smoked Glass, Crystal Glass e dimensões)
│   ├── types/                  # Definições de tipos TypeScript (IslandState, IslandTab, GlassTheme)
│   ├── App.tsx                 # Componente raiz da ilha
│   └── main.tsx                # Ponto de entrada do frontend React
├── src-tauri/                  # Backend nativo em Rust (Tauri v2)
│   ├── capabilities/           # Permissões e capacidades do runtime Tauri
│   ├── icons/                  # Ícones da aplicação para empacotamento Windows
│   ├── src/                    # Código-fonte Rust modularizado
│   │   ├── media/              # Integração com mídia do sistema (Windows SMTC)
│   │   ├── shelf/              # Operações nativas de arquivos do File Shelf
│   │   ├── windows/            # Posicionamento top-center, DPI e controle de janela Win32
│   │   ├── commands.rs         # Comandos Tauri expostos via IPC para o frontend
│   │   ├── lib.rs              # Inicialização da aplicação, setup da janela e handlers
│   │   ├── main.rs             # Ponto de entrada do executável Windows
│   │   └── tray.rs             # Configuração da bandeja do sistema (System Tray)
│   ├── Cargo.toml              # Manifesto de crates e perfis de otimização release
│   └── tauri.conf.json         # Configuração da janela transparente, build e bundle
├── index.html                  # Documento HTML raiz servido pelo Vite
├── package.json                # Manifesto de dependências e scripts pnpm
├── pnpm-lock.yaml              # Bloqueio determinístico de versões do pnpm
├── tsconfig.json               # Configuração do compilador TypeScript
└── vite.config.ts              # Configuração do Vite e plugin Tailwind CSS v4
```

---

## Pré-requisitos

Antes de executar o projeto localmente no Windows 10 (build 1903+) ou Windows 11 (64-bit), certifique-se de possuir:

- [Node.js](https://nodejs.org/) (versão 20.0.0 ou superior recomendada)
- [pnpm](https://pnpm.io/) (versão 10 ou superior recomendada)
- [Rust e Cargo](https://www.rust-lang.org/tools/install) instalados via `rustup`
- [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) (toolchain MSVC para compilação nativa no Windows)
- [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) (já incluso nativamente no Windows 11)

---

## Instalação e Execução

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

    O comando sobe automaticamente o servidor Vite em `http://localhost:1420`, compila o backend Rust e abre a janela transparente do FlowNotch posicionada no topo central do monitor primário.

4. **Gere o instalador de produção (opcional):**

    ```bash
    pnpm tauri build
    ```

---

## Scripts Disponíveis

| Comando            | Descrição                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------ |
| `pnpm dev`         | Inicia apenas o servidor de desenvolvimento do Vite (`http://localhost:1420`) com HMR.     |
| `pnpm build`       | Executa a checagem de tipos (`tsc`) e compila os ativos do frontend em `dist/`.            |
| `pnpm preview`     | Inicia um servidor HTTP local para inspecionar o build compilado do frontend.              |
| `pnpm tauri dev`   | Inicia o aplicativo desktop completo (Vite + Rust/Tauri v2) com recarregamento automático. |
| `pnpm tauri build` | Compila o frontend e gera o binário nativo e os instaladores otimizados de produção.       |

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

Este projeto é distribuído sob a licença **MIT**. Consulte o arquivo `LICENSE` para mais detalhes.
