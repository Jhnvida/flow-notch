import { startDrag } from "@crabnebula/tauri-plugin-drag";
import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { logIpcError } from "../utils/ipc";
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
    tempPath?: string;
}

const DRAG_ICON_DATA_URL =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==";

const STORAGE_KEY = "flownotch.shelf.paths.v1";
const MAX_SHELF_ITEMS = 24;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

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

function textToBase64(text: string): string {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

async function dataUrlToPngBlob(dataUrl: string): Promise<Blob> {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    if (blob.type === "image/png") return blob;

    const bitmap = await createImageBitmap(blob);
    try {
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return blob;
        ctx.drawImage(bitmap, 0, 0);
        return await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob((out) => (out ? resolve(out) : reject(new Error("Falha ao converter imagem"))), "image/png");
        });
    } finally {
        bitmap.close();
    }
}

function persistFilePaths(items: readonly ShelfItem[]): void {
    try {
        const paths = items.filter((i) => (!i.source || i.source === "file") && i.path).map((i) => i.path);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(paths));
    } catch {}
}

function loadPersistedFilePaths(): string[] {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === "string" && p.length > 0) : [];
    } catch {
        return [];
    }
}

interface ShelfStore {
    items: ShelfItem[];
    lastClearedItems: ShelfItem[] | null;
    isDragOver: boolean;
    isDraggingOut: boolean;
    highlightedItemId: string | null;
    recentlyAddedIds: string[];
    notice: string | null;

    setDragOver: (active: boolean) => void;
    setDraggingOut: (active: boolean) => void;
    highlightItem: (id: string) => void;
    setNotice: (message: string | null) => void;
    hydratePersistedPaths: () => Promise<void>;
    addPaths: (paths: string[], silent?: boolean) => Promise<void>;
    addTextSnippet: (text: string) => void;
    addImageBlob: (blob: Blob) => Promise<void>;
    pasteFromClipboard: () => Promise<boolean>;
    copyItemToClipboard: (item: ShelfItem) => Promise<void>;
    removeItem: (id: string) => void;
    clear: () => void;
    undoClear: () => void;
    startDragOut: (paths: string[]) => Promise<void>;
    revealInExplorer: (item: ShelfItem) => Promise<void>;
}

let noticeTimer: number | null = null;
let highlightTimer: number | null = null;
let recentTimer: number | null = null;
let undoTimer: number | null = null;
let dragOutReleaseTimer: number | null = null;
let clipSeq = 0;

function markRecentlyAdded(set: (partial: Partial<ShelfStore>) => void, ids: string[]): void {
    if (recentTimer !== null) {
        window.clearTimeout(recentTimer);
        recentTimer = null;
    }
    set({ recentlyAddedIds: ids });
    recentTimer = window.setTimeout(() => {
        set({ recentlyAddedIds: [] });
        recentTimer = null;
    }, 700);
}

export const useShelfStore = create<ShelfStore>((set, get) => ({
    items: [],
    lastClearedItems: null,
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
            }, 3200);
        }
    },

    hydratePersistedPaths: async () => {
        const saved = loadPersistedFilePaths();
        if (saved.length === 0) return;
        await get().addPaths(saved, true);
    },

    addPaths: async (paths, silent = false) => {
        if (paths.length === 0) return;
        try {
            const inspected = await invoke<ShelfItem[]>("shelf_inspect_files", {
                paths,
            });
            if (inspected.length === 0) {
                if (silent) persistFilePaths(get().items);
                return;
            }

            const incoming = inspected.map((item) => ({ ...item, source: "file" as const }));
            const merged = mergeShelfItems(get().items, incoming);
            const limited = merged.items.slice(0, MAX_SHELF_ITEMS);
            const truncated = merged.items.length > MAX_SHELF_ITEMS;

            if (merged.addedIds.length > 0) {
                set({ items: limited, lastClearedItems: null });
                persistFilePaths(limited);
                if (!silent) {
                    markRecentlyAdded(set, merged.addedIds);
                }
            }

            if (!silent) {
                if (merged.duplicateIds.length > 0) {
                    get().highlightItem(merged.duplicateIds[0]);
                }

                const notice = truncated
                    ? `Limite de ${MAX_SHELF_ITEMS} itens atingido`
                    : resolveDropNotice(merged.addedIds.length, merged.duplicateIds.length);
                if (notice) {
                    get().setNotice(notice);
                }
            }
        } catch (err) {
            logIpcError("shelf_inspect_files", err);
        }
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

        if (get().items.length >= MAX_SHELF_ITEMS) {
            get().setNotice(`Limite de ${MAX_SHELF_ITEMS} itens atingido`);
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

        set((prev) => ({
            items: [item, ...prev.items],
            lastClearedItems: null,
        }));
        markRecentlyAdded(set, [id]);
        get().setNotice("Texto salvo na bandeja");

        void invoke<string>("shelf_materialize_temp", {
            fileName: "snippet.txt",
            dataBase64: textToBase64(trimmed),
        })
            .then((tempPath) => {
                set((prev) => ({
                    items: prev.items.map((i) => (i.id === id ? { ...i, path: tempPath, tempPath } : i)),
                }));
            })
            .catch((err) => logIpcError("shelf_materialize_temp(text)", err));
    },

    addImageBlob: async (blob) => {
        if (blob.size > MAX_IMAGE_BYTES) {
            get().setNotice("Imagem muito grande (máx. 8 MB)");
            return;
        }
        if (get().items.length >= MAX_SHELF_ITEMS) {
            get().setNotice(`Limite de ${MAX_SHELF_ITEMS} itens atingido`);
            return;
        }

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
            set((prev) => ({
                items: [item, ...prev.items],
                lastClearedItems: null,
            }));
            markRecentlyAdded(set, [id]);
            get().setNotice("Imagem salva na bandeja");

            const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : "";
            if (base64) {
                void invoke<string>("shelf_materialize_temp", {
                    fileName: "imagem.png",
                    dataBase64: base64,
                })
                    .then((tempPath) => {
                        set((prev) => ({
                            items: prev.items.map((i) => (i.id === id ? { ...i, path: tempPath, tempPath } : i)),
                        }));
                    })
                    .catch((err) => logIpcError("shelf_materialize_temp(image)", err));
            }
        } catch {
            get().setNotice("Não foi possível ler a imagem");
        }
    },

    pasteFromClipboard: async () => {
        const readClipboardNow = async (): Promise<boolean> => {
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

            return false;
        };

        if (await readClipboardNow()) return true;

        try {
            await invoke("window_set_keyboard_capture", { enabled: true }).catch((err) =>
                logIpcError("window_set_keyboard_capture(true)", err),
            );
            await new Promise((r) => window.setTimeout(r, 35));
            if (await readClipboardNow()) return true;
        } finally {
            await invoke("window_set_keyboard_capture", { enabled: false }).catch((err) =>
                logIpcError("window_set_keyboard_capture(false)", err),
            );
        }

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

    removeItem: (id) => {
        const target = get().items.find((i) => i.id === id);
        if (target?.tempPath) {
            void invoke("shelf_remove_temp", { path: target.tempPath }).catch((err) =>
                logIpcError("shelf_remove_temp", err),
            );
        }
        set((prev) => {
            const next = prev.items.filter((i) => i.id !== id);
            persistFilePaths(next);
            return { items: next };
        });
    },

    clear: () => {
        const current = get().items;
        if (current.length === 0) return;
        if (undoTimer !== null) {
            window.clearTimeout(undoTimer);
            undoTimer = null;
        }
        set({ items: [], lastClearedItems: current, notice: "Bandeja limpa" });
        persistFilePaths([]);
        undoTimer = window.setTimeout(() => {
            const cleared = get().lastClearedItems;
            if (cleared) {
                for (const item of cleared) {
                    if (item.tempPath) {
                        void invoke("shelf_remove_temp", { path: item.tempPath }).catch(() => {});
                    }
                }
            }
            set({ lastClearedItems: null });
            undoTimer = null;
        }, 5000);
    },

    undoClear: () => {
        const backup = get().lastClearedItems;
        if (!backup || backup.length === 0) return;
        if (undoTimer !== null) {
            window.clearTimeout(undoTimer);
            undoTimer = null;
        }
        set({ items: backup, lastClearedItems: null });
        persistFilePaths(backup);
        get().setNotice("Itens restaurados");
    },

    startDragOut: async (paths) => {
        const realPaths = paths.filter(Boolean);
        if (realPaths.length === 0) return;
        try {
            const validPaths = await invoke<string[]>("shelf_validate_paths", {
                paths: realPaths,
            });

            if (validPaths.length === 0) {
                const missingSet = new Set(realPaths.map((p) => p.toLowerCase()));
                set((prev) => {
                    const next = prev.items.filter((i) => !missingSet.has(i.path.toLowerCase()));
                    persistFilePaths(next);
                    return { items: next };
                });
                get().setNotice("Arquivo não encontrado no disco");
                return;
            }

            if (validPaths.length < realPaths.length) {
                const validSet = new Set(validPaths.map((p) => p.toLowerCase()));
                const requestedSet = new Set(realPaths.map((p) => p.toLowerCase()));
                set((prev) => {
                    const next = prev.items.filter(
                        (i) => !requestedSet.has(i.path.toLowerCase()) || validSet.has(i.path.toLowerCase()),
                    );
                    persistFilePaths(next);
                    return { items: next };
                });
                get().setNotice("Alguns arquivos ausentes foram removidos");
            }

            get().setDraggingOut(true);
            await invoke("shelf_set_dragging_out", { dragging: true }).catch((err) =>
                logIpcError("shelf_set_dragging_out(true)", err),
            );
            try {
                await startDrag({
                    item: validPaths,
                    icon: DRAG_ICON_DATA_URL,
                });
            } finally {
                await invoke("shelf_set_dragging_out", { dragging: false }).catch((err) =>
                    logIpcError("shelf_set_dragging_out(false)", err),
                );
                get().setDraggingOut(false);
            }
        } catch (err) {
            logIpcError("startDragOut", err);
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
