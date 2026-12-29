export interface MergeShelfResult<T extends { id: string }> {
    items: T[];
    addedIds: string[];
    duplicateIds: string[];
}

export function mergeShelfItems<T extends { id: string }>(
    existing: readonly T[],
    incoming: readonly T[],
): MergeShelfResult<T> {
    const existingIds = new Set(existing.map((i) => i.id));
    const seenIncoming = new Set<string>();
    const fresh: T[] = [];
    const addedIds: string[] = [];
    const duplicateIds: string[] = [];

    for (const item of incoming) {
        if (existingIds.has(item.id)) {
            if (!duplicateIds.includes(item.id)) {
                duplicateIds.push(item.id);
            }
            continue;
        }
        if (seenIncoming.has(item.id)) continue;
        seenIncoming.add(item.id);
        fresh.push(item);
        addedIds.push(item.id);
    }

    return {
        items: fresh.length > 0 ? [...fresh, ...existing] : [...existing],
        addedIds,
        duplicateIds,
    };
}

export function resolveDropNotice(addedCount: number, duplicateCount: number): string | null {
    if (addedCount === 0 && duplicateCount === 0) return null;
    if (addedCount > 0 && duplicateCount === 0) {
        return addedCount === 1 ? "1 arquivo adicionado" : `${addedCount} arquivos adicionados`;
    }
    if (addedCount === 0 && duplicateCount > 0) {
        return duplicateCount === 1 ? "Já está na bandeja" : "Arquivos já estão na bandeja";
    }
    const addedPart = addedCount === 1 ? "1 adicionado" : `${addedCount} adicionados`;
    const dupPart = duplicateCount === 1 ? "1 já estava na bandeja" : `${duplicateCount} já estavam na bandeja`;
    return `${addedPart} · ${dupPart}`;
}
