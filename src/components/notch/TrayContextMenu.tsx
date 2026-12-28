import { useGSAP } from "@gsap/react";
import { Settings01Icon, ShutDownIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { invoke } from "@tauri-apps/api/core";
import gsap from "gsap";
import { useEffect, useRef } from "react";
import { EASE_SNAP, motionDuration } from "../../styles/motion";

export interface TrayMenuState {
    x: number;
    y: number;
    inBounds: boolean;
}

export const TRAY_MENU_WIDTH = 160;
export const TRAY_MENU_HEIGHT = 82;

export function computeTrayMenuRect(
    menu: TrayMenuState,
    viewportW: number,
    viewportH: number,
): { x: number; y: number; width: number; height: number } {
    const margin = 10;
    if (!menu.inBounds) {
        return {
            x: Math.max(margin, viewportW - TRAY_MENU_WIDTH - margin),
            y: Math.max(margin, viewportH - TRAY_MENU_HEIGHT - margin),
            width: TRAY_MENU_WIDTH,
            height: TRAY_MENU_HEIGHT,
        };
    }

    const x = Math.min(Math.max(margin, menu.x - TRAY_MENU_WIDTH / 2), viewportW - TRAY_MENU_WIDTH - margin);
    const y = Math.min(Math.max(margin, menu.y - TRAY_MENU_HEIGHT - 8), viewportH - TRAY_MENU_HEIGHT - margin);

    return {
        x: Math.round(x),
        y: Math.round(y),
        width: TRAY_MENU_WIDTH,
        height: TRAY_MENU_HEIGHT,
    };
}

interface TrayContextMenuProps {
    rect: { x: number; y: number; width: number; height: number };
    onOpenSettings: () => void;
    onClose: () => void;
}

export function TrayContextMenu({ rect, onOpenSettings, onClose }: TrayContextMenuProps) {
    const menuRef = useRef<HTMLDivElement>(null);
    const itemRefs = useRef<(HTMLButtonElement | null)[]>([null, null]);

    useEffect(() => {
        itemRefs.current[0]?.focus();
    }, []);

    useGSAP(
        () => {
            const el = menuRef.current;
            if (!el) return;
            gsap.fromTo(
                el,
                { autoAlpha: 0 },
                {
                    autoAlpha: 1,
                    duration: motionDuration(0.1),
                    ease: EASE_SNAP,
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

        if (e.key === "ArrowDown") {
            e.preventDefault();
            items[(currentIdx + 1) % items.length]?.focus();
        } else if (e.key === "ArrowUp") {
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

    return (
        <div
            ref={menuRef}
            role="menu"
            aria-label="Menu do FlowNotch"
            data-no-window-drag
            onKeyDown={handleMenuKeyDown}
            className="fixed z-60 flex flex-col rounded-[10px] p-1"
            style={{
                left: rect.x,
                top: rect.y,
                width: rect.width,
                background: "var(--surface-card)",
                border: "1px solid var(--border-subtle)",
                boxShadow: "0 14px 32px rgba(0, 0, 0, 0.45), 0 2px 8px rgba(0, 0, 0, 0.22)",
                transformOrigin: "bottom center",
            }}
        >
            <button
                ref={(el) => {
                    itemRefs.current[0] = el;
                }}
                type="button"
                role="menuitem"
                onClick={() => {
                    onClose();
                    onOpenSettings();
                }}
                className="flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-[7px] px-2.5 text-[13px] leading-none font-normal transition-[background-color,transform] duration-120 outline-none hover:bg-(--surface-control-hover) active:scale-[0.98]"
                style={{ color: "var(--ink-primary)" }}
            >
                <HugeiconsIcon icon={Settings01Icon} size={15} strokeWidth={1.75} style={{ color: "var(--ink-secondary)" }} />
                <span>Configurações</span>
            </button>

            <span aria-hidden="true" className="my-1 h-px w-full" style={{ background: "var(--border-subtle)" }} />

            <button
                ref={(el) => {
                    itemRefs.current[1] = el;
                }}
                type="button"
                role="menuitem"
                onClick={() => {
                    onClose();
                    void invoke("app_quit").catch(() => {});
                }}
                className="group flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-[7px] px-2.5 text-[13px] leading-none font-normal transition-[background-color,color,transform] duration-120 outline-none hover:bg-(--accent-destructive-soft) active:scale-[0.98]"
                style={{ color: "var(--ink-primary)" }}
            >
                <HugeiconsIcon
                    icon={ShutDownIcon}
                    size={15}
                    strokeWidth={1.8}
                    className="transition-colors duration-120 group-hover:text-(--accent-destructive)"
                    style={{ color: "var(--ink-secondary)" }}
                />
                <span className="transition-colors duration-120 group-hover:text-(--accent-destructive)">Fechar</span>
            </button>
        </div>
    );
}
