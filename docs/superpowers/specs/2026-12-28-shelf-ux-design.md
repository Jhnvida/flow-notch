# FlowNotch — Redesign de UX da Aba de Arquivos (Shelf)

**Data:** 2026-12-28  
**Escopo:** Módulo de Arquivos (`ShelfModule`), estado da bandeja (`useShelfStore`) e integração de arraste externo/interno (`OverlayStage`).

---

## 1. Intenção e Objetivo

Transformar a aba de **Arquivos** em uma bandeja temporária ("espaço de estacionamento") realmente fluida e previsível dentro da altura fixa do notch (`408 × 188 px`), onde o usuário possa estacionar, conferir, adicionar e puxar arquivos para fora sem sustos visuais, sem perda de contexto e sem excesso de ruído visual.

### Objetivos
- **Preservar contexto sempre:** ao arrastar novos arquivos sobre uma bandeja que já possui itens, os itens estacionados permanecem visíveis e estáveis.
- **Arraste de saída sem falsos positivos:** puxar um item da bandeja para outro aplicativo nunca pode disparar o estado visual de "soltar aqui".
- **Mais densidade com legibilidade:** exibir ~3 itens simultaneamente no espaço horizontal disponível sem sacrificar identificação clara do arquivo.
- **Feedback discreto e útil:** confirmação clara para adição, duplicata (destaque no item existente + aviso breve) e remoção, sem saltos de layout.
- **Rolagem horizontal fluida e limpa:** navegação natural por roda do mouse, trackpad e setas sutis, com fade suave nas bordas indicando continuidade sem poluição visual.

### Não-objetivos / Anti-objetivos
- Não alterar a altura fixa do notch expandido (`408 × 188 px`) para o módulo de Arquivos.
- Não adicionar barras de ferramentas pesadas, badges coloridos ou múltiplos indicadores visuais competindo pela atenção.
- Não substituir toda a tela por um overlay de drop quando já houver itens estacionados.
- Não reescrever o sistema de drag nativo do Tauri (`@crabnebula/tauri-plugin-drag`), apenas coordenar o ciclo de vida dele com o estado de `isDragOver`.

---

## 2. Abordagens Consideradas

1. **Abordagem A — Faixa horizontal densa + slot magnético compacto à esquerda *(Escolhida)***  
   Mantém `408 × 188 px`, cartões mais compactos (~122 px, exibindo ~3 itens ao mesmo tempo) e um slot compacto (~76 px) que desliza suavemente na primeira posição durante arraste externo, mantendo os itens existentes visíveis e com deslocamento mínimo.
2. **Abordagem B — Grade expansível em 2 colunas**  
   Aumenta a altura do notch dinamicamente para exibir até 6 itens em grade. Descartada por introduzir mudança de altura ao alternar abas e cobrir mais área da tela.
3. **Abordagem C — Faixa horizontal + apenas moldura ativa**  
   Mantém os cartões imóveis e destaca apenas a borda externa no drag. Descartada como abordagem principal por ser menos tátil, embora seu princípio de estabilidade tenha sido incorporado mantendo o slot da Abordagem A compacto.

---

## 3. Especificação de UX e Comportamento

### 3.1 Layout e Dimensões (dentro de `408 × 188 px`)
- **Área do corpo (`data-layer="body"`):** ocupa toda a altura útil entre `NotchHeader` (`28 px`) e rodapé (`32 px`).
- **Estado vazio (`items.length === 0`):**
  - Caixa tracejada limpa ocupando o corpo inteiro com mensagem direta (`"Arraste arquivos ou cole texto/imagem"`).
  - Quando `isDragOver` ativa no estado vazio: a própria caixa ganha realce sutil (`--surface-control` + borda `--rim-top`) e texto `"Solte para estacionar na bandeja"` — mesmo container, zero salto de layout.
- **Estado populado (`items.length > 0`):**
  - Faixa horizontal (`flex items-center gap-2 overflow-x-auto`) com cartões compactos de largura `120–128 px` e altura `62 px`, exibindo **3 itens completos** (ou 2 + prévia clara do 3º) na largura de `380 px` internos.
  - Cada cartão exibe:
    - Ícone de tipo (ou miniatura `28 × 28 px` para imagem colada) à esquerda;
    - Nome truncado (1 linha, `12.5 px` / `font-medium`, `--ink-primary`) e metadado curto abaixo (`11 px`, `tabular-nums`, `--ink-tertiary`);
    - Botão de remover (`×`) discreto no canto superior direito, visível no hover/foco do cartão (sem roubar largura do texto quando inativo).
  - **Indicador de rolagem limpo:** em vez de excesso de chrome, aplica-se `mask-image` com fade sutil (`16 px`) apenas nas bordas que possuem conteúdo oculto, acompanhado de botões de seta minimalistas que aparecem apenas quando o ponteiro está sobre a bandeja e há overflow naquela direção.

### 3.2 Slot Magnético Compacto ao Arrastar (com itens existentes)
- Quando um arraste **externo** entra no notch e já existem itens na bandeja:
  1. Os cartões existentes **permanecem visíveis** e legíveis.
  2. Um **slot magnético compacto** (`width: 76 px`, `height: 62 px`, borda `1px dashed var(--rim-top)`, fundo `var(--surface-control)`) abre suavemente na **primeira posição** (animando `width`, `marginRight` e `opacity` em `180 ms` com `EASE_SETTLE`, respeitando `prefers-reduced-motion`), causando deslocamento lateral mínimo (~84 px) sem esconder os arquivos já estacionados.
  3. O conteúdo do slot é minimalista: ícone `+` (ou seta para baixo) e rótulo curto `"Soltar"`.
  4. A borda do notch acende sutilmente (`highlightBorder`) e o texto do rodapé muda discretamente para `"Solte para adicionar à bandeja"` — mantendo os botões do rodapé no lugar, sem piscar.
  5. Se o arraste sair sem soltar, o slot fecha suavemente de volta para `0 px`.

### 3.3 Proteção contra Arraste Interno (Drag-Out)
- `useShelfStore` passa a manter `isDraggingOut: boolean`.
- Ao iniciar `startDragOut(paths)` (seja arrastando um item ou `"Arrastar todos"`):
  - `isDraggingOut` é definido como `true` e `isDragOver` é forçado para `false`.
  - No `finally` de `startDrag(...)`, após uma breve janela de acomodação (`150 ms`), `isDraggingOut` volta para `false`.
- Tanto o listener nativo `onDragDropEvent` quanto os handlers HTML (`onDragEnter`, `onDragOver`, `onDrop`) em `OverlayStage` **ignoram completamente** eventos enquanto `isDraggingOut === true`.
- Resultado: puxar um arquivo da bandeja para fora nunca abre o slot de drop nem pisca a borda do notch.

### 3.4 Feedback Visual Discreto (Adição, Duplicata e Remoção)
- **Adição:** novos itens entram na primeira posição (mesmo local onde estava o slot) com animação curta de entrada (`autoAlpha` + micro-escala) e realce passageiro de borda (`--border-strong` → `--border-subtle` em ~600 ms). A lista rola suavemente para `scrollLeft = 0` se estiver deslocada.
- **Duplicata:** ao soltar ou colar um item que já existe na bandeja:
  - Nenhum item é duplicado;
  - `useShelfStore` registra `highlightedItemId` (limpo automaticamente após `900 ms`) e define aviso no rodapé: `"Já está na bandeja"` (ou `"Alguns arquivos já estavam na bandeja"` quando misto);
  - `ShelfModule` rola suavemente até o cartão existente (`scrollIntoView({ inline: "nearest", behavior: "smooth" })`) e aplica um pulso sutil de escala + borda `--rim-top` no cartão.
- **Remoção:** clicar em `×` (ou pressionar `Delete`/`Backspace` focado) anima suavemente o colapso do cartão (`opacity`, `scale` e `width` em `130 ms`) antes de removê-lo do array, evitando que os cartões vizinhos pulem abruptamente.
- **Rodapé estável:** sempre mantém altura `32 px` fixa; o texto de status à esquerda faz transição suave para avisos temporários (`3 s`) sem mover os botões à direita (`"Arrastar todos"` quando há >1 arquivo e `"Limpar"`).

---

## 4. Escopo de Arquivos a Alterar (no plano de implementação)
- `src/stores/useShelfStore.ts`: `isDraggingOut`, `highlightedItemId`, retorno/aviso de duplicatas em `addPaths` e `addTextSnippet`.
- `src/components/notch/OverlayStage.tsx`: ignorar eventos de drag-in enquanto `isDraggingOut` estiver ativo.
- `src/components/modules/shelf/ShelfModule.tsx`: cartões compactos (`120–128 px`), slot magnético compacto na primeira posição, rolagem fluida com fade lateral discreto, feedback de adição/duplicata/remoção.
