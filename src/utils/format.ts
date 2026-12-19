import type { ParsedDate } from '../types';

const WEEKDAYS = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function buildParsedDate(year: number, month: number, day: number): ParsedDate | null {
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(year, month - 1, day);
  if (Number.isNaN(d.getTime())) return null;
  return {
    iso: `${year}-${pad2(month)}-${pad2(day)}`,
    year,
    month,
    day,
    monthKey: `${year}-${pad2(month)}`,
    weekday: WEEKDAYS[d.getDay()],
    weekdayShort: WEEKDAYS_EN[d.getDay()],
    timestamp: d.getTime(),
  };
}

/**
 * Parses Google Sheet date strings like:
 * - "2026\n09-12"
 * - "2026/12/5"
 * - "2026-12-05"
 * - "2026/09/12"
 */
export function parseSheetDate(raw: string): ParsedDate | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/\r\n?/g, '\n');

  // Pattern 1: "2026\n09-12" or "2026 09-12"
  const multiline = cleaned.match(/^(\d{4})[\s\n]+(\d{1,2})[-/](\d{1,2})$/);
  if (multiline) {
    return buildParsedDate(Number(multiline[1]), Number(multiline[2]), Number(multiline[3]));
  }

  // Pattern 2: "2026/12/5" or "2026-12-05"
  const standard = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (standard) {
    return buildParsedDate(Number(standard[1]), Number(standard[2]), Number(standard[3]));
  }

  return null;
}

/**
 * Formats YYYY-MM-DD to Sheet-friendly "YYYY/M/D" (matches rows 16-20 in 2026-2027 tab)
 */
export function isoToSheetDate(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  return `${Number(m[1])}/${Number(m[2])}/${Number(m[3])}`;
}

export function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return `${y} 年 ${m} 月`;
}

export function addOneDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const next = new Date(y, m - 1, d + 1);
  return `${next.getFullYear()}-${pad2(next.getMonth() + 1)}-${pad2(next.getDate())}`;
}

export function parseCurrency(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function formatHKD(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}

/**
 * Extracts approximate OT and Taxi sums from free-text Note lines
 * Handles patterns like:
 * - "OT 200"
 * - "Taxi 300 + 337 已收"
 * - "221+239 Taxi"
 * - "taxi 389 + 385"
 */
export function parseNoteExtras(note: string): { ot: number; taxi: number } {
  if (!note) return { ot: 0, taxi: 0 };
  let ot = 0;
  let taxi = 0;

  const lines = note.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const isOt = /\bot\b/i.test(trimmed);
    const isTaxi = /\btaxi\b/i.test(trimmed);

    if (isOt) {
      const nums = trimmed.match(/-?\d+(?:\.\d+)?/g);
      if (nums) {
        ot += nums.reduce((acc, n) => acc + Number(n), 0);
      }
    } else if (isTaxi) {
      const nums = trimmed.match(/-?\d+(?:\.\d+)?/g);
      if (nums) {
        taxi += nums.reduce((acc, n) => acc + Number(n), 0);
      }
    }
  }

  return { ot, taxi };
}

/**
 * Suggests a Calendar title based on Vendor (matching user's existing convention)
 * e.g. "Hin (Ming)" -> "Hin) Bigday", "KM (James)" -> "Kidd) Bigday", "TN" -> "TN) Bigday"
 */
export function suggestCalendarTitle(vendor: string, jobName: string): string {
  const v = vendor.trim();
  if (!v) {
    return jobName.trim() ? `${jobName.trim()}) Bigday` : 'Bigday';
  }
  if (/^hin\b/i.test(v)) return 'Hin) Bigday';
  if (/^km\b/i.test(v) || /^kidd\b/i.test(v)) return 'Kidd) Bigday';
  if (/^tn\b/i.test(v)) return 'TN) Bigday';
  const shortVendor = v.split(/[\s(]/)[0];
  return `${shortVendor}) Bigday`;
}

/**
 * Suggests a Vendor from a Calendar title like "Hin) Bigday" or "Kidd) Bigday"
 */
export function inferVendorFromCalendarTitle(summary: string): string {
  const s = summary.trim();
  if (/^hin\s*\)/i.test(s)) return 'Hin (Ming)';
  if (/^kidd\s*\)/i.test(s) || /^km\s*\)/i.test(s)) return 'KM (James)';
  if (/^tn\s*\)/i.test(s)) return 'TN';
  const match = s.match(/^([^)]+)\)/);
  return match ? match[1].trim() : '';
}

export function isBigdayEvent(summary: string): boolean {
  return /big\s*day/i.test(summary || '');
}
