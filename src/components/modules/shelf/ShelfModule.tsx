import gsap from "gsap";
import {
    ArrowDownToLine,
    ChevronLeft,
    ChevronRight,
    File,
    FileArchive,
    FileCode2,
    FileText,
    Film,
    Folder,
    GripHorizontal,
    Image,
    Music,
    Plus,
    Type,
    Undo2,
    X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePillsStore } from "../../../stores/usePillsStore";
import { type ShelfFileKind, type ShelfItem, useShelfStore } from "../../../stores/useShelfStore";
import { EASE_EXIT, EASE_FLUID, motionDuration, prefersReducedMotion } from "../../../styles/motion";
import { Button } from "../../ui/Button";

function FileKindIcon({ kind }: { kind: ShelfFileKind }) {
    const props = {
        size: 15,
        strokeWidth: 1.7,
        className: "shrink-0",
        style: { color: "var(--ink-secondary)" },
    };

    switch (kind) {
        case "image":
            return <Image {...props} />;
        case "pdf":
        case "doc":
            return <FileText {...props} />;
        case "code":
            return <FileCode2 {...props} />;
        case "archive":
            return <FileArchive {...props} />;
        case "audio":
            return <Music {...props} />;
        case "video":
            return <Film {...props} />;
        case "folder":
            return <Folder {...props} />;
        case "text":
            return <Type {...props} />;
        default:
            return <File {...props} />;
    }
}

function buildEdgeFadeMask(left: boolean, right: boolean): string | undefined {
    if (left && right) {
        return "linear-gradient(to right, transparent 0px, #000 16px, #000 calc(100% - 16px), transparent 100%)";
    }
    if (left) {
        return "linear-gradient(to right, transparent 0px, #000 16px, #000 100%)";
    }
    if (right) {
        return "linear-gradient(to right, #000 0px, #000 calc(100% - 16px), transparent 100%)";
    }
    return undefined;
}

export function ShelfModule() {
    const items = useShelfStore((s) => s.items);
    const lastClearedItems = useShelfStore((s) => s.lastClearedItems);
    const isDragOver = useShelfStore((s) => s.isDragOver);
    const highlightedItemId = useShelfStore((s) => s.highlightedItemId);
    const recentlyAddedIds = useShelfStore((s) => s.recentlyAddedIds);
    const notice = useShelfStore((s) => s.notice);
    const removeItem = useShelfStore((s) => s.removeItem);
    const clear = useShelfStore((s) => s.clear);
    const undoClear = useShelfStore((s) => s.undoClear);
    const startDragOut = useShelfStore((s) => s.startDragOut);
    const revealInExplorer = useShelfStore((s) => s.revealInExplorer);
    const copyItemToClipboard = useShelfStore((s) => s.copyItemToClipboard);
    const addTextSnippet = useShelfStore((s) => s.addTextSnippet);
    const addImageBlob = useShelfStore((s) => s.addImageBlob);

    const scrollRef = useRef<HTMLDivElement>(null);
    const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
    const dragOriginRef = useRef<{ x: number; y: number; paths: string[] } | null>(null);
    const dragCleanupRef = useRef<(() => void) | null>(null);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(false);

    useEffect(() => {
        return () => {
            dragCleanupRef.current?.();
            dragCleanupRef.current = null;
        };
    }, []);

    const syncScrollIndicators = useCallback(() => {
        const el = scrollRef.current;
        if (!el) {
            setCanScrollLeft(false);
            setCanScrollRight(false);
            return;
        }
        setCanScrollLeft(el.scrollLeft > 2);
        setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    }, []);

    useEffect(() => {
        syncScrollIndicators();
        const el = scrollRef.current;
        if (!el) return;
        const ro = new ResizeObserver(() => syncScrollIndicators());
        ro.observe(el);
        return () => ro.disconnect();
    }, [items.length, isDragOver, syncScrollIndicators]);

    useEffect(() => {
        if (recentlyAddedIds.length === 0) return;
        const el = scrollRef.current;
        if (el && el.scrollLeft > 2) {
            el.scrollTo({ left: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
        }

        const addedEls = recentlyAddedIds
            .map((id) => cardRefs.current.get(id))
            .filter((node): node is HTMLDivElement => Boolean(node));

        if (addedEls.length === 0) return;
        const reduced = prefersReducedMotion();
        gsap.fromTo(
            addedEls,
            { autoAlpha: 0, x: reduced ? 0 : -4 },
            {
                autoAlpha: 1,
                x: 0,
                clearProps: "opacity,visibility,transform",
                duration: motionDuration(0.2),
                stagger: reduced ? 0 : 0.02,
                ease: EASE_FLUID,
                overwrite: "auto",
            },
        );
    }, [recentlyAddedIds]);

    useEffect(() => {
        if (!highlightedItemId) return;
        const cardEl = cardRefs.current.get(highlightedItemId);
        if (!cardEl) return;

        cardEl.scrollIntoView({
            inline: "nearest",
            block: "nearest",
            behavior: prefersReducedMotion() ? "auto" : "smooth",
        });
    }, [highlightedItemId]);

    useEffect(() => {
        if (!isDragOver) return;
        const el = scrollRef.current;
        if (el && el.scrollLeft > 2) {
            el.scrollTo({ left: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
        }
    }, [isDragOver]);

    const handleRemoveItem = (id: string, cardEl: HTMLElement | null) => {
        if (!cardEl || prefersReducedMotion()) {
            removeItem(id);
            return;
        }
        gsap.to(cardEl, {
            autoAlpha: 0,
            scale: 0.92,
            width: 0,
            minWidth: 0,
            paddingLeft: 0,
            paddingRight: 0,
            marginRight: -8,
            duration: motionDuration(0.13),
            ease: EASE_EXIT,
            overwrite: "auto",
            onComplete: () => removeItem(id),
        });
    };

    const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
        const el = scrollRef.current;
        if (!el || el.scrollWidth <= el.clientWidth) return;
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (delta !== 0) {
            e.preventDefault();
            el.scrollLeft += delta;
            syncScrollIndicators();
        }
    };

    const scrollByStep = (direction: -1 | 1) => {
        const el = scrollRef.current;
        if (!el) return;
        el.scrollBy({ left: direction * 130, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    };

    const armNativeDrag = (e: React.MouseEvent, paths: string[]) => {
        if (e.button !== 0 || paths.length === 0) return;
        if ((e.target as HTMLElement).closest("[data-no-drag]")) return;
        e.preventDefault();

        dragOriginRef.current = { x: e.clientX, y: e.clientY, paths };

        const onMove = (moveEvent: MouseEvent) => {
            const origin = dragOriginRef.current;
            if (!origin) return;
            const dx = moveEvent.clientX - origin.x;
            const dy = moveEvent.clientY - origin.y;
            if (Math.hypot(dx, dy) >= 5) {
                dragOriginRef.current = null;
                cleanup();
                void startDragOut(origin.paths);
            }
        };

        const onUp = () => {
            dragOriginRef.current = null;
            cleanup();
        };

        const cleanup = () => {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
            if (dragCleanupRef.current === cleanup) {
                dragCleanupRef.current = null;
            }
        };

        dragCleanupRef.current?.();
        dragCleanupRef.current = cleanup;
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
    };

    useEffect(() => {
        const onPaste = (e: ClipboardEvent) => {
            if (!usePillsStore.getState().expanded) return;
            const dt = e.clipboardData;
            if (!dt) return;
            const imgItem = Array.from(dt.items).find((i) => i.type.startsWith("image/"));
            if (imgItem) {
                const file = imgItem.getAsFile();
                if (file) {
                    e.preventDefault();
                    void addImageBlob(file);
                    return;
                }
            }
            const text = dt.getData("text/plain");
            if (text.trim()) {
                e.preventDefault();
                addTextSnippet(text);
            }
        };
        window.addEventListener("paste", onPaste);
        return () => window.removeEventListener("paste", onPaste);
    }, [addImageBlob, addTextSnippet]);

    const draggablePaths = items.map((i) => i.path).filter(Boolean);

    const statusText = (() => {
        if (isDragOver && items.length > 0) return "Solte para adicionar à bandeja";
        if (notice) return notice;
        if (items.length === 0) return "Bandeja vazia";
        if (items.length === 1) {
            const only = items[0];
            return only.source === "text" || only.source === "image"
                ? "1 item · clique para copiar ou arraste"
                : "1 arquivo · arraste para outro app";
        }
        return `${items.length} itens · arraste ou clique`;
    })();

    const isErrorNotice =
        Boolean(notice) &&
        !isDragOver &&
        (notice!.includes("Não foi possível") ||
            notice!.includes("Falha") ||
            notice!.includes("não encontrado") ||
            notice!.includes("muito grande") ||
            notice!.includes("Limite"));

    const handleCardClick = (item: ShelfItem) => {
        if (item.source === "text" || item.source === "image") {
            void copyItemToClipboard(item);
        }
    };

    const handleCardDoubleClick = (item: ShelfItem) => {
        if (!item.source || item.source === "file") {
            void revealInExplorer(item);
        }
    };

    const handleCardKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, item: ShelfItem) => {
        if (e.key === "Delete" || e.key === "Backspace") {
            e.preventDefault();
            handleRemoveItem(item.id, e.currentTarget.closest<HTMLElement>("[data-shelf-card]"));
        }
    };

    const edgeMask = buildEdgeFadeMask(canScrollLeft, canScrollRight);

    return (
        <div className="flex h-full w-full flex-col justify-between gap-2.5">
            <div data-layer="body" className="relative min-h-0 flex-1 w-full">
                {items.length === 0 ? (
                    <div
                        className="flex h-full w-full items-center justify-center gap-2 rounded-[10px] px-4 transition-[background-color,border-color]"
                        style={{
                            background: isDragOver ? "var(--surface-control)" : "var(--surface-card)",
                            border: isDragOver ? "1.5px dashed var(--rim-top)" : "1px dashed var(--border-subtle)",
                            transitionDuration: "var(--dur-fast)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        {isDragOver && (
                            <ArrowDownToLine
                                size={15}
                                strokeWidth={1.85}
                                className="shrink-0"
                                style={{ color: "var(--ink-primary)" }}
                            />
                        )}
                        <p
                            className="truncate text-[13px] leading-none"
                            style={{
                                color: isDragOver ? "var(--ink-primary)" : "var(--ink-secondary)",
                                fontWeight: isDragOver ? 500 : 400,
                            }}
                        >
                            {isDragOver ? "Solte para estacionar na bandeja" : "Arraste arquivos ou cole texto/imagem"}
                        </p>
                    </div>
                ) : (
                    <div className="group/strip relative h-full w-full">
                        <div
                            ref={scrollRef}
                            onWheel={handleWheel}
                            onScroll={syncScrollIndicators}
                            className="shelf-scroll flex h-full w-full items-center overflow-x-auto"
                            style={{
                                WebkitMaskImage: edgeMask,
                                maskImage: edgeMask,
                            }}
                        >
                            <div
                                aria-hidden={!isDragOver}
                                className="flex h-[62px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] transition-[width,margin-right,opacity,border-color]"
                                style={{
                                    width: isDragOver ? 76 : 0,
                                    marginRight: isDragOver ? 8 : 0,
                                    opacity: isDragOver ? 1 : 0,
                                    background: "var(--surface-control)",
                                    border: isDragOver ? "1px dashed var(--rim-top)" : "0px solid transparent",
                                    transitionDuration: "200ms",
                                    transitionTimingFunction: "var(--ease-fluid)",
                                    willChange: "width, opacity",
                                }}
                            >
                                <div className="flex flex-col items-center justify-center gap-1 px-2 whitespace-nowrap">
                                    <Plus size={14} strokeWidth={2} style={{ color: "var(--ink-primary)" }} />
                                    <span
                                        className="text-[11px] leading-none font-medium"
                                        style={{ color: "var(--ink-primary)" }}
                                    >
                                        Soltar
                                    </span>
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                {items.map((item) => {
                                    const isClipItem = item.source === "text" || item.source === "image";
                                    const canDrag = Boolean(item.path);
                                    const isHighlighted = highlightedItemId === item.id;
                                    const isRecent = recentlyAddedIds.includes(item.id);
                                    const borderColor = isHighlighted
                                        ? "var(--rim-top)"
                                        : isRecent
                                          ? "var(--border-strong)"
                                          : "var(--border-subtle)";

                                    return (
                                        <div
                                            key={item.id}
                                            ref={(node) => {
                                                if (node) cardRefs.current.set(item.id, node);
                                                else cardRefs.current.delete(item.id);
                                            }}
                                            data-shelf-card
                                            data-no-window-drag
                                            className="glass-card group relative flex h-[62px] w-[124px] shrink-0 items-center overflow-hidden rounded-[10px] transition-[background-color,border-color,transform] hover:bg-(--surface-control)"
                                            style={{
                                                background: isHighlighted
                                                    ? "var(--surface-control)"
                                                    : "var(--surface-card)",
                                                border: `1px solid ${borderColor}`,
                                                transitionDuration: "var(--dur-fast)",
                                                transitionTimingFunction: "var(--ease-snap)",
                                            }}
                                        >
                                            <button
                                                type="button"
                                                aria-label={
                                                    isClipItem
                                                        ? `${item.name}, ${item.sizeLabel}. Pressione Enter para copiar ou Delete para remover.`
                                                        : `${item.name}, ${item.sizeLabel}. Pressione Enter para abrir no Explorador ou Delete para remover.`
                                                }
                                                onMouseDown={canDrag ? (e) => armNativeDrag(e, [item.path]) : undefined}
                                                onClick={() => handleCardClick(item)}
                                                onDoubleClick={() => handleCardDoubleClick(item)}
                                                onKeyDown={(e) => handleCardKeyDown(e, item)}
                                                title={
                                                    isClipItem
                                                        ? `${item.name} — Clique para copiar ou arraste para outro app`
                                                        : `${item.name} — Arraste para outro app ou dê duplo clique para abrir no Explorador`
                                                }
                                                className={`flex h-full w-full min-w-0 items-center gap-2.5 px-2.5 text-left outline-none active:scale-[0.98] ${
                                                    canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                                                }`}
                                            >
                                                {item.source === "image" && item.imageDataUrl ? (
                                                    <img
                                                        src={item.imageDataUrl}
                                                        alt={item.name}
                                                        className="h-7 w-7 shrink-0 rounded-[6px] object-cover"
                                                        style={{ border: "1px solid var(--rim-base)" }}
                                                    />
                                                ) : (
                                                    <FileKindIcon kind={item.kind} />
                                                )}

                                                <div className="min-w-0 flex-1">
                                                    <p
                                                        className="truncate text-[12.5px] leading-tight font-medium"
                                                        style={{ color: "var(--ink-primary)" }}
                                                    >
                                                        {item.name}
                                                    </p>
                                                    <p
                                                        className="mt-0.5 truncate tabular-nums text-[11px] leading-tight"
                                                        style={{ color: "var(--ink-tertiary)" }}
                                                    >
                                                        {item.sizeLabel}
                                                    </p>
                                                </div>
                                            </button>

                                            <button
                                                type="button"
                                                data-no-drag
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleRemoveItem(
                                                        item.id,
                                                        e.currentTarget.closest<HTMLElement>("[data-shelf-card]"),
                                                    );
                                                }}
                                                aria-label={`Remover ${item.name}`}
                                                className="absolute top-0.5 right-0.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full opacity-0 transition-[opacity,background-color,color,transform] outline-none group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 hover:bg-(--surface-control-hover) hover:text-(--ink-primary) active:scale-[0.88]"
                                                style={{
                                                    background: "var(--surface-control)",
                                                    color: "var(--ink-tertiary)",
                                                    transitionDuration: "var(--dur-micro)",
                                                    transitionTimingFunction: "var(--ease-snap)",
                                                }}
                                            >
                                                <X size={11} strokeWidth={2} />
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <button
                            type="button"
                            data-no-drag
                            tabIndex={canScrollLeft ? 0 : -1}
                            aria-hidden={!canScrollLeft}
                            onClick={() => scrollByStep(-1)}
                            aria-label="Rolar arquivos para a esquerda"
                            className={`absolute top-1/2 left-0.5 z-10 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full transition-[opacity,background-color,transform] outline-none hover:bg-(--surface-control-hover) active:scale-95 ${
                                canScrollLeft
                                    ? "pointer-events-auto opacity-0 group-hover/strip:opacity-100 focus-visible:opacity-100"
                                    : "pointer-events-none opacity-0"
                            }`}
                            style={{
                                background: "var(--surface-control)",
                                border: "1px solid var(--border-subtle)",
                                color: "var(--ink-primary)",
                                transitionDuration: "var(--dur-fast)",
                                transitionTimingFunction: "var(--ease-snap)",
                            }}
                        >
                            <ChevronLeft size={13} strokeWidth={1.85} />
                        </button>

                        <button
                            type="button"
                            data-no-drag
                            tabIndex={canScrollRight ? 0 : -1}
                            aria-hidden={!canScrollRight}
                            onClick={() => scrollByStep(1)}
                            aria-label="Rolar arquivos para a direita"
                            className={`absolute top-1/2 right-0.5 z-10 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full transition-[opacity,background-color,transform] outline-none hover:bg-(--surface-control-hover) active:scale-95 ${
                                canScrollRight
                                    ? "pointer-events-auto opacity-0 group-hover/strip:opacity-100 focus-visible:opacity-100"
                                    : "pointer-events-none opacity-0"
                            }`}
                            style={{
                                background: "var(--surface-control)",
                                border: "1px solid var(--border-subtle)",
                                color: "var(--ink-primary)",
                                transitionDuration: "var(--dur-fast)",
                                transitionTimingFunction: "var(--ease-snap)",
                            }}
                        >
                            <ChevronRight size={13} strokeWidth={1.85} />
                        </button>
                    </div>
                )}
            </div>

            <div data-layer="footer" className="flex h-8 w-full shrink-0 items-center justify-between gap-2">
                <span
                    role="status"
                    aria-live="polite"
                    className="min-w-0 truncate tabular-nums text-[11px] leading-none transition-colors"
                    style={{
                        color: isErrorNotice
                            ? "var(--accent-destructive)"
                            : isDragOver || notice
                              ? "var(--ink-primary)"
                              : "var(--ink-tertiary)",
                        transitionDuration: "var(--dur-fast)",
                    }}
                >
                    {statusText}
                </span>

                <div className="flex shrink-0 items-center gap-1.5">
                    {lastClearedItems && items.length === 0 && (
                        <Button
                            variant="secondary"
                            size="md"
                            data-no-window-drag
                            onClick={undoClear}
                            title="Restaurar itens removidos"
                        >
                            <Undo2 size={12.5} strokeWidth={1.85} />
                            Desfazer
                        </Button>
                    )}

                    {draggablePaths.length > 1 && (
                        <Button
                            variant="secondary"
                            size="md"
                            data-no-window-drag
                            onMouseDown={(e) => armNativeDrag(e, draggablePaths)}
                            title={`Arraste para enviar todos os ${draggablePaths.length} itens de uma vez`}
                            className="cursor-grab active:cursor-grabbing"
                        >
                            <GripHorizontal size={13} strokeWidth={1.85} />
                            Arrastar ({draggablePaths.length})
                        </Button>
                    )}

                    {items.length > 0 && (
                        <Button variant="secondary" size="md" data-no-window-drag onClick={clear}>
                            Limpar
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}
