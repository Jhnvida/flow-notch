import {
    ArrowLeft01Icon,
    ArrowRight01Icon,
    Cancel01Icon,
    ClipboardIcon,
    Download04Icon,
    File01Icon,
    File02Icon,
    FileScriptIcon,
    FileZipIcon,
    Film01Icon,
    Folder01Icon,
    Image01Icon,
    MusicNote03Icon,
    TextIcon,
    Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import gsap from "gsap";
import { useCallback, useEffect, useRef, useState } from "react";
import { type ShelfFileKind, type ShelfItem, useShelfStore } from "../../../stores/useShelfStore";
import { EASE_EXIT, EASE_MORPH, EASE_SETTLE, motionDuration, prefersReducedMotion } from "../../../styles/motion";

function getFileKindIcon(kind: ShelfFileKind): IconSvgElement {
    switch (kind) {
        case "image":
            return Image01Icon;
        case "pdf":
        case "doc":
            return File02Icon;
        case "code":
            return FileScriptIcon;
        case "archive":
            return FileZipIcon;
        case "audio":
            return MusicNote03Icon;
        case "video":
            return Film01Icon;
        case "folder":
            return Folder01Icon;
        case "text":
            return TextIcon;
        default:
            return File01Icon;
    }
}

function FileKindIcon({ kind }: { kind: ShelfFileKind }) {
    return (
        <HugeiconsIcon
            icon={getFileKindIcon(kind)}
            size={16}
            strokeWidth={1.7}
            className="shrink-0"
            style={{ color: "var(--ink-secondary)" }}
        />
    );
}

export function ShelfModule() {
    const items = useShelfStore((s) => s.items);
    const isDragOver = useShelfStore((s) => s.isDragOver);
    const notice = useShelfStore((s) => s.notice);
    const removeItem = useShelfStore((s) => s.removeItem);
    const clear = useShelfStore((s) => s.clear);
    const startDragOut = useShelfStore((s) => s.startDragOut);
    const revealInExplorer = useShelfStore((s) => s.revealInExplorer);
    const pasteFromClipboard = useShelfStore((s) => s.pasteFromClipboard);
    const copyItemToClipboard = useShelfStore((s) => s.copyItemToClipboard);
    const addTextSnippet = useShelfStore((s) => s.addTextSnippet);
    const addImageBlob = useShelfStore((s) => s.addImageBlob);

    const scrollRef = useRef<HTMLDivElement>(null);
    const dragOriginRef = useRef<{ x: number; y: number; paths: string[] } | null>(null);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(false);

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

    const prevCountRef = useRef(items.length);
    const dropIconRef = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        if (!dropIconRef.current) return;
        const reduced = prefersReducedMotion();
        gsap.to(dropIconRef.current, {
            y: isDragOver && !reduced ? 2.5 : 0,
            scale: isDragOver && !reduced ? 1.08 : 1,
            duration: motionDuration(0.18),
            ease: EASE_MORPH,
            overwrite: "auto",
        });
    }, [isDragOver]);

    useEffect(() => {
        syncScrollIndicators();
        if (items.length > prevCountRef.current && scrollRef.current) {
            const cards = Array.from(scrollRef.current.querySelectorAll("[data-shelf-card]"));
            const addedCards = cards.slice(prevCountRef.current);
            if (addedCards.length > 0) {
                const reduced = prefersReducedMotion();
                gsap.fromTo(
                    addedCards,
                    { autoAlpha: 0, scale: reduced ? 1 : 0.93, y: reduced ? 0 : 4 },
                    {
                        autoAlpha: 1,
                        scale: 1,
                        y: 0,
                        duration: motionDuration(0.19),
                        stagger: reduced ? 0 : 0.025,
                        ease: EASE_SETTLE,
                        overwrite: "auto",
                    },
                );
            }
        }
        prevCountRef.current = items.length;
    }, [items.length, isDragOver, syncScrollIndicators]);

    const handleRemoveItem = (id: string, cardEl: HTMLElement | null) => {
        if (!cardEl || prefersReducedMotion()) {
            removeItem(id);
            return;
        }
        gsap.to(cardEl, {
            autoAlpha: 0,
            scale: 0.92,
            duration: motionDuration(0.11),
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
        el.scrollBy({ left: direction * 168, behavior: "smooth" });
    };

    const armNativeDrag = (e: React.MouseEvent, paths: string[]) => {
        if (e.button !== 0) return;
        if ((e.target as HTMLElement).closest("[data-no-drag]")) return;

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
        };

        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
    };

    useEffect(() => {
        const onPaste = (e: ClipboardEvent) => {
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

    const fileItems = items.filter((i) => !i.source || i.source === "file");

    const statusText = (() => {
        if (notice) return notice;
        if (items.length === 0) return "0 itens na bandeja";
        if (items.length === 1) {
            const only = items[0];
            return only.source === "text" || only.source === "image"
                ? "1 item · clique para copiar"
                : "1 arquivo · arraste para outro app";
        }
        return `${items.length} itens · clique ou arraste`;
    })();

    const isErrorNotice =
        Boolean(notice) &&
        (notice!.includes("Não foi possível") || notice!.includes("Falha") || notice!.includes("não encontrado"));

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

    const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, item: ShelfItem) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (item.source === "text" || item.source === "image") {
                void copyItemToClipboard(item);
            } else {
                void revealInExplorer(item);
            }
        } else if (e.key === "Delete" || e.key === "Backspace") {
            e.preventDefault();
            handleRemoveItem(item.id, e.currentTarget);
        }
    };

    if (isDragOver) {
        return (
            <div className="flex h-full w-full flex-col">
                <div
                    data-layer="body"
                    className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-[10px] transition-[background-color,border-color]"
                    style={{
                        background: "var(--surface-control)",
                        border: "1.5px dashed var(--rim-top)",
                        transitionDuration: "var(--dur-fast)",
                        transitionTimingFunction: "var(--ease-snap)",
                    }}
                >
                    <span ref={dropIconRef} className="inline-flex items-center justify-center">
                        <HugeiconsIcon icon={Download04Icon} size={20} strokeWidth={1.75} style={{ color: "var(--ink-primary)" }} />
                    </span>
                    <p className="text-[13px] leading-none font-medium" style={{ color: "var(--ink-primary)" }}>
                        Solte para estacionar na bandeja
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex h-full w-full flex-col justify-between gap-2">
            <div data-layer="body" className="relative min-h-0 flex-1 w-full">
                {items.length === 0 ? (
                    <div
                        className="flex h-full w-full items-center justify-center gap-2.5 rounded-[10px] transition-[background-color,border-color]"
                        style={{
                            background: "var(--surface-card)",
                            border: "1px dashed var(--border-subtle)",
                            transitionDuration: "var(--dur-fast)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        <span ref={dropIconRef} className="inline-flex items-center justify-center">
                            <HugeiconsIcon icon={Download04Icon} size={16} strokeWidth={1.7} style={{ color: "var(--ink-tertiary)" }} />
                        </span>
                        <p className="text-[13px] leading-none" style={{ color: "var(--ink-secondary)" }}>
                            Arraste arquivos ou cole texto/imagem
                        </p>
                    </div>
                ) : (
                    <div className="relative h-full w-full">
                        <div
                            ref={scrollRef}
                            onWheel={handleWheel}
                            onScroll={syncScrollIndicators}
                            className="shelf-scroll flex h-full w-full items-center gap-2 overflow-x-auto"
                        >
                            {items.map((item) => {
                                const isClipItem = item.source === "text" || item.source === "image";
                                return (
                                    <div
                                        key={item.id}
                                        data-shelf-card
                                        data-no-window-drag
                                        role="button"
                                        tabIndex={0}
                                        aria-label={
                                            isClipItem
                                                ? `${item.name}, ${item.sizeLabel}. Pressione Enter para copiar ou Delete para remover.`
                                                : `${item.name}, ${item.sizeLabel}. Pressione Enter para abrir no Explorador ou Delete para remover.`
                                        }
                                        onMouseDown={isClipItem ? undefined : (e) => armNativeDrag(e, [item.path])}
                                        onClick={() => handleCardClick(item)}
                                        onDoubleClick={() => handleCardDoubleClick(item)}
                                        onKeyDown={(e) => handleCardKeyDown(e, item)}
                                        title={
                                            isClipItem
                                                ? `${item.name} — Clique para copiar de volta`
                                                : `${item.name} — Arraste para outro app ou dê duplo clique para abrir no Explorador`
                                        }
                                        className={`group relative flex h-14 min-w-36 max-w-44 shrink-0 items-center gap-2.5 rounded-[10px] px-2.5 transition-[background-color,border-color,transform] outline-none hover:bg-(--surface-control) active:scale-[0.98] ${
                                            isClipItem ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"
                                        }`}
                                        style={{
                                            background: "var(--surface-card)",
                                            border: "1px solid var(--border-subtle)",
                                            transitionDuration: "var(--dur-micro)",
                                            transitionTimingFunction: "var(--ease-snap)",
                                        }}
                                    >
                                        {item.source === "image" && item.imageDataUrl ? (
                                            <img
                                                src={item.imageDataUrl}
                                                alt={item.name}
                                                className="h-8 w-8 shrink-0 rounded-[6px] object-cover"
                                                style={{ border: "1px solid var(--rim-base)" }}
                                            />
                                        ) : (
                                            <FileKindIcon kind={item.kind} />
                                        )}

                                        <div className="min-w-0 flex-1 pr-4">
                                            <p
                                                className="truncate text-[13px] leading-tight font-medium"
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
                                            className="absolute top-1 right-1 flex h-5.5 w-5.5 cursor-pointer items-center justify-center rounded-full opacity-0 scale-90 transition-[opacity,background-color,transform] outline-none group-hover:scale-100 group-hover:opacity-100 focus-visible:scale-100 focus-visible:opacity-100 hover:bg-(--surface-control-active) active:scale-[0.88]"
                                            style={{
                                                background: "var(--surface-control)",
                                                color: "var(--ink-secondary)",
                                                transitionDuration: "var(--dur-micro)",
                                                transitionTimingFunction: "var(--ease-snap)",
                                            }}
                                        >
                                            <HugeiconsIcon icon={Cancel01Icon} size={11} strokeWidth={2} />
                                        </button>
                                    </div>
                                );
                            })}
                        </div>

                        <button
                            type="button"
                            data-no-drag
                            tabIndex={canScrollLeft ? 0 : -1}
                            aria-hidden={!canScrollLeft}
                            onClick={() => scrollByStep(-1)}
                            aria-label="Rolar arquivos para a esquerda"
                            className={`absolute top-1/2 left-0.5 z-10 flex h-6.5 w-6.5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full transition-[opacity,background-color,transform] outline-none hover:bg-(--surface-control-hover) active:scale-95 ${
                                canScrollLeft
                                    ? "pointer-events-auto scale-100 opacity-100"
                                    : "pointer-events-none scale-90 opacity-0"
                            }`}
                            style={{
                                background: "var(--surface-control)",
                                border: "1px solid var(--border-subtle)",
                                color: "var(--ink-primary)",
                                transitionDuration: "var(--dur-fast)",
                                transitionTimingFunction: "var(--ease-snap)",
                            }}
                        >
                            <HugeiconsIcon icon={ArrowLeft01Icon} size={14} strokeWidth={1.9} />
                        </button>

                        <button
                            type="button"
                            data-no-drag
                            tabIndex={canScrollRight ? 0 : -1}
                            aria-hidden={!canScrollRight}
                            onClick={() => scrollByStep(1)}
                            aria-label="Rolar arquivos para a direita"
                            className={`absolute top-1/2 right-0.5 z-10 flex h-6.5 w-6.5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full transition-[opacity,background-color,transform] outline-none hover:bg-(--surface-control-hover) active:scale-95 ${
                                canScrollRight
                                    ? "pointer-events-auto scale-100 opacity-100"
                                    : "pointer-events-none scale-90 opacity-0"
                            }`}
                            style={{
                                background: "var(--surface-control)",
                                border: "1px solid var(--border-subtle)",
                                color: "var(--ink-primary)",
                                transitionDuration: "var(--dur-fast)",
                                transitionTimingFunction: "var(--ease-snap)",
                            }}
                        >
                            <HugeiconsIcon icon={ArrowRight01Icon} size={14} strokeWidth={1.9} />
                        </button>
                    </div>
                )}
            </div>

            <div data-layer="footer" className="flex h-8 w-full shrink-0 items-center justify-between gap-2">
                <span
                    className="inline-flex min-w-0 items-center gap-1.5 truncate tabular-nums text-[11px] leading-none"
                    style={{
                        color: isErrorNotice
                            ? "var(--accent-destructive)"
                            : notice
                              ? "var(--ink-primary)"
                              : "var(--ink-tertiary)",
                    }}
                >
                    {notice && !isErrorNotice && (
                        <HugeiconsIcon
                            icon={Tick02Icon}
                            size={12}
                            strokeWidth={2.4}
                            className="shrink-0"
                            style={{ color: "var(--ink-primary)" }}
                        />
                    )}
                    <span className="truncate">{statusText}</span>
                </span>

                <div className="flex shrink-0 items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => void pasteFromClipboard()}
                        title="Colar texto ou imagem da área de transferência (Ctrl+V)"
                        className="flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] leading-none font-medium transition-[background-color,color,transform] outline-none hover:bg-(--surface-control-hover) active:scale-[0.96]"
                        style={{
                            background: "var(--surface-control)",
                            color: "var(--ink-primary)",
                            transitionDuration: "var(--dur-micro)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        <HugeiconsIcon icon={ClipboardIcon} size={14} strokeWidth={1.75} />
                        Colar
                    </button>

                    {fileItems.length > 1 && (
                        <button
                            type="button"
                            data-no-window-drag
                            onMouseDown={(e) =>
                                armNativeDrag(
                                    e,
                                    fileItems.map((i) => i.path),
                                )
                            }
                            title="Segure e arraste todos os arquivos para outro aplicativo"
                            className="flex h-8 cursor-grab items-center rounded-full px-3.5 text-[13px] leading-none font-medium transition-[background-color,transform] outline-none hover:bg-(--btn-primary-hover) active:scale-[0.96] active:cursor-grabbing"
                            style={{
                                background: "var(--btn-primary-bg)",
                                color: "var(--btn-primary-fg)",
                                transitionDuration: "var(--dur-micro)",
                                transitionTimingFunction: "var(--ease-snap)",
                            }}
                        >
                            Arrastar todos
                        </button>
                    )}

                    <button
                        type="button"
                        disabled={items.length === 0}
                        onClick={clear}
                        className="flex h-8 items-center rounded-full px-3 text-[13px] leading-none font-medium transition-[background-color,opacity,transform] outline-none enabled:cursor-pointer enabled:hover:bg-(--surface-control-hover) enabled:active:scale-[0.96] disabled:opacity-40"
                        style={{
                            background: "var(--surface-control)",
                            color: "var(--ink-secondary)",
                            transitionDuration: "var(--dur-micro)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        Limpar
                    </button>
                </div>
            </div>
        </div>
    );
}
