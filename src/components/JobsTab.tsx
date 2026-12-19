import React, { useMemo, useState } from 'react';
import { ArrowDownUp, CheckCircle2, Circle, Search, SlidersHorizontal, X } from 'lucide-react';
import type { WeddingJob } from '../types';
import { formatHKD, parseNoteExtras } from '../utils/format';

type FilterKey = 'all' | 'unpaid' | 'unretouched' | 'unuploaded' | 'unbacked';

interface JobsTabProps {
  jobs: WeddingJob[];
  onSelectJob: (job: WeddingJob) => void;
}

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'unpaid', label: '未收數' },
  { key: 'unretouched', label: '未執相' },
  { key: 'unuploaded', label: '未交檔' },
  { key: 'unbacked', label: '未備份' },
];

export const JobsTab: React.FC<JobsTabProps> = ({ jobs, onSelectJob }) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [sortDesc, setSortDesc] = useState(true);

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
      {/* Search + Sort */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜尋新人、Vendor、OT/Taxi、日期..."
            className="w-full rounded-2xl border border-slate-800 bg-[#121622] py-2.5 pr-9 pl-10 text-sm text-white placeholder-slate-500 focus:border-amber-500/70 focus:outline-none"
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
          className="flex h-[42px] shrink-0 items-center gap-1.5 rounded-2xl border border-slate-800 bg-[#121622] px-3 text-xs font-semibold text-slate-300 active:scale-95"
          title="切換排序"
        >
          <ArrowDownUp className="h-3.5 w-3.5 text-amber-400" />
          {sortDesc ? '新→舊' : '舊→新'}
        </button>
      </div>

      {/* Filter Chips + Month Select */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        <div className="relative shrink-0">
          <SlidersHorizontal className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-amber-400" />
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-xl border border-slate-800 bg-[#121622] py-1.5 pr-2.5 pl-7 text-xs font-semibold text-slate-200 focus:border-amber-500 focus:outline-none"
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
                  ? 'border-amber-500 bg-amber-500 text-slate-950'
                  : 'border-slate-800 bg-[#121622] text-slate-300'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Count & Subtotal Strip */}
      <div className="flex items-center justify-between px-1 text-xs text-slate-400">
        <span>共 {filteredJobs.length} 個 Job</span>
        <span className="font-mono font-semibold text-slate-300">
          小計 {formatHKD(filteredTotalBalance)}
        </span>
      </div>

      {/* Large Date Square Job Cards */}
      {filteredJobs.length === 0 ? (
        <div className="rounded-3xl border border-slate-800/80 bg-[#121622] py-12 text-center">
          <p className="text-sm font-medium text-slate-400">沒有符合條件的 Job</p>
          <p className="mt-1 text-xs text-slate-600">可嘗試清除搜尋字眼或切換篩選條件</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredJobs.map((job) => {
            const extras = parseNoteExtras(job.note);
            const isAllCoreDone = job.paid && job.retouch && job.serverUploaded;
            const dateBoxStyle = isAllCoreDone
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              : !job.paid
                ? 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                : 'border-amber-500/35 bg-amber-500/10 text-amber-300';

            const statusItems = [
              { label: '執相', done: job.retouch },
              { label: '收數', done: job.paid },
              { label: '交檔', done: job.serverUploaded },
              { label: '冷備', done: job.coldBackup },
              { label: '刪RAW', done: job.rawDelete },
              { label: 'JPG', done: job.jpgBackup },
            ];

            return (
              <button
                key={job.rowIndex}
                type="button"
                onClick={() => onSelectJob(job)}
                className="flex w-full items-stretch gap-3.5 rounded-3xl border border-slate-800/90 bg-[#121622] p-3.5 text-left shadow-sm transition active:scale-[0.985] hover:border-slate-700"
              >
                {/* Large Date Square */}
                <div
                  className={`flex w-[68px] shrink-0 flex-col items-center justify-center rounded-2xl border px-1 py-2 ${dateBoxStyle}`}
                >
                  <span className="text-[11px] font-semibold opacity-85">
                    {job.date ? `${job.date.month}月` : '日期'}
                  </span>
                  <span className="my-0.5 text-2xl leading-none font-black tracking-tight text-white">
                    {job.date ? String(job.date.day).padStart(2, '0') : '--'}
                  </span>
                  <span className="text-[10px] font-medium opacity-80">
                    {job.date ? `${job.date.weekday}` : ''}
                  </span>
                </div>

                {/* Right Content */}
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold text-white">
                        {job.name || '(未命名)'}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        {job.vendor && (
                          <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                            {job.vendor}
                          </span>
                        )}
                        {extras.ot > 0 && (
                          <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                            OT {extras.ot}
                          </span>
                        )}
                        {extras.taxi !== 0 && (
                          <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                            Taxi {extras.taxi}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <div className="font-mono text-sm font-bold text-white">
                        {job.balanceNum > 0 ? formatHKD(job.balanceNum) : job.balance || '-'}
                      </div>
                      <span
                        className={`text-[10px] font-semibold ${
                          job.paid ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {job.paid ? '已收數' : '待收數'}
                      </span>
                    </div>
                  </div>

                  {job.note && (
                    <p className="line-clamp-1 text-xs text-slate-400">
                      {job.note.replace(/\n+/g, ' · ')}
                    </p>
                  )}

                  {/* 6-Checkbox Status Row */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {statusItems.map((st) => (
                      <span
                        key={st.label}
                        className={`inline-flex items-center gap-0.5 rounded-lg px-1.5 py-0.5 text-[10px] font-medium ${
                          st.done
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-slate-800/70 text-slate-500'
                        }`}
                      >
                        {st.done ? (
                          <CheckCircle2 className="h-2.5 w-2.5" />
                        ) : (
                          <Circle className="h-2.5 w-2.5" />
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
