import { startDrag } from "@crabnebula/tauri-plugin-drag";
import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

export type ShelfFileKind = "image" | "pdf" | "code" | "archive" | "audio" | "video" | "doc" | "folder" | "file";

export interface ShelfItem {
    id: string;
    path: string;
    name: string;
    extension: string;
    sizeBytes: number;
    sizeLabel: string;
    kind: ShelfFileKind;
    isDir: boolean;
}

const DRAG_ICON_DATA_URL =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==";

interface ShelfStore {
    items: ShelfItem[];
    isDragOver: boolean;
    notice: string | null;

    setDragOver: (active: boolean) => void;
    setNotice: (message: string | null) => void;
    addPaths: (paths: string[]) => Promise<void>;
    removeItem: (id: string) => void;
    clear: () => void;
    startDragOut: (paths: string[]) => Promise<void>;
    revealInExplorer: (item: ShelfItem) => Promise<void>;
}

let noticeTimer: number | null = null;

export const useShelfStore = create<ShelfStore>((set, get) => ({
    items: [],
    isDragOver: false,
    notice: null,

    setDragOver: (isDragOver) => set({ isDragOver }),

    setNotice: (message) => {
        if (noticeTimer !== null) {
            window.clearTimeout(noticeTimer);
            noticeTimer = null;
        }
        set({ notice: message });
        if (message) {
            noticeTimer = window.setTimeout(() => {
                set({ notice: null });
                noticeTimer = null;
            }, 3000);
        }
    },

    addPaths: async (paths) => {
        if (paths.length === 0) return;
        try {
            const inspected = await invoke<ShelfItem[]>("shelf_inspect_files", {
                paths,
            });
            if (inspected.length === 0) return;

            set((prev) => {
                const existingIds = new Set(prev.items.map((i) => i.id));
                const fresh = inspected.filter((item) => !existingIds.has(item.id));
                return {
                    items: [...fresh, ...prev.items],
                };
            });
        } catch {}
    },

    removeItem: (id) =>
        set((prev) => ({
            items: prev.items.filter((i) => i.id !== id),
        })),

    clear: () => set({ items: [], notice: null }),

    startDragOut: async (paths) => {
        if (paths.length === 0) return;
        try {
            const validPaths = await invoke<string[]>("shelf_validate_paths", {
                paths,
            });

            if (validPaths.length === 0) {
                const missingSet = new Set(paths.map((p) => p.toLowerCase()));
                set((prev) => ({
                    items: prev.items.filter((i) => !missingSet.has(i.id)),
                }));
                get().setNotice("Arquivo não encontrado no disco");
                return;
            }

            if (validPaths.length < paths.length) {
                const validSet = new Set(validPaths.map((p) => p.toLowerCase()));
                const requestedSet = new Set(paths.map((p) => p.toLowerCase()));
                set((prev) => ({
                    items: prev.items.filter((i) => !requestedSet.has(i.id) || validSet.has(i.id)),
                }));
                get().setNotice("Alguns arquivos ausentes foram removidos");
            }

            await startDrag({
                item: validPaths,
                icon: DRAG_ICON_DATA_URL,
            });
        } catch {}
    },

    revealInExplorer: async (item) => {
        try {
            await invoke("shelf_reveal_in_explorer", { path: item.path });
        } catch {
            get().removeItem(item.id);
            get().setNotice("Arquivo não encontrado no disco");
        }
    },
}));
