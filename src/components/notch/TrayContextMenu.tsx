import { useGSAP } from "@gsap/react";
import { invoke } from "@tauri-apps/api/core";
import gsap from "gsap";
import { EyeOff, Pause, Play, Power, RotateCcw, Settings, Timer } from "lucide-react";
import { useEffect, useRef } from "react";
import { useFocusStore } from "../../stores/useFocusStore";
import { useMediaStore } from "../../stores/useMediaStore";
import { ISLAND_MOTION, motionDuration, prefersReducedMotion } from "../../styles/motion";
import { logIpcError } from "../../utils/ipc";

export interface TrayMenuState {
    x: number;
    y: number;
    inBounds: boolean;
}

export const TRAY_MENU_WIDTH = 184;

export function computeTrayMenuRect(
    menu: TrayMenuState,
    viewportW: number,
    viewportH: number,
    itemCount = 4,
): { x: number; y: number; width: number; height: number } {
    const height = itemCount * 32 + 18;
    const margin = 10;
    if (!menu.inBounds) {
        return {
            x: Math.max(margin, viewportW - TRAY_MENU_WIDTH - margin),
            y: Math.max(margin, viewportH - height - margin),
            width: TRAY_MENU_WIDTH,
            height,
        };
    }

    const x = Math.min(Math.max(margin, menu.x - TRAY_MENU_WIDTH / 2), viewportW - TRAY_MENU_WIDTH - margin);
    const y = Math.min(Math.max(margin, menu.y - height - 8), viewportH - height - margin);

    return {
        x: Math.round(x),
        y: Math.round(y),
        width: TRAY_MENU_WIDTH,
        height,
    };
}

interface TrayContextMenuProps {
    rect: { x: number; y: number; width: number; height: number };
    onOpenSettings: () => void;
    onResetAnchor: () => void;
    onClose: () => void;
}

export function TrayContextMenu({ rect, onOpenSettings, onResetAnchor, onClose }: TrayContextMenuProps) {
    const menuRef = useRef<HTMLDivElement>(null);
    const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

    const mediaHasSession = useMediaStore((s) => s.hasSession);
    const mediaIsPlaying = useMediaStore((s) => s.isPlaying);
    const playPause = useMediaStore((s) => s.playPause);

    const focusStatus = useFocusStore((s) => s.status);
    const toggleFocus = useFocusStore((s) => s.toggleStartPause);

    useEffect(() => {
        const previouslyFocused = document.activeElement as HTMLElement | null;
        itemRefs.current[0]?.focus();
        return () => {
            previouslyFocused?.focus?.();
        };
    }, []);

    useGSAP(
        () => {
            const el = menuRef.current;
            if (!el) return;
            const reduced = prefersReducedMotion();
            gsap.fromTo(
                el,
                { autoAlpha: 0, scale: reduced ? 1 : 0.96 },
                {
                    autoAlpha: 1,
                    scale: 1,
                    clearProps: "opacity,visibility,transform",
                    duration: motionDuration(ISLAND_MOTION.menuIn.duration),
                    ease: ISLAND_MOTION.menuIn.ease,
                    overwrite: "auto",
                },
            );
        },
        { scope: menuRef, dependencies: [rect.x, rect.y] },
    );

    const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        const items = itemRefs.current.filter((el): el is HTMLButtonElement => el !== null);
        if (items.length === 0) return;
        const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);

        if (e.key === "ArrowDown" || (e.key === "Tab" && !e.shiftKey)) {
            e.preventDefault();
            items[(currentIdx + 1) % items.length]?.focus();
        } else if (e.key === "ArrowUp" || (e.key === "Tab" && e.shiftKey)) {
            e.preventDefault();
            items[(currentIdx - 1 + items.length) % items.length]?.focus();
        } else if (e.key === "Home") {
            e.preventDefault();
            items[0]?.focus();
        } else if (e.key === "End") {
            e.preventDefault();
            items[items.length - 1]?.focus();
        } else if (e.key === "Escape") {
            e.preventDefault();
            onClose();
        }
    };

    let refIndex = 0;
    const bindRef = (el: HTMLButtonElement | null) => {
        itemRefs.current[refIndex++] = el;
    };
    itemRefs.current = [];

    const itemClass =
        "flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-[7px] px-2.5 text-[13px] leading-none font-normal transition-[background-color,transform] outline-none hover:bg-(--surface-control-hover) active:scale-[0.98]";

    return (
        <div
            ref={menuRef}
            role="menu"
            aria-label="Menu do FlowNotch"
            data-no-window-drag
            onKeyDown={handleMenuKeyDown}
            className="notch-surface fixed z-60 flex flex-col overflow-hidden rounded-[12px] p-1"
            style={{
                left: rect.x,
                top: rect.y,
                width: rect.width,
                border: "1px solid var(--border-strong)",
                boxShadow: "var(--menu-shadow), inset 0 1px 0 var(--glass-control-highlight)",
                transformOrigin: "bottom center",
            }}
        >
            {mediaHasSession && (
                <button
                    ref={bindRef}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                        onClose();
                        playPause();
                    }}
                    className={itemClass}
                    style={{ color: "var(--ink-primary)", transitionDuration: "var(--dur-micro)" }}
                >
                    {mediaIsPlaying ? (
                        <Pause size={14} strokeWidth={1.75} style={{ color: "var(--ink-secondary)" }} />
                    ) : (
                        <Play size={14} strokeWidth={1.75} style={{ color: "var(--ink-secondary)" }} />
                    )}
                    <span>{mediaIsPlaying ? "Pausar mídia" : "Reproduzir mídia"}</span>
                </button>
            )}

            {focusStatus !== "idle" && (
                <button
                    ref={bindRef}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                        onClose();
                        toggleFocus();
                    }}
                    className={itemClass}
                    style={{ color: "var(--ink-primary)", transitionDuration: "var(--dur-micro)" }}
                >
                    <Timer size={14} strokeWidth={1.75} style={{ color: "var(--ink-secondary)" }} />
                    <span>{focusStatus === "running" ? "Pausar foco" : "Retomar foco"}</span>
                </button>
            )}

            <button
                ref={bindRef}
                type="button"
                role="menuitem"
                onClick={() => {
                    onClose();
                    onOpenSettings();
                }}
                className={itemClass}
                style={{ color: "var(--ink-primary)", transitionDuration: "var(--dur-micro)" }}
            >
                <Settings size={14} strokeWidth={1.75} style={{ color: "var(--ink-secondary)" }} />
                <span>Configurações</span>
            </button>

            <button
                ref={bindRef}
                type="button"
                role="menuitem"
                onClick={() => {
                    onClose();
                    onResetAnchor();
                }}
                className={itemClass}
                style={{ color: "var(--ink-primary)", transitionDuration: "var(--dur-micro)" }}
            >
                <RotateCcw size={13.5} strokeWidth={1.75} style={{ color: "var(--ink-secondary)" }} />
                <span>Resetar posição</span>
            </button>

            <button
                ref={bindRef}
                type="button"
                role="menuitem"
                onClick={() => {
                    onClose();
                    void invoke("window_toggle_visibility").catch((err) =>
                        logIpcError("window_toggle_visibility", err),
                    );
                }}
                className={itemClass}
                style={{ color: "var(--ink-primary)", transitionDuration: "var(--dur-micro)" }}
            >
                <EyeOff size={14} strokeWidth={1.75} style={{ color: "var(--ink-secondary)" }} />
                <span>Ocultar notch</span>
            </button>

            <span aria-hidden="true" className="my-1 h-px w-full" style={{ background: "var(--border-subtle)" }} />

            <button
                ref={bindRef}
                type="button"
                role="menuitem"
                onClick={() => {
                    onClose();
                    void invoke("app_quit").catch((err) => logIpcError("app_quit", err));
                }}
                className={`group ${itemClass} hover:bg-(--accent-destructive-soft)`}
                style={{ color: "var(--ink-primary)", transitionDuration: "var(--dur-micro)" }}
            >
                <Power
                    size={14}
                    strokeWidth={1.8}
                    className="transition-colors group-hover:text-(--accent-destructive)"
                    style={{ color: "var(--ink-secondary)", transitionDuration: "var(--dur-micro)" }}
                />
                <span
                    className="transition-colors group-hover:text-(--accent-destructive)"
                    style={{ transitionDuration: "var(--dur-micro)" }}
                >
                    Fechar
                </span>
            </button>
        </div>
    );
}
