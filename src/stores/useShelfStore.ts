import { startDrag } from "@crabnebula/tauri-plugin-drag";
import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { mergeShelfItems, resolveDropNotice } from "../utils/shelf";

export type ShelfFileKind =
    | "image"
    | "pdf"
    | "code"
    | "archive"
    | "audio"
    | "video"
    | "doc"
    | "folder"
    | "text"
    | "file";

export type ShelfItemSource = "file" | "text" | "image";

export interface ShelfItem {
    id: string;
    path: string;
    name: string;
    extension: string;
    sizeBytes: number;
    sizeLabel: string;
    kind: ShelfFileKind;
    isDir: boolean;
    source?: ShelfItemSource;
    textContent?: string;
    imageDataUrl?: string;
}

const DRAG_ICON_DATA_URL =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==";

function formatByteSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

async function dataUrlToPngBlob(dataUrl: string): Promise<Blob> {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    if (blob.type === "image/png") return blob;

    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return blob;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return new Promise((resolve, reject) => {
        canvas.toBlob((out) => (out ? resolve(out) : reject(new Error("Falha ao converter imagem"))), "image/png");
    });
}

interface ShelfStore {
    items: ShelfItem[];
    isDragOver: boolean;
    isDraggingOut: boolean;
    highlightedItemId: string | null;
    recentlyAddedIds: string[];
    notice: string | null;

    setDragOver: (active: boolean) => void;
    setDraggingOut: (active: boolean) => void;
    highlightItem: (id: string) => void;
    setNotice: (message: string | null) => void;
    addPaths: (paths: string[]) => Promise<void>;
    addTextSnippet: (text: string) => void;
    addImageBlob: (blob: Blob) => Promise<void>;
    pasteFromClipboard: () => Promise<boolean>;
    copyItemToClipboard: (item: ShelfItem) => Promise<void>;
    removeItem: (id: string) => void;
    clear: () => void;
    startDragOut: (paths: string[]) => Promise<void>;
    revealInExplorer: (item: ShelfItem) => Promise<void>;
}

let noticeTimer: number | null = null;
let highlightTimer: number | null = null;
let recentTimer: number | null = null;
let dragOutReleaseTimer: number | null = null;
let clipSeq = 0;

export const useShelfStore = create<ShelfStore>((set, get) => ({
    items: [],
    isDragOver: false,
    isDraggingOut: false,
    highlightedItemId: null,
    recentlyAddedIds: [],
    notice: null,

    setDragOver: (isDragOver) => {
        if (isDragOver && get().isDraggingOut) return;
        set({ isDragOver });
    },

    setDraggingOut: (isDraggingOut) => {
        if (dragOutReleaseTimer !== null) {
            window.clearTimeout(dragOutReleaseTimer);
            dragOutReleaseTimer = null;
        }
        if (isDraggingOut) {
            set({ isDraggingOut: true, isDragOver: false });
        } else {
            dragOutReleaseTimer = window.setTimeout(() => {
                set({ isDraggingOut: false });
                dragOutReleaseTimer = null;
            }, 150);
        }
    },

    highlightItem: (id) => {
        if (highlightTimer !== null) {
            window.clearTimeout(highlightTimer);
            highlightTimer = null;
        }
        set({ highlightedItemId: id });
        highlightTimer = window.setTimeout(() => {
            set({ highlightedItemId: null });
            highlightTimer = null;
        }, 900);
    },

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

            const incoming = inspected.map((item) => ({ ...item, source: "file" as const }));
            const merged = mergeShelfItems(get().items, incoming);

            if (merged.addedIds.length > 0) {
                if (recentTimer !== null) {
                    window.clearTimeout(recentTimer);
                    recentTimer = null;
                }
                set({
                    items: merged.items,
                    recentlyAddedIds: merged.addedIds,
                });
                recentTimer = window.setTimeout(() => {
                    set({ recentlyAddedIds: [] });
                    recentTimer = null;
                }, 700);
            }

            if (merged.duplicateIds.length > 0) {
                get().highlightItem(merged.duplicateIds[0]);
            }

            const notice = resolveDropNotice(merged.addedIds.length, merged.duplicateIds.length);
            if (notice) {
                get().setNotice(notice);
            }
        } catch {}
    },

    addTextSnippet: (rawText) => {
        const trimmed = rawText.trim();
        if (!trimmed) return;

        const existingDup = get().items.find((i) => i.source === "text" && i.textContent === trimmed);
        if (existingDup) {
            get().highlightItem(existingDup.id);
            get().setNotice("Já está na bandeja");
            return;
        }

        const firstLine = trimmed.split(/\r?\n/)[0].trim();
        const preview = firstLine.length > 42 ? `${firstLine.slice(0, 42)}…` : firstLine;
        const charCount = trimmed.length;
        const id = `clip-text-${Date.now()}-${++clipSeq}`;

        const item: ShelfItem = {
            id,
            path: "",
            name: preview || "Texto colado",
            extension: "txt",
            sizeBytes: new Blob([trimmed]).size,
            sizeLabel: `Texto · ${charCount} ${charCount === 1 ? "caractere" : "caracteres"}`,
            kind: "text",
            isDir: false,
            source: "text",
            textContent: trimmed,
        };

        if (recentTimer !== null) {
            window.clearTimeout(recentTimer);
            recentTimer = null;
        }
        set((prev) => ({
            items: [item, ...prev.items],
            recentlyAddedIds: [id],
        }));
        recentTimer = window.setTimeout(() => {
            set({ recentlyAddedIds: [] });
            recentTimer = null;
        }, 700);
        get().setNotice("Texto salvo na bandeja");
    },

    addImageBlob: async (blob) => {
        try {
            const dataUrl = await blobToDataUrl(blob);
            if (!dataUrl) return;
            const id = `clip-img-${Date.now()}-${++clipSeq}`;
            const item: ShelfItem = {
                id,
                path: "",
                name: "Imagem colada",
                extension: "png",
                sizeBytes: blob.size,
                sizeLabel: `Imagem · ${formatByteSize(blob.size)}`,
                kind: "image",
                isDir: false,
                source: "image",
                imageDataUrl: dataUrl,
            };
            if (recentTimer !== null) {
                window.clearTimeout(recentTimer);
                recentTimer = null;
            }
            set((prev) => ({
                items: [item, ...prev.items],
                recentlyAddedIds: [id],
            }));
            recentTimer = window.setTimeout(() => {
                set({ recentlyAddedIds: [] });
                recentTimer = null;
            }, 700);
            get().setNotice("Imagem salva na bandeja");
        } catch {
            get().setNotice("Não foi possível ler a imagem");
        }
    },

    pasteFromClipboard: async () => {
        try {
            if (navigator.clipboard?.read) {
                const clipItems = await navigator.clipboard.read();
                for (const ci of clipItems) {
                    const imageType = ci.types.find((t) => t.startsWith("image/"));
                    if (imageType) {
                        const blob = await ci.getType(imageType);
                        await get().addImageBlob(blob);
                        return true;
                    }
                }
            }
        } catch {}

        try {
            if (navigator.clipboard?.readText) {
                const text = await navigator.clipboard.readText();
                if (text.trim()) {
                    get().addTextSnippet(text);
                    return true;
                }
            }
        } catch {}

        get().setNotice("Área de transferência vazia");
        return false;
    },

    copyItemToClipboard: async (item) => {
        try {
            if (item.source === "text" && item.textContent !== undefined) {
                await navigator.clipboard.writeText(item.textContent);
                get().setNotice("Texto copiado");
                return;
            }
            if (item.source === "image" && item.imageDataUrl) {
                const pngBlob = await dataUrlToPngBlob(item.imageDataUrl);
                await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
                get().setNotice("Imagem copiada");
                return;
            }
        } catch {
            get().setNotice("Falha ao copiar item");
        }
    },

    removeItem: (id) =>
        set((prev) => ({
            items: prev.items.filter((i) => i.id !== id),
        })),

    clear: () => set({ items: [], notice: null }),

    startDragOut: async (paths) => {
        const realPaths = paths.filter(Boolean);
        if (realPaths.length === 0) return;
        try {
            const validPaths = await invoke<string[]>("shelf_validate_paths", {
                paths: realPaths,
            });

            if (validPaths.length === 0) {
                const missingSet = new Set(realPaths.map((p) => p.toLowerCase()));
                set((prev) => ({
                    items: prev.items.filter((i) => !missingSet.has(i.id)),
                }));
                get().setNotice("Arquivo não encontrado no disco");
                return;
            }

            if (validPaths.length < realPaths.length) {
                const validSet = new Set(validPaths.map((p) => p.toLowerCase()));
                const requestedSet = new Set(realPaths.map((p) => p.toLowerCase()));
                set((prev) => ({
                    items: prev.items.filter((i) => !requestedSet.has(i.id) || validSet.has(i.id)),
                }));
                get().setNotice("Alguns arquivos ausentes foram removidos");
            }

            get().setDraggingOut(true);
            await invoke("shelf_set_dragging_out", { dragging: true }).catch(() => {});
            try {
                await startDrag({
                    item: validPaths,
                    icon: DRAG_ICON_DATA_URL,
                });
            } finally {
                await invoke("shelf_set_dragging_out", { dragging: false }).catch(() => {});
                get().setDraggingOut(false);
            }
        } catch {
            await invoke("shelf_set_dragging_out", { dragging: false }).catch(() => {});
            get().setDraggingOut(false);
            get().setNotice("Não foi possível arrastar o arquivo");
        }
    },

    revealInExplorer: async (item) => {
        if (item.source === "text" || item.source === "image") {
            await get().copyItemToClipboard(item);
            return;
        }
        try {
            await invoke("shelf_reveal_in_explorer", { path: item.path });
        } catch {
            get().removeItem(item.id);
            get().setNotice("Arquivo não encontrado no disco");
        }
    },
}));
