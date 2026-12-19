import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Camera,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  PlusCircle,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { DEFAULT_VENDORS, SHEET_TAB, TARGET_CALENDAR_NAME } from './config';
import type {
  ActiveTab,
  AddPrefill,
  CalendarEventItem,
  JobUpdatePayload,
  WeddingJob,
} from './types';
import {
  addCalendarOnly,
  addJobSync,
  fetchAllData,
  updateSheetJob,
} from './services/appsScriptApi';
import { JobsTab } from './components/JobsTab';
import { AddJobTab } from './components/AddJobTab';
import { StatsTab } from './components/StatsTab';
import { JobBottomSheet } from './components/JobBottomSheet';

const THEME_STORAGE_KEY = 'wjm_theme';
const HIDE_MONEY_STORAGE_KEY = 'wjm_hide_money';

export function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [hideMoney, setHideMoney] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(HIDE_MONEY_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('jobs');
  const [jobs, setJobs] = useState<WeddingJob[]>([]);
  const [calendarSummary, setCalendarSummary] = useState<string>(TARGET_CALENDAR_NAME);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);

  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<WeddingJob | null>(null);
  const [addPrefill, setAddPrefill] = useState<AddPrefill | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#090b10' : '#f6f7f9');
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(HIDE_MONEY_STORAGE_KEY, hideMoney ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  }, [hideMoney]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  const syncAllData = useCallback(async () => {
    setLoadingData(true);
    setDataError(null);
    try {
      const res = await fetchAllData();
      setJobs(res.jobs);
      // Display friendly calendar name ("CheukYin Ho") instead of raw gmail address
      const friendlyCal =
        res.calendarSummary && !res.calendarSummary.includes('@')
          ? res.calendarSummary
          : TARGET_CALENDAR_NAME;
      setCalendarSummary(friendlyCal);
      setCalendarEvents(res.calendarEvents);
    } catch (err) {
      setDataError((err as Error).message || '讀取資料失敗，請按右上角重新整理');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    syncAllData();
  }, [syncAllData]);

  const vendorOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_VENDORS);
    jobs.forEach((j) => {
      if (j.vendor) set.add(j.vendor);
    });
    return Array.from(set);
  }, [jobs]);

  const handleSaveJob = async (rowIndex: number, payload: JobUpdatePayload) => {
    try {
      await updateSheetJob(rowIndex, payload);
      showToast('已更新 Google Sheet！');
      await syncAllData();
    } catch (err) {
      setDataError((err as Error).message || '儲存失敗');
      throw err;
    }
  };

  const handleCreateSync = async (data: {
    name: string;
    dateIso: string;
    vendor: string;
    balance: string;
    note: string;
    calendarTitle: string;
    colorId: string;
    skipCalendar?: boolean;
  }) => {
    await addJobSync(data);
    showToast(data.skipCalendar ? '已補入 Sheet！' : '已同步新增 Sheet + Calendar！');
    await syncAllData();
  };

  const handleCreateCalendarOnly = async (data: {
    summary: string;
    dateIso: string;
    isAllDay: boolean;
    startTime: string;
    endTime: string;
    location: string;
    description: string;
    colorId: string;
  }) => {
    await addCalendarOnly(data);
    showToast('已新增至日曆！');
    await syncAllData();
  };

  const handleQuickAddFromBigday = useCallback((prefill: AddPrefill) => {
    setAddPrefill(prefill);
    setActiveTab('add');
  }, []);

  return (
    <div className="min-h-[100dvh] bg-[#f6f7f9] text-slate-900 transition-colors dark:bg-[#090b10] dark:text-slate-100">
      {/* Top Sticky Header */}
      <header className="safe-top sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#090b10]/90">
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-400">
              <Camera className="h-4.5 w-4.5" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
                Wedding Job Manager
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {SHEET_TAB} · {calendarSummary}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setHideMoney((v) => !v)}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border active:scale-95 ${
                hideMoney
                  ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
                  : 'border-slate-200/90 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-[#121622] dark:text-slate-300'
              }`}
              aria-label={hideMoney ? '顯示所有金額' : '隱藏所有金額'}
              title={hideMoney ? '顯示所有金額' : '隱藏所有金額'}
            >
              {hideMoney ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-slate-50 text-slate-600 active:scale-95 dark:border-slate-800 dark:bg-[#121622] dark:text-amber-300"
              aria-label={isDark ? '切換至淺色模式' : '切換至深色模式'}
              title={isDark ? '切換至淺色模式' : '切換至深色模式'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              disabled={loadingData}
              onClick={() => syncAllData()}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50 px-3 text-xs font-semibold text-slate-700 active:scale-95 disabled:opacity-50 dark:border-slate-800 dark:bg-[#121622] dark:text-slate-300"
              aria-label="重新整理"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin text-amber-500 dark:text-amber-400' : ''}`}
              />
              同步
            </button>
          </div>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="mx-auto max-w-lg px-4 pt-4 pb-24">
        {dataError && (
          <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300">
            {dataError}
          </div>
        )}

        {loadingData && jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-500 dark:text-slate-400">
            <Loader2 className="h-8 w-8 animate-spin text-amber-500 dark:text-amber-400" />
            <p className="mt-3 text-xs">正在載入 Google Sheet 與日曆資料...</p>
          </div>
        ) : (
          <>
            {activeTab === 'jobs' && (
              <JobsTab
                jobs={jobs}
                calendarEvents={calendarEvents}
                hideMoney={hideMoney}
                onSelectJob={(job) => setSelectedJob(job)}
                onQuickAddFromBigday={handleQuickAddFromBigday}
              />
            )}

            {activeTab === 'add' && (
              <AddJobTab
                vendorOptions={vendorOptions}
                calendarSummary={calendarSummary}
                prefill={addPrefill}
                onClearPrefill={() => setAddPrefill(null)}
                onCreateSync={handleCreateSync}
                onCreateCalendarOnly={handleCreateCalendarOnly}
              />
            )}

            {activeTab === 'stats' && (
              <StatsTab
                jobs={jobs}
                calendarEvents={calendarEvents}
                hideMoney={hideMoney}
                onSelectJob={(job) => setSelectedJob(job)}
                onQuickAddFromBigday={handleQuickAddFromBigday}
              />
            )}
          </>
        )}
      </main>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-full border border-emerald-200 bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xl dark:border-emerald-500/40 dark:bg-[#111926]/95 dark:text-emerald-300">
          {toast}
        </div>
      )}

      {/* Bottom Tab Navigation */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-lg dark:border-slate-800/90 dark:bg-[#0c1019]/95">
        <div className="mx-auto grid max-w-lg grid-cols-3 px-2 py-1.5">
          {[
            { id: 'jobs' as ActiveTab, label: 'Job 清單', Icon: Briefcase },
            { id: 'add' as ActiveTab, label: '新增', Icon: PlusCircle },
            { id: 'stats' as ActiveTab, label: '月度統計', Icon: BarChart3 },
          ].map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2 text-[11px] font-semibold transition ${
                  active
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Bottom Sheet Editor */}
      {selectedJob && (
        <JobBottomSheet
          job={selectedJob}
          vendorOptions={vendorOptions}
          hideMoney={hideMoney}
          onClose={() => setSelectedJob(null)}
          onSave={handleSaveJob}
        />
      )}
    </div>
  );
}

export default App;
