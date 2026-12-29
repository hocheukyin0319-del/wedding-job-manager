import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  PlusCircle,
} from 'lucide-react';
import type { AddPrefill, CalendarEventItem, WeddingJob } from '../types';
import {
  formatHKD,
  formatMonthLabel,
  getCurrentMonthKey,
  getTodayIso,
  inferVendorFromCalendarTitle,
  isBigdayEvent,
  parseNoteExtras,
  shiftMonthKey,
} from '../utils/format';

interface StatsTabProps {
  jobs: WeddingJob[];
  calendarEvents: CalendarEventItem[];
  hideMoney: boolean;
  onSelectJob: (job: WeddingJob) => void;
  onQuickAddFromBigday: (prefill: AddPrefill) => void;
}

type VendorGroup = 'all' | 'Kidd' | 'Hin' | 'TN' | 'other';

function classifyVendorGroup(vendor: string, calendarTitle?: string): Exclude<VendorGroup, 'all'> {
  const v = vendor.trim();
  const t = (calendarTitle || '').trim();
  if (/^(km|kidd)\b/i.test(v) || /^(kidd|km)\s*\)/i.test(t)) return 'Kidd';
  if (/^hin\b/i.test(v) || /^hin\s*\)/i.test(t)) return 'Hin';
  if (/^tn\b/i.test(v) || /^tn\s*\)/i.test(t)) return 'TN';
  return 'other';
}

const VENDOR_FILTER_OPTIONS: { key: VendorGroup; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'Kidd', label: 'Kidd' },
  { key: 'Hin', label: 'Hin' },
  { key: 'TN', label: 'TN' },
  { key: 'other', label: '其他' },
];

export const StatsTab: React.FC<StatsTabProps> = ({
  jobs,
  calendarEvents,
  hideMoney,
  onSelectJob,
  onQuickAddFromBigday,
}) => {
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
  const [financeExpanded, setFinanceExpanded] = useState(false);
  const [vendorFilter, setVendorFilter] = useState<VendorGroup>('all');
  const todayIso = getTodayIso();

  const stats = useMemo(() => {
    const monthJobs = jobs.filter((j) => j.date?.monthKey === monthKey);
    const monthBigdays = calendarEvents.filter(
      (ev) => ev.startDate.startsWith(monthKey) && isBigdayEvent(ev.summary)
    );

    const jobsByDate = new Map<string, WeddingJob[]>();
    monthJobs.forEach((j) => {
      if (!j.date) return;
      const list = jobsByDate.get(j.date.iso) || [];
      list.push(j);
      jobsByDate.set(j.date.iso, list);
    });

    const matchedRowIndices = new Set<number>();
    const bigdayPairs = monthBigdays.map((ev) => {
      const candidates = jobsByDate.get(ev.startDate) || [];
      const matched = candidates.find((c) => !matchedRowIndices.has(c.rowIndex)) || candidates[0];
      if (matched) matchedRowIndices.add(matched.rowIndex);
      return {
        event: ev,
        job: matched || null,
        isPastOrToday: ev.startDate <= todayIso,
      };
    });

    const sheetOnlyJobs = monthJobs.filter((j) => !matchedRowIndices.has(j.rowIndex));

    const totalBigdays = bigdayPairs.length;
    const completedBigdays = bigdayPairs.filter((p) => p.isPastOrToday).length;
    const pairedBigdays = bigdayPairs.filter((p) => p.job !== null).length;

    const totalBalance = monthJobs.reduce((sum, j) => sum + j.balanceNum, 0);
    const paidBalance = monthJobs
      .filter((j) => j.paid)
      .reduce((sum, j) => sum + j.balanceNum, 0);
    const unpaidBalance = totalBalance - paidBalance;

    let totalOt = 0;
    let totalTaxi = 0;
    monthJobs.forEach((j) => {
      const ex = parseNoteExtras(j.note);
      totalOt += ex.ot;
      totalTaxi += ex.taxi;
    });

    const workflowCounts = {
      retouch: monthJobs.filter((j) => j.retouch).length,
      paid: monthJobs.filter((j) => j.paid).length,
      serverUploaded: monthJobs.filter((j) => j.serverUploaded).length,
      coldBackup: monthJobs.filter((j) => j.coldBackup).length,
      rawDelete: monthJobs.filter((j) => j.rawDelete).length,
      jpgBackup: monthJobs.filter((j) => j.jpgBackup).length,
    };

    return {
      monthJobs,
      bigdayPairs,
      sheetOnlyJobs,
      totalBigdays,
      completedBigdays,
      pairedBigdays,
      totalBalance,
      paidBalance,
      unpaidBalance,
      totalOt,
      totalTaxi,
      workflowCounts,
    };
  }, [jobs, calendarEvents, monthKey, todayIso]);

  const bigdayProgressPct =
    stats.totalBigdays > 0 ? Math.round((stats.completedBigdays / stats.totalBigdays) * 100) : 0;
  const pairProgressPct =
    stats.totalBigdays > 0 ? Math.round((stats.pairedBigdays / stats.totalBigdays) * 100) : 0;

  const { vendorCounts, filteredBigdayPairs, filteredSheetOnlyJobs } = useMemo(() => {
    const counts: Record<VendorGroup, number> = {
      all: stats.bigdayPairs.length,
      Kidd: 0,
      Hin: 0,
      TN: 0,
      other: 0,
    };

    const pairedWithGroup = stats.bigdayPairs.map((pair) => {
      const group = classifyVendorGroup(pair.job?.vendor || '', pair.event.summary);
      counts[group] += 1;
      return { pair, group };
    });

    const filteredPairs =
      vendorFilter === 'all'
        ? pairedWithGroup.map((x) => x.pair)
        : pairedWithGroup.filter((x) => x.group === vendorFilter).map((x) => x.pair);

    const filteredSheetOnly =
      vendorFilter === 'all'
        ? stats.sheetOnlyJobs
        : stats.sheetOnlyJobs.filter((job) => classifyVendorGroup(job.vendor) === vendorFilter);

    return {
      vendorCounts: counts,
      filteredBigdayPairs: filteredPairs,
      filteredSheetOnlyJobs: filteredSheetOnly,
    };
  }, [stats.bigdayPairs, stats.sheetOnlyJobs, vendorFilter]);

  const activeVendorLabel =
    VENDOR_FILTER_OPTIONS.find((opt) => opt.key === vendorFilter)?.label || vendorFilter;

  const visibleVendorOptions = VENDOR_FILTER_OPTIONS.filter(
    (opt) => opt.key !== 'other' || vendorCounts.other > 0 || vendorFilter === 'other'
  );

  return (
    <div className="space-y-4 pb-8">
      {/* Month Switcher */}
      <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-3 py-2.5 shadow-2xs dark:border-slate-800 dark:bg-[#121622] dark:shadow-none">
        <button
          type="button"
          onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 active:scale-95 dark:bg-slate-800/80 dark:text-slate-200"
          aria-label="上一個月"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <div className="text-center">
          <div className="text-base font-bold text-slate-900 dark:text-white">
            {formatMonthLabel(monthKey)}
          </div>
          {monthKey !== getCurrentMonthKey() && (
            <button
              type="button"
              onClick={() => setMonthKey(getCurrentMonthKey())}
              className="mt-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400"
            >
              回到本月
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 active:scale-95 dark:bg-slate-800/80 dark:text-slate-200"
          aria-label="下一個月"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Bigday Progress & Sheet Pairing Hero Card */}
      <section className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-gradient-to-br dark:from-[#161c2c] dark:to-[#111520] dark:shadow-none">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Bigday 進度與 Sheet 配對
            </h2>
          </div>
          <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
            {stats.totalBigdays} 場 Bigday
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-slate-50 p-3 text-center dark:bg-[#0b0e16]/80">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">已完成日期</div>
            <div className="mt-1 font-mono text-xl font-black text-slate-900 dark:text-white">
              {stats.completedBigdays}
              <span className="text-xs font-normal text-slate-400 dark:text-slate-500">
                /{stats.totalBigdays}
              </span>
            </div>
          </div>
          <div className="rounded-2xl bg-emerald-50/70 p-3 text-center dark:bg-[#0b0e16]/80">
            <div className="text-[11px] text-emerald-700 dark:text-slate-400">已配對 Sheet</div>
            <div className="mt-1 font-mono text-xl font-black text-emerald-600 dark:text-emerald-400">
              {stats.pairedBigdays}
            </div>
          </div>
          <div className="rounded-2xl bg-amber-50/70 p-3 text-center dark:bg-[#0b0e16]/80">
            <div className="text-[11px] text-amber-700 dark:text-slate-400">未入 Sheet</div>
            <div className="mt-1 font-mono text-xl font-black text-amber-600 dark:text-amber-400">
              {Math.max(0, stats.totalBigdays - stats.pairedBigdays)}
            </div>
          </div>
        </div>

        {/* Progress Bars */}
        <div className="space-y-2.5">
          <div>
            <div className="mb-1 flex justify-between text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">本月 Bigday 拍攝進度</span>
              <span className="font-mono font-semibold text-amber-600 dark:text-amber-300">
                {bigdayProgressPct}%
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-amber-500 transition-all duration-300"
                style={{ width: `${bigdayProgressPct}%` }}
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">Sheet 配對完成率</span>
              <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                {pairProgressPct}%
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${pairProgressPct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Financial & Workflow Summary (Collapsed by default) */}
      <section className="rounded-3xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-[#121622] dark:shadow-none">
        <button
          type="button"
          onClick={() => setFinanceExpanded((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3.5 text-left active:opacity-80"
        >
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Sheet 月度財務與後期進度
            </h3>
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              {stats.monthJobs.length} 筆紀錄
            </span>
          </div>
          <span className="flex items-center gap-1 text-xs font-semibold text-slate-400">
            <span>{financeExpanded ? '收起' : '展開'}</span>
            {financeExpanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </button>

        {financeExpanded && (
          <div className="space-y-4 border-t border-slate-100 px-4 pt-3.5 pb-4 dark:border-slate-800/80">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl border border-slate-200/70 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-[#0c1018]">
                <div className="text-[10px] text-slate-500 dark:text-slate-400">總 Balance</div>
                <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                  {hideMoney ? '••••' : formatHKD(stats.totalBalance)}
                </div>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-2.5 dark:border-emerald-500/25 dark:bg-emerald-500/10">
                <div className="text-[10px] text-emerald-700 dark:text-emerald-300/80">已收數</div>
                <div className="mt-1 font-mono text-sm font-bold text-emerald-700 dark:text-emerald-300">
                  {hideMoney ? '••••' : formatHKD(stats.paidBalance)}
                </div>
              </div>
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-2.5 dark:border-rose-500/25 dark:bg-rose-500/10">
                <div className="text-[10px] text-rose-700 dark:text-rose-300/80">待收數</div>
                <div className="mt-1 font-mono text-sm font-bold text-rose-700 dark:text-rose-300">
                  {hideMoney ? '••••' : formatHKD(stats.unpaidBalance)}
                </div>
              </div>
            </div>

            {(stats.totalOt > 0 || stats.totalTaxi !== 0) && (
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-[#0c1018]">
                <span className="text-slate-500 dark:text-slate-400">Note 參考附加費</span>
                <div className="flex items-center gap-3 font-mono font-semibold">
                  <span className="text-amber-600 dark:text-amber-300">
                    OT {hideMoney ? '••••' : formatHKD(stats.totalOt)}
                  </span>
                  <span className="text-sky-600 dark:text-sky-300">
                    Taxi {hideMoney ? '••••' : formatHKD(stats.totalTaxi)}
                  </span>
                </div>
              </div>
            )}

            {/* 6 Workflow Counters */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: '執相', val: stats.workflowCounts.retouch },
                { label: '收數', val: stats.workflowCounts.paid },
                { label: '交檔', val: stats.workflowCounts.serverUploaded },
                { label: '冷備份', val: stats.workflowCounts.coldBackup },
                { label: '刪 RAW', val: stats.workflowCounts.rawDelete },
                { label: 'JPG 備份', val: stats.workflowCounts.jpgBackup },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-800/80 dark:bg-[#0c1018]"
                >
                  <span className="text-slate-500 dark:text-slate-400">{item.label}</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {item.val}/{stats.monthJobs.length}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Bigday <-> Sheet Pairing Detail List */}
      <section className="space-y-2.5">
        <div className="space-y-2 px-1">
          <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
            本月 Bigday 配對清單
          </h3>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Vendor 篩選">
            {visibleVendorOptions.map((opt) => {
              const isActive = vendorFilter === opt.key;
              const count = vendorCounts[opt.key];
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setVendorFilter(opt.key)}
                  className={
                    isActive
                      ? 'inline-flex items-center gap-1 rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-white shadow-xs transition active:scale-95 dark:text-slate-950'
                      : 'inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 transition active:scale-95 dark:border-slate-800 dark:bg-[#121622] dark:text-slate-300'
                  }
                >
                  <span>{opt.label}</span>
                  <span
                    className={
                      isActive
                        ? 'font-mono text-[11px] opacity-90'
                        : 'font-mono text-[11px] text-slate-400 dark:text-slate-500'
                    }
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {stats.bigdayPairs.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white py-8 text-center text-xs text-slate-400 shadow-2xs dark:border-slate-800 dark:bg-[#121622] dark:text-slate-500 dark:shadow-none">
            本月日曆暫無 Bigday 事件
          </div>
        ) : filteredBigdayPairs.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white py-8 text-center text-xs text-slate-400 shadow-2xs dark:border-slate-800 dark:bg-[#121622] dark:text-slate-500 dark:shadow-none">
            本月暫無 {activeVendorLabel} 的 Bigday 配對紀錄
          </div>
        ) : (
          filteredBigdayPairs.map(({ event, job, isPastOrToday }) => (
            <div
              key={event.id}
              className="space-y-2 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-[#121622] dark:shadow-none"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs font-bold text-slate-800 dark:bg-slate-800 dark:text-white">
                    {event.startDate.slice(5)}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
                      {event.summary}
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500">
                      {isPastOrToday ? '已過拍攝日' : '即將到來'}
                    </div>
                  </div>
                </div>

                {job ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    已配對
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                    <AlertCircle className="h-3.5 w-3.5" />
                    未入 Sheet
                  </span>
                )}
              </div>

              {job ? (
                <button
                  type="button"
                  onClick={() => onSelectJob(job)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50 px-3 py-2 text-left text-xs transition active:scale-[0.98] dark:border-slate-800 dark:bg-[#0b0e16]"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {job.name}
                    </span>
                    {job.vendor && (
                      <span className="ml-2 text-slate-500 dark:text-slate-400">
                        · {job.vendor}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2 font-mono">
                    {!hideMoney && (
                      <span className="font-bold text-slate-900 dark:text-white">
                        {job.balanceNum > 0 ? formatHKD(job.balanceNum) : '-'}
                      </span>
                    )}
                    <span
                      className={
                        job.paid
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }
                    >
                      {job.paid ? '已收' : '未收'}
                    </span>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onQuickAddFromBigday({
                      date: event.startDate,
                      vendor: inferVendorFromCalendarTitle(event.summary),
                      calendarTitle: event.summary,
                      mode: 'sync',
                    })
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 py-2 text-xs font-semibold text-amber-700 active:scale-[0.98] dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  一鍵補入 Sheet ({event.startDate})
                </button>
              )}
            </div>
          ))
        )}

        {/* Sheet-only rows in this month */}
        {filteredSheetOnlyJobs.length > 0 && (
          <div className="space-y-2 pt-2">
            <h4 className="px-1 text-xs font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
              僅 Sheet 紀錄 (未對應日曆 Bigday)
            </h4>
            {filteredSheetOnlyJobs.map((job) => (
              <button
                key={job.rowIndex}
                type="button"
                onClick={() => onSelectJob(job)}
                className="flex w-full items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 text-left text-xs shadow-2xs active:scale-[0.98] dark:border-slate-800/80 dark:bg-[#121622] dark:shadow-none"
              >
                <div>
                  <span className="font-mono text-slate-400">{job.date?.iso.slice(5)}</span>
                  <span className="ml-2 font-bold text-slate-900 dark:text-white">{job.name}</span>
                  {job.vendor && (
                    <span className="ml-2 text-slate-500 dark:text-slate-400">{job.vendor}</span>
                  )}
                </div>
                {!hideMoney && (
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {job.balanceNum > 0 ? formatHKD(job.balanceNum) : '-'}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
