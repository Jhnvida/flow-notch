import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mergeShelfItems, resolveDropNotice } from "../src/utils/shelf.ts";

describe("shelf utilities", () => {
    it("adds incoming items to the front when shelf is empty", () => {
        const incoming = [
            { id: "a", name: "a.pdf" },
            { id: "b", name: "b.png" },
        ];
        const res = mergeShelfItems([], incoming);

        assert.deepEqual(
            res.items.map((i) => i.id),
            ["a", "b"],
        );
        assert.deepEqual(res.addedIds, ["a", "b"]);
        assert.deepEqual(res.duplicateIds, []);
    });

    it("prepends new items ahead of existing items and preserves order", () => {
        const existing = [{ id: "old-1" }, { id: "old-2" }];
        const incoming = [{ id: "new-1" }];
        const res = mergeShelfItems(existing, incoming);

        assert.deepEqual(
            res.items.map((i) => i.id),
            ["new-1", "old-1", "old-2"],
        );
        assert.deepEqual(res.addedIds, ["new-1"]);
        assert.deepEqual(res.duplicateIds, []);
    });

    it("detects full duplicate drops without altering existing items", () => {
        const existing = [{ id: "a" }, { id: "b" }];
        const incoming = [{ id: "a" }];
        const res = mergeShelfItems(existing, incoming);

        assert.deepEqual(
            res.items.map((i) => i.id),
            ["a", "b"],
        );
        assert.deepEqual(res.addedIds, []);
        assert.deepEqual(res.duplicateIds, ["a"]);
    });

    it("handles mixed batches of new files and duplicates (including duplicates within the batch)", () => {
        const existing = [{ id: "a" }, { id: "b" }];
        const incoming = [{ id: "c" }, { id: "a" }, { id: "c" }, { id: "d" }];
        const res = mergeShelfItems(existing, incoming);

        assert.deepEqual(
            res.items.map((i) => i.id),
            ["c", "d", "a", "b"],
        );
        assert.deepEqual(res.addedIds, ["c", "d"]);
        assert.deepEqual(res.duplicateIds, ["a"]);
    });

    it("produces clear Portuguese notices for add, duplicate, and mixed drops", () => {
        assert.equal(resolveDropNotice(1, 0), "1 arquivo adicionado");
        assert.equal(resolveDropNotice(3, 0), "3 arquivos adicionados");
        assert.equal(resolveDropNotice(0, 1), "Já está na bandeja");
        assert.equal(resolveDropNotice(0, 2), "Arquivos já estão na bandeja");
        assert.equal(resolveDropNotice(2, 1), "2 adicionados · 1 já estava na bandeja");
        assert.equal(resolveDropNotice(1, 2), "1 adicionado · 2 já estavam na bandeja");
        assert.equal(resolveDropNotice(0, 0), null);
    });
});
