import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Camera,
  Loader2,
  PlusCircle,
  RefreshCw,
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

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('jobs');
  const [jobs, setJobs] = useState<WeddingJob[]>([]);
  const [calendarSummary, setCalendarSummary] = useState<string>(TARGET_CALENDAR_NAME);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);

  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<WeddingJob | null>(null);
  const [addPrefill, setAddPrefill] = useState<AddPrefill | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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
      setCalendarSummary(res.calendarSummary);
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

  return (
    <div className="min-h-[100dvh] bg-[#090b10] text-slate-100">
      {/* Top Sticky Header */}
      <header className="safe-top sticky top-0 z-30 border-b border-slate-800/80 bg-[#090b10]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-amber-400">
              <Camera className="h-4.5 w-4.5" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-tight text-white">
                Wedding Job Manager
              </h1>
              <p className="text-[11px] text-slate-400">
                {SHEET_TAB} · {calendarSummary}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loadingData}
            onClick={() => syncAllData()}
            className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-800 bg-[#121622] px-3 text-xs font-semibold text-slate-300 active:scale-95 disabled:opacity-50"
            aria-label="重新整理"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin text-amber-400' : ''}`} />
            同步
          </button>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="mx-auto max-w-lg px-4 pt-4 pb-24">
        {dataError && (
          <div className="mb-4 rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-xs text-rose-300">
            {dataError}
          </div>
        )}

        {loadingData && jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-400">
            <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
            <p className="mt-3 text-xs">正在載入 Google Sheet 與日曆資料...</p>
          </div>
        ) : (
          <>
            {activeTab === 'jobs' && (
              <JobsTab jobs={jobs} onSelectJob={(job) => setSelectedJob(job)} />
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
                onSelectJob={(job) => setSelectedJob(job)}
                onQuickAddFromBigday={(prefill) => {
                  setAddPrefill(prefill);
                  setActiveTab('add');
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-full border border-emerald-500/40 bg-[#111926]/95 px-4 py-2 text-xs font-semibold text-emerald-300 shadow-xl backdrop-blur-md">
          {toast}
        </div>
      )}

      {/* Bottom Tab Navigation */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-800/90 bg-[#0c1019]/95 backdrop-blur-lg">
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
                  active ? 'text-amber-400' : 'text-slate-500'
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
          onClose={() => setSelectedJob(null)}
          onSave={handleSaveJob}
        />
      )}
    </div>
  );
}

export default App;
