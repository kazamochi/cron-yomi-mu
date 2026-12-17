"use strict";
const assert = require("node:assert");
const { parseCron, nextRuns, describe } = require("./cron-yomi-mu.js");

function fmt(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 2026-12-17 は木曜
const base = new Date(2026, 11, 17, 10, 9, 30);

assert.strictEqual(describe("0 9 * * 1"), "毎週月曜 9:00 に実行");
assert.strictEqual(describe("*/15 * * * *"), "毎日 毎時 0分・15分・30分・45分 に実行");
assert.strictEqual(describe("30 8 1 * *"), "毎月1日 8:30 に実行");
assert.strictEqual(describe("0 0 29 2 *"), "2月 29日 0:00 に実行");

// 毎週月曜9時: 次は 2026-12-21（月）
assert.deepStrictEqual(nextRuns("0 9 * * 1", base, 2).map(fmt),
  ["2026-12-21 09:00", "2026-12-28 09:00"]);

// 15分ごと: 10:09:30 の次は 10:15
assert.deepStrictEqual(nextRuns("*/15 * * * *", base, 3).map(fmt),
  ["2026-12-17 10:15", "2026-12-17 10:30", "2026-12-17 10:45"]);

// 日と曜日の両方指定はOR: 13日 または 金曜 の0時
assert.deepStrictEqual(nextRuns("0 0 13 * 5", base, 3).map(fmt),
  ["2026-12-18 00:00", "2026-12-25 00:00", "2027-01-01 00:00"]);

// 曜日名・月名・範囲・リスト
assert.deepStrictEqual(nextRuns("0 9 * JAN MON-FRI", new Date(2026, 11, 31, 12, 0), 2).map(fmt),
  ["2027-01-01 09:00", "2027-01-04 09:00"]);
assert.deepStrictEqual(parseCron("0 9,18 * * *").hour.values, [9, 18]);

// 曜日 7 は日曜として扱う
assert.deepStrictEqual(nextRuns("0 9 * * 7", base, 1).map(fmt), ["2026-12-20 09:00"]);

// うるう日: 2026年から次は2028-02-29
assert.deepStrictEqual(nextRuns("0 0 29 2 *", base, 1).map(fmt), ["2028-02-29 00:00"]);

// 存在しない日付は空配列（2月30日）
assert.deepStrictEqual(nextRuns("0 0 30 2 *", base, 1), []);

// エラー系
assert.throws(() => parseCron("0 9 * *"), /フィールドは5つ/);
assert.throws(() => parseCron("60 9 * * *"), /範囲外/);
assert.throws(() => parseCron("0 9 * * FOO"), /読めません/);
assert.throws(() => parseCron("*/0 * * * *"), /間隔/);
assert.throws(() => parseCron("0 18-9 * * *"), /逆向き/);
assert.throws(() => parseCron(""), /入力/);

console.log("all tests passed");
