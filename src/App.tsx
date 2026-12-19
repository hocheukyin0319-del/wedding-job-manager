import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Camera,
  Loader2,
  LogIn,
  LogOut,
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
  clearStoredToken,
  loadStoredToken,
  requestGoogleAccessToken,
  type StoredToken,
} from './services/googleAuth';
import {
  appendSheetJob,
  AuthExpiredError,
  createCalendarEvent,
  fetchCalendarEvents,
  fetchSheetJobs,
  resolveCalendarId,
  updateSheetJob,
} from './services/googleApi';
import { JobsTab } from './components/JobsTab';
import { AddJobTab } from './components/AddJobTab';
import { StatsTab } from './components/StatsTab';
import { JobBottomSheet } from './components/JobBottomSheet';

export function App() {
  const [token, setToken] = useState<StoredToken | null>(() => loadStoredToken());
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('jobs');
  const [jobs, setJobs] = useState<WeddingJob[]>([]);
  const [nextEmptyRow, setNextEmptyRow] = useState<number>(2);
  const [calendarId, setCalendarId] = useState<string>('primary');
  const [calendarSummary, setCalendarSummary] = useState<string>(TARGET_CALENDAR_NAME);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);

  const [loadingData, setLoadingData] = useState(false);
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

  const handleAuthExpired = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setSelectedJob(null);
    setAuthError('Google 登入已過期，請重新點擊登入。');
  }, []);

  const syncAllData = useCallback(
    async (accessToken: string) => {
      setLoadingData(true);
      setDataError(null);
      try {
        const [sheetRes, calInfo] = await Promise.all([
          fetchSheetJobs(accessToken),
          resolveCalendarId(accessToken),
        ]);
        setJobs(sheetRes.jobs);
        setNextEmptyRow(sheetRes.nextEmptyRow);
        setCalendarId(calInfo.id);
        setCalendarSummary(calInfo.summary);

        const events = await fetchCalendarEvents(accessToken, calInfo.id);
        setCalendarEvents(events);
      } catch (err) {
        if (err instanceof AuthExpiredError || (err as Error).name === 'AuthExpiredError') {
          handleAuthExpired();
        } else {
          setDataError((err as Error).message || '讀取資料失敗');
        }
      } finally {
        setLoadingData(false);
      }
    },
    [handleAuthExpired]
  );

  useEffect(() => {
    if (token?.accessToken) {
      syncAllData(token.accessToken);
    }
  }, [token, syncAllData]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const saved = await requestGoogleAccessToken('consent');
      setToken(saved);
    } catch (err) {
      setAuthError((err as Error).message || 'Google 登入失敗');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = () => {
    clearStoredToken();
    setToken(null);
    setJobs([]);
    setCalendarEvents([]);
    setSelectedJob(null);
  };

  const vendorOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_VENDORS);
    jobs.forEach((j) => {
      if (j.vendor) set.add(j.vendor);
    });
    return Array.from(set);
  }, [jobs]);

  const handleSaveJob = async (rowIndex: number, payload: JobUpdatePayload) => {
    if (!token) return;
    try {
      await updateSheetJob(token.accessToken, rowIndex, payload);
      showToast('已更新 Google Sheet！');
      await syncAllData(token.accessToken);
    } catch (err) {
      if (err instanceof AuthExpiredError || (err as Error).name === 'AuthExpiredError') {
        handleAuthExpired();
      } else {
        setDataError((err as Error).message || '儲存失敗');
      }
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
    if (!token) return;
    try {
      await appendSheetJob(token.accessToken, nextEmptyRow, {
        name: data.name,
        dateIso: data.dateIso,
        balance: data.balance,
        vendor: data.vendor,
        note: data.note,
      });

      if (!data.skipCalendar) {
        await createCalendarEvent(token.accessToken, calendarId, {
          summary: data.calendarTitle,
          dateIso: data.dateIso,
          isAllDay: true,
          description: [data.name, data.vendor, data.note].filter(Boolean).join('\n'),
          colorId: data.colorId || undefined,
        });
      }

      showToast(data.skipCalendar ? '已補入 Sheet！' : '已同步新增 Sheet + Calendar！');
      await syncAllData(token.accessToken);
    } catch (err) {
      if (err instanceof AuthExpiredError || (err as Error).name === 'AuthExpiredError') {
        handleAuthExpired();
      }
      throw err;
    }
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
    if (!token) return;
    try {
      await createCalendarEvent(token.accessToken, calendarId, data);
      showToast('已新增至日曆！');
      await syncAllData(token.accessToken);
    } catch (err) {
      if (err instanceof AuthExpiredError || (err as Error).name === 'AuthExpiredError') {
        handleAuthExpired();
      }
      throw err;
    }
  };

  // Sign-In Screen
  if (!token) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#090b10] px-6 text-center">
        <div className="w-full max-w-sm rounded-3xl border border-slate-800/90 bg-[#121622] p-7 shadow-2xl">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <Camera className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white">Wedding Job Manager</h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            同步管理 <span className="font-semibold text-slate-200">{SHEET_TAB}</span> 工作表、
            <span className="font-semibold text-slate-200">{TARGET_CALENDAR_NAME}</span> 日曆與
            Drive 收據。
          </p>

          {authError && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={authLoading}
            onClick={handleSignIn}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition active:scale-[0.98] disabled:opacity-60"
          >
            {authLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                正在開啟 Google 授權...
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" />
                使用 Google 帳號登入
              </>
            )}
          </button>

          <p className="mt-4 text-[11px] text-slate-500">
            僅讀取及寫入你的 Sheets、Calendar 與 Drive 收據資料夾，絕不改動 _CalSnapshot 或現有格式。
          </p>
        </div>
      </div>
    );
  }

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

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={loadingData}
              onClick={() => syncAllData(token.accessToken)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#121622] text-slate-300 active:scale-95 disabled:opacity-50"
              aria-label="重新整理"
            >
              <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin text-amber-400' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#121622] text-slate-400 active:scale-95"
              aria-label="登出"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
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
          accessToken={token.accessToken}
          vendorOptions={vendorOptions}
          onClose={() => setSelectedJob(null)}
          onSave={handleSaveJob}
          onAuthError={handleAuthExpired}
        />
      )}
    </div>
  );
}

export default App;
