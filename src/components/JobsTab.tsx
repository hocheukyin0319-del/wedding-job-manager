import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Circle,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { AddPrefill, CalendarEventItem, WeddingJob } from '../types';
import {
  formatHKD,
  getTodayIso,
  inferVendorFromCalendarTitle,
  isBigdayEvent,
  parseSheetDate,
} from '../utils/format';

type FilterKey = 'all' | 'unpaid' | 'unretouched' | 'unuploaded' | 'unbacked';

interface JobsTabProps {
  jobs: WeddingJob[];
  calendarEvents: CalendarEventItem[];
  hideMoney: boolean;
  onSelectJob: (job: WeddingJob) => void;
  onQuickAddFromBigday: (prefill: AddPrefill) => void;
}

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'unpaid', label: '未收數' },
  { key: 'unretouched', label: '未執相' },
  { key: 'unuploaded', label: '未交檔' },
  { key: 'unbacked', label: '未備份' },
];

function diffDaysFromToday(targetIso: string, todayIso: string): number {
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [ny, nm, nd] = todayIso.split('-').map(Number);
  const t = new Date(ty, tm - 1, td).getTime();
  const n = new Date(ny, nm - 1, nd).getTime();
  return Math.round((t - n) / 86_400_000);
}

export const JobsTab: React.FC<JobsTabProps> = ({
  jobs,
  calendarEvents,
  hideMoney,
  onSelectJob,
  onQuickAddFromBigday,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [sortDesc, setSortDesc] = useState(true);

  const todayIso = getTodayIso();

  const nextBigday = useMemo(() => {
    const upcoming = calendarEvents
      .filter((ev) => isBigdayEvent(ev.summary) && ev.startDate >= todayIso)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
    if (upcoming.length === 0) return null;

    const event = upcoming[0];
    const daysLeft = diffDaysFromToday(event.startDate, todayIso);
    const parsed = parseSheetDate(event.startDate);
    const matchedJob = jobs.find((j) => j.date?.iso === event.startDate) || null;

    return { event, daysLeft, parsed, matchedJob };
  }, [calendarEvents, jobs, todayIso]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    jobs.forEach((j) => {
      if (j.date?.monthKey) set.add(j.date.monthKey);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs
      .filter((job) => {
        if (monthFilter !== 'all' && job.date?.monthKey !== monthFilter) return false;
        if (filter === 'unpaid' && job.paid) return false;
        if (filter === 'unretouched' && job.retouch) return false;
        if (filter === 'unuploaded' && job.serverUploaded) return false;
        if (filter === 'unbacked' && job.coldBackup && job.jpgBackup) return false;

        if (q) {
          const hay = `${job.name} ${job.vendor} ${job.note} ${job.date?.iso || ''} ${job.dateRaw}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ta = a.date?.timestamp || 0;
        const tb = b.date?.timestamp || 0;
        return sortDesc ? tb - ta : ta - tb;
      });
  }, [jobs, search, filter, monthFilter, sortDesc]);

  const filteredTotalBalance = useMemo(
    () => filteredJobs.reduce((sum, j) => sum + j.balanceNum, 0),
    [filteredJobs]
  );

  return (
    <div className="space-y-3.5 pb-6">
      {/* Next Bigday Countdown Banner */}
      {nextBigday && (
        <button
          type="button"
          onClick={() => {
            if (nextBigday.matchedJob) {
              onSelectJob(nextBigday.matchedJob);
            } else {
              onQuickAddFromBigday({
                date: nextBigday.event.startDate,
                vendor: inferVendorFromCalendarTitle(nextBigday.event.summary),
                calendarTitle: nextBigday.event.summary,
                mode: 'sync',
              });
            }
          }}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-amber-200/90 bg-gradient-to-r from-amber-50 via-orange-50/70 to-white px-3.5 py-3 text-left shadow-xs transition active:scale-[0.985] dark:border-amber-500/30 dark:from-amber-500/15 dark:via-amber-500/10 dark:to-[#121622]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs dark:bg-amber-500/20 dark:text-amber-300">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold tracking-wide text-amber-700 dark:text-amber-300">
                  下一場 Bigday
                </span>
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/25 dark:text-amber-200">
                  {nextBigday.daysLeft === 0
                    ? '今日'
                    : nextBigday.daysLeft === 1
                      ? '聽日'
                      : `仲有 ${nextBigday.daysLeft} 日`}
                </span>
              </div>
              <p className="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-white">
                {nextBigday.event.startDate.slice(5)}
                {nextBigday.parsed ? ` (${nextBigday.parsed.weekday})` : ''} ·{' '}
                {nextBigday.event.summary}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <span>{nextBigday.matchedJob ? '查看' : '補入'}</span>
            <ChevronRight className="h-4 w-4" />
          </div>
        </button>
      )}

      {/* Search + Sort */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜尋新人、Vendor、日期..."
            className="w-full rounded-2xl border border-slate-200/90 bg-white py-2.5 pr-9 pl-10 text-sm text-slate-900 placeholder-slate-400 shadow-2xs focus:border-amber-500 focus:outline-none dark:border-slate-800 dark:bg-[#121622] dark:text-white dark:placeholder-slate-500 dark:shadow-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400"
              aria-label="清除搜尋"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setSortDesc((v) => !v)}
          className="flex h-[42px] shrink-0 items-center gap-1.5 rounded-2xl border border-slate-200/90 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs active:scale-95 dark:border-slate-800 dark:bg-[#121622] dark:text-slate-300 dark:shadow-none"
          title="切換排序"
        >
          <ArrowDownUp className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
          {sortDesc ? '新→舊' : '舊→新'}
        </button>
      </div>

      {/* Filter Chips + Month Select */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        <div className="relative shrink-0">
          <SlidersHorizontal className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-amber-600 dark:text-amber-400" />
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-xl border border-slate-200/90 bg-white py-1.5 pr-2.5 pl-7 text-xs font-semibold text-slate-700 shadow-2xs focus:border-amber-500 focus:outline-none dark:border-slate-800 dark:bg-[#121622] dark:text-slate-200 dark:shadow-none"
          >
            <option value="all">全部月份</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                active
                  ? 'border-amber-500 bg-amber-500 text-white shadow-xs dark:text-slate-950'
                  : 'border-slate-200/90 bg-white text-slate-600 shadow-2xs dark:border-slate-800 dark:bg-[#121622] dark:text-slate-300 dark:shadow-none'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Count & Subtotal Strip (Subtotal hidden by default when hideMoney is ON) */}
      <div className="flex items-center justify-between px-1 text-xs text-slate-500 dark:text-slate-400">
        <span>共 {filteredJobs.length} 個 Job</span>
        {!hideMoney && (
          <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
            小計 {formatHKD(filteredTotalBalance)}
          </span>
        )}
      </div>

      {/* Large Date Square Job Cards */}
      {filteredJobs.length === 0 ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white py-12 text-center shadow-2xs dark:border-slate-800/80 dark:bg-[#121622] dark:shadow-none">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">沒有符合條件的 Job</p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-600">
            可嘗試清除搜尋字眼或切換篩選條件
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredJobs.map((job) => {
            const isAllCoreDone = job.paid && job.retouch;
            const dateBoxStyle = isAllCoreDone
              ? 'border-emerald-200 bg-emerald-50/90 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/10 dark:text-emerald-300'
              : !job.paid
                ? 'border-rose-200 bg-rose-50/90 text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/10 dark:text-rose-300'
                : 'border-amber-200 bg-amber-50/90 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-300';

            const statusItems = [
              { label: 'Retouch', done: job.retouch },
              { label: 'Paid', done: job.paid },
            ];

            return (
              <button
                key={job.rowIndex}
                type="button"
                onClick={() => onSelectJob(job)}
                className="flex w-full items-center gap-3.5 rounded-3xl border border-slate-200/80 bg-white p-3.5 text-left shadow-xs transition active:scale-[0.985] hover:border-slate-300 dark:border-slate-800/90 dark:bg-[#121622] dark:shadow-none dark:hover:border-slate-700"
              >
                {/* Large Date Square */}
                <div
                  className={`flex w-[64px] shrink-0 flex-col items-center justify-center rounded-2xl border px-1 py-2 ${dateBoxStyle}`}
                >
                  <span className="text-[11px] font-semibold opacity-90">
                    {job.date ? `${job.date.month}月` : '日期'}
                  </span>
                  <span className="my-0.5 text-2xl leading-none font-black tracking-tight text-slate-900 dark:text-white">
                    {job.date ? String(job.date.day).padStart(2, '0') : '--'}
                  </span>
                  <span className="text-[10px] font-medium opacity-80">
                    {job.date ? `${job.date.weekday}` : ''}
                  </span>
                </div>

                {/* Right Content */}
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold text-slate-900 dark:text-white">
                        {job.name || '(未命名)'}
                      </h3>
                      {job.vendor && (
                        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                          {job.vendor}
                        </p>
                      )}
                    </div>

                    {!hideMoney && (
                      <div className="shrink-0 font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {job.balanceNum > 0 ? formatHKD(job.balanceNum) : job.balance || '-'}
                      </div>
                    )}
                  </div>

                  {/* Clean 2-Tag Status Row: Retouch & Paid */}
                  <div className="flex items-center gap-2">
                    {statusItems.map((st) => (
                      <span
                        key={st.label}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          st.done
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800/80 dark:text-slate-400'
                        }`}
                      >
                        {st.done ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Circle className="h-3.5 w-3.5" />
                        )}
                        {st.label}
                      </span>
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
