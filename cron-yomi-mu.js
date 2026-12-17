"use strict";
/* cron-yomi-mu: 5フィールドのcron式を日本語で説明し、次回実行時刻を計算する小さなライブラリ。
   対応: * , - / と月名(JAN-DEC)・曜日名(SUN-SAT)。@daily等の別名、秒フィールド、L/W/# は非対応。 */

const MONTH_NAMES = { JAN:1, FEB:2, MAR:3, APR:4, MAY:5, JUN:6, JUL:7, AUG:8, SEP:9, OCT:10, NOV:11, DEC:12 };
const DOW_NAMES = { SUN:0, MON:1, TUE:2, WED:3, THU:4, FRI:5, SAT:6 };
const DOW_JA = ["日","月","火","水","木","金","土"];

const FIELDS = [
  { key:"minute", label:"分",   min:0, max:59, names:null },
  { key:"hour",   label:"時",   min:0, max:23, names:null },
  { key:"dom",    label:"日",   min:1, max:31, names:null },
  { key:"month",  label:"月",   min:1, max:12, names:MONTH_NAMES },
  { key:"dow",    label:"曜日", min:0, max:7,  names:DOW_NAMES },
];

function parseValue(token, field) {
  const upper = token.toUpperCase();
  if (field.names && Object.prototype.hasOwnProperty.call(field.names, upper)) {
    return field.names[upper];
  }
  if (!/^\d+$/.test(token)) {
    throw new Error(`${field.label}の値「${token}」が読めません`);
  }
  const n = Number(token);
  if (n < field.min || n > field.max) {
    throw new Error(`${field.label}の値 ${n} は範囲外です（${field.min}〜${field.max}）`);
  }
  return n;
}

function parseField(text, field) {
  const values = new Set();
  for (const part of text.split(",")) {
    if (part === "") throw new Error(`${field.label}に空の要素があります`);
    const slash = part.split("/");
    if (slash.length > 2) throw new Error(`${field.label}の「${part}」が読めません`);
    const [rangeText, stepText] = slash;
    let step = 1;
    if (stepText !== undefined) {
      if (!/^\d+$/.test(stepText) || Number(stepText) === 0) {
        throw new Error(`${field.label}の間隔「${stepText}」が読めません`);
      }
      step = Number(stepText);
    }
    let lo, hi;
    if (rangeText === "*") {
      lo = field.min; hi = field.max;
    } else if (rangeText.includes("-")) {
      const bits = rangeText.split("-");
      if (bits.length !== 2) throw new Error(`${field.label}の「${part}」が読めません`);
      lo = parseValue(bits[0], field);
      hi = parseValue(bits[1], field);
      if (lo > hi) throw new Error(`${field.label}の範囲「${rangeText}」が逆向きです`);
    } else {
      lo = hi = parseValue(rangeText, field);
      if (stepText !== undefined) hi = field.max; // "2/5" は 2 から最大値まで、という標準的な解釈
    }
    for (let v = lo; v <= hi; v += step) {
      values.add(field.key === "dow" && v === 7 ? 0 : v);
    }
  }
  return { values: [...values].sort((a, b) => a - b), restricted: text !== "*" };
}

function parseCron(expr) {
  if (typeof expr !== "string" || expr.trim() === "") {
    throw new Error("cron式を入力してください");
  }
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(`フィールドは5つ必要です（分 時 日 月 曜日）。今は${parts.length}つです`);
  }
  const parsed = {};
  FIELDS.forEach((field, i) => { parsed[field.key] = parseField(parts[i], field); });
  return parsed;
}

function matches(parsed, date) {
  if (!parsed.minute.values.includes(date.getMinutes())) return false;
  if (!parsed.hour.values.includes(date.getHours())) return false;
  if (!parsed.month.values.includes(date.getMonth() + 1)) return false;
  const domHit = parsed.dom.values.includes(date.getDate());
  const dowHit = parsed.dow.values.includes(date.getDay());
  // 標準cronの規則: 日と曜日の両方が指定されているときは、どちらか一方に合えば実行
  if (parsed.dom.restricted && parsed.dow.restricted) return domHit || dowHit;
  return domHit && dowHit;
}

/* from の「次の分」から探して、count 件の実行時刻を返す。最大で約5年先まで探す。 */
function nextRuns(expr, from, count) {
  const parsed = parseCron(expr);
  const limit = 5 * 366 * 24 * 60;
  const runs = [];
  const t = new Date(from.getTime());
  t.setSeconds(0, 0);
  t.setMinutes(t.getMinutes() + 1);
  for (let i = 0; i < limit && runs.length < count; i++) {
    if (matches(parsed, t)) runs.push(new Date(t.getTime()));
    t.setMinutes(t.getMinutes() + 1);
  }
  return runs;
}

function listJa(values, unit) {
  return values.map((v) => `${v}${unit}`).join("・");
}

function describeField(parsedField, field, unit) {
  if (!parsedField.restricted) return null;
  return `${listJa(parsedField.values, unit)}`;
}

function describe(expr) {
  const p = parseCron(expr);
  const parts = [];
  const month = describeField(p.month, FIELDS[3], "月");
  const dom = describeField(p.dom, FIELDS[2], "日");
  const dow = p.dow.restricted ? p.dow.values.map((v) => `${DOW_JA[v]}曜`).join("・") : null;

  if (month) parts.push(month);
  if (dom && dow) parts.push(`${dom}、または${dow}`);
  else if (dom) parts.push(month ? dom : `毎月${dom}`);
  else if (dow) parts.push(`毎週${dow}`);
  else if (!month) parts.push("毎日");

  const hour = describeField(p.hour, FIELDS[1], "時");
  const minute = describeField(p.minute, FIELDS[0], "分");
  if (hour && minute && p.hour.values.length === 1 && p.minute.values.length === 1) {
    parts.push(`${p.hour.values[0]}:${String(p.minute.values[0]).padStart(2, "0")}`);
  } else {
    if (hour) parts.push(hour);
    else parts.push("毎時");
    if (minute) parts.push(minute);
    else parts.push("毎分");
  }
  return `${parts.join(" ")} に実行`;
}

const CronYomiMu = { parseCron, nextRuns, describe };
if (typeof module !== "undefined" && module.exports) module.exports = CronYomiMu;
if (typeof window !== "undefined") window.CronYomiMu = CronYomiMu;
