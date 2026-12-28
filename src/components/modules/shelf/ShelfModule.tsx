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
    Image,
    Music,
    X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { type ShelfFileKind, type ShelfItem, useShelfStore } from "../../../stores/useShelfStore";
import { EASE_EXIT, EASE_MORPH, EASE_SETTLE, motionDuration, prefersReducedMotion } from "../../../styles/motion";

function FileKindIcon({ kind }: { kind: ShelfFileKind }) {
    const props = {
        size: 16,
        strokeWidth: 1.6,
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
        default:
            return <File {...props} />;
    }
}

export function ShelfModule() {
    const items = useShelfStore((s) => s.items);
    const isDragOver = useShelfStore((s) => s.isDragOver);
    const notice = useShelfStore((s) => s.notice);
    const removeItem = useShelfStore((s) => s.removeItem);
    const clear = useShelfStore((s) => s.clear);
    const startDragOut = useShelfStore((s) => s.startDragOut);
    const revealInExplorer = useShelfStore((s) => s.revealInExplorer);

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

    const statusText = (() => {
        if (notice) return notice;
        if (items.length === 0) return "0 arquivos na bandeja";
        if (items.length === 1) return "1 arquivo · arraste para outro app";
        return `${items.length} arquivos · role ou arraste`;
    })();

    const handleCardDoubleClick = (item: ShelfItem) => {
        void revealInExplorer(item);
    };

    return (
        <div className="flex h-full w-full flex-col justify-between">
            <div data-layer="body" className="relative h-14 w-full">
                {items.length === 0 || isDragOver ? (
                    <div
                        className="flex h-full w-full items-center justify-center gap-2.5 rounded-[8px] transition-[background-color,border-color,transform]"
                        style={{
                            background: isDragOver ? "var(--surface-elevated)" : "var(--surface-subtle)",
                            border: `1px solid ${isDragOver ? "var(--rim-top)" : "var(--rim-base)"}`,
                            transitionDuration: "var(--dur-fast)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        <span ref={dropIconRef} className="inline-flex items-center justify-center">
                            <ArrowDownToLine
                                size={15}
                                strokeWidth={1.6}
                                style={{
                                    color: isDragOver ? "var(--ink-primary)" : "var(--ink-tertiary)",
                                }}
                            />
                        </span>
                        <p
                            className="text-[13px] leading-none"
                            style={{
                                color: isDragOver ? "var(--ink-primary)" : "var(--ink-secondary)",
                            }}
                        >
                            {isDragOver ? "Solte para estacionar na bandeja" : "Arraste arquivos até aqui"}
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
                            {items.map((item) => (
                                <div
                                    key={item.id}
                                    data-shelf-card
                                    data-no-window-drag
                                    onMouseDown={(e) => armNativeDrag(e, [item.path])}
                                    onDoubleClick={() => handleCardDoubleClick(item)}
                                    title={`${item.name} — Arraste para outro app ou dê duplo clique para abrir no Explorador`}
                                    className="group relative flex h-13 min-w-36 max-w-44 shrink-0 cursor-grab items-center gap-2.5 rounded-[8px] px-2.5 transition-[background-color,border-color,transform] hover:bg-(--surface-elevated) active:scale-[0.98] active:cursor-grabbing"
                                    style={{
                                        background: "var(--surface-subtle)",
                                        border: "1px solid var(--rim-base)",
                                        transitionDuration: "var(--dur-micro)",
                                        transitionTimingFunction: "var(--ease-snap)",
                                    }}
                                >
                                    <FileKindIcon kind={item.kind} />

                                    <div className="min-w-0 flex-1 pr-3">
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
                                        className="absolute top-0.5 right-0.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full opacity-0 scale-90 transition-[opacity,background-color,transform] outline-none group-hover:scale-100 group-hover:opacity-100 focus-visible:scale-100 focus-visible:opacity-100 hover:bg-(--surface-hover) active:scale-[0.88]"
                                        style={{
                                            color: "var(--ink-secondary)",
                                            transitionDuration: "var(--dur-micro)",
                                            transitionTimingFunction: "var(--ease-snap)",
                                        }}
                                    >
                                        <X size={11} strokeWidth={1.8} />
                                    </button>
                                </div>
                            ))}
                        </div>

                        <button
                            type="button"
                            data-no-drag
                            tabIndex={canScrollLeft ? 0 : -1}
                            aria-hidden={!canScrollLeft}
                            onClick={() => scrollByStep(-1)}
                            aria-label="Rolar arquivos para a esquerda"
                            className={`absolute top-1/2 left-0.5 z-10 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full backdrop-blur-md transition-[opacity,background-color,transform] outline-none hover:bg-(--surface-hover) active:scale-95 ${
                                canScrollLeft
                                    ? "pointer-events-auto scale-100 opacity-100"
                                    : "pointer-events-none scale-90 opacity-0"
                            }`}
                            style={{
                                background: "var(--surface-glass)",
                                border: "1px solid var(--rim-base)",
                                color: "var(--ink-primary)",
                                transitionDuration: "var(--dur-fast)",
                                transitionTimingFunction: "var(--ease-snap)",
                            }}
                        >
                            <ChevronLeft size={13} strokeWidth={1.8} />
                        </button>

                        <button
                            type="button"
                            data-no-drag
                            tabIndex={canScrollRight ? 0 : -1}
                            aria-hidden={!canScrollRight}
                            onClick={() => scrollByStep(1)}
                            aria-label="Rolar arquivos para a direita"
                            className={`absolute top-1/2 right-0.5 z-10 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full backdrop-blur-md transition-[opacity,background-color,transform] outline-none hover:bg-(--surface-hover) active:scale-95 ${
                                canScrollRight
                                    ? "pointer-events-auto scale-100 opacity-100"
                                    : "pointer-events-none scale-90 opacity-0"
                            }`}
                            style={{
                                background: "var(--surface-glass)",
                                border: "1px solid var(--rim-base)",
                                color: "var(--ink-primary)",
                                transitionDuration: "var(--dur-fast)",
                                transitionTimingFunction: "var(--ease-snap)",
                            }}
                        >
                            <ChevronRight size={13} strokeWidth={1.8} />
                        </button>
                    </div>
                )}
            </div>

            <div data-layer="footer" className="flex h-8 w-full items-center justify-between gap-2">
                <span
                    className="min-w-0 truncate tabular-nums text-[11px] leading-none"
                    style={{
                        color: notice ? "var(--ink-primary)" : "var(--ink-tertiary)",
                    }}
                >
                    {statusText}
                </span>

                <div className="flex shrink-0 items-center gap-2">
                    {items.length > 1 && (
                        <button
                            type="button"
                            data-no-window-drag
                            onMouseDown={(e) =>
                                armNativeDrag(
                                    e,
                                    items.map((i) => i.path),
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
                        className="flex h-8 items-center rounded-full px-3.5 text-[13px] leading-none font-medium transition-[background-color,opacity,transform] outline-none enabled:cursor-pointer enabled:hover:bg-(--surface-hover) enabled:active:scale-[0.96] disabled:opacity-40"
                        style={{
                            background: "var(--surface-elevated)",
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
