// "En çok yazanlar" counting (src/lib/leaderboard.ts). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { leaderboard } from "../src/lib/leaderboard.ts";

test("counts per author, however the name was typed", () => {
  const places = leaderboard(["Ayşe Yılmaz", " ayşe  yılmaz ", "AYŞE YILMAZ", "Ali Veli", "İrem Işık", "irem ışık"]);
  assert.deepEqual(places, [
    { place: 1, count: 3, names: ["Ayşe Yılmaz"] },
    { place: 2, count: 2, names: ["İrem Işık"] },
    { place: 3, count: 1, names: ["Ali Veli"] },
  ]);
});

test("ties share a place; the rest follow in order", () => {
  const places = leaderboard(["B", "A", "A", "B", "C", "D", "D", "D", "E"]);
  assert.deepEqual(places.map((p) => [p.place, p.count, p.names]), [
    [1, 3, ["D"]],
    [2, 2, ["A", "B"]],
    [3, 1, ["C", "E"]],
  ]);
});

test("fewer than three authors, empty names, nothing published", () => {
  assert.deepEqual(leaderboard(["Ali", "  "]), [{ place: 1, count: 1, names: ["Ali"] }]);
  assert.deepEqual(leaderboard([]), []);
});

test("social points: 10 per finished task, +10 if finished within 48 hours", async () => {
  const { pointsBoard, taskPoints } = await import("../src/lib/leaderboard.ts");
  const t0 = "2026-12-01T10:00:00Z";
  assert.equal(taskPoints({ name: "A", assigned_at: t0, completed_at: "2026-12-02T10:00:00Z" }), 20);
  assert.equal(taskPoints({ name: "A", assigned_at: t0, completed_at: "2026-12-05T10:00:00Z" }), 10);
  assert.equal(taskPoints({ name: "A", assigned_at: t0, completed_at: null }), 0);
  const board = pointsBoard([
    { name: "Ayşe", assigned_at: t0, completed_at: "2026-12-01T12:00:00Z" },
    { name: "Ayşe", assigned_at: t0, completed_at: "2026-12-09T12:00:00Z" },
    { name: "Ali", assigned_at: t0, completed_at: "2026-12-01T12:00:00Z" },
    { name: "Can", assigned_at: t0, completed_at: "2026-12-01T12:00:00Z" },
  ]);
  assert.deepEqual(board, [
    { place: 1, count: 30, names: ["Ayşe"] },
    { place: 2, count: 20, names: ["Ali", "Can"] },
  ]);
});
