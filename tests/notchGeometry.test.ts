import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    ALL_ANCHORS,
    buildNotchMetrics,
    computeBoxPosition,
    EAR_SIZE,
    findNearestAnchor,
    getTransformOrigin,
} from "../src/components/notch/notchGeometry.ts";

describe("notch geometry utilities", () => {
    it("exposes all 8 monitor border anchors", () => {
        assert.equal(ALL_ANCHORS.length, 8);
    });

    it("adds concave ear padding for top-center and bottom-center when not dragging", () => {
        const top = buildNotchMetrics("top-center", 240, 32, 14, false);
        assert.equal(top.boxW, 240 + EAR_SIZE * 2);
        assert.equal(top.boxH, 32);
        assert.equal(top.padLeft, EAR_SIZE);
        assert.equal(top.padTop, 0);
        assert.ok(top.pathD.startsWith("M 0 0"));

        const drag = buildNotchMetrics("top-center", 240, 32, 14, true);
        assert.equal(drag.boxW, 240);
        assert.equal(drag.padLeft, 0);
        assert.equal(drag.pathD, "");
    });

    it("computes accurate anchor box coordinates on a 1920x1080 viewport", () => {
        assert.deepEqual(computeBoxPosition("top-left", 100, 32, 1920, 1080), { x: 0, y: 0 });
        assert.deepEqual(computeBoxPosition("top-center", 200, 32, 1920, 1080), { x: 860, y: 0 });
        assert.deepEqual(computeBoxPosition("bottom-right", 100, 32, 1920, 1080), { x: 1820, y: 1048 });
        assert.deepEqual(computeBoxPosition("center-left", 32, 120, 1920, 1080), { x: 0, y: 480 });
    });

    it("finds the nearest border anchor for pointer release coordinates", () => {
        assert.equal(findNearestAnchor(950, 20, 1920, 1080), "top-center");
        assert.equal(findNearestAnchor(30, 540, 1920, 1080), "center-left");
        assert.equal(findNearestAnchor(1900, 1060, 1920, 1080), "bottom-right");
    });

    it("maps each anchor to a matching CSS transform-origin", () => {
        assert.equal(getTransformOrigin("top-center"), "top center");
        assert.equal(getTransformOrigin("center-right"), "center right");
        assert.equal(getTransformOrigin("bottom-left"), "bottom left");
    });
});
