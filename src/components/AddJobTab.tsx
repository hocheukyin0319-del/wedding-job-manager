import React, { useEffect, useState } from 'react';
import { CalendarPlus, CheckCircle2, Layers, Loader2, Sparkles } from 'lucide-react';
import { CALENDAR_COLORS, SHEET_TAB, TARGET_CALENDAR_NAME } from '../config';
import type { AddPrefill } from '../types';
import { getTodayIso, suggestCalendarTitle } from '../utils/format';

interface AddJobTabProps {
  vendorOptions: string[];
  calendarSummary: string;
  prefill: AddPrefill | null;
  onClearPrefill: () => void;
  onCreateSync: (data: {
    name: string;
    dateIso: string;
    vendor: string;
    balance: string;
    note: string;
    calendarTitle: string;
    colorId: string;
    skipCalendar?: boolean;
  }) => Promise<void>;
  onCreateCalendarOnly: (data: {
    summary: string;
    dateIso: string;
    isAllDay: boolean;
    startTime: string;
    endTime: string;
    location: string;
    description: string;
    colorId: string;
  }) => Promise<void>;
}

export const AddJobTab: React.FC<AddJobTabProps> = ({
  vendorOptions,
  calendarSummary,
  prefill,
  onClearPrefill,
  onCreateSync,
  onCreateCalendarOnly,
}) => {
  const [mode, setMode] = useState<'sync' | 'calendar-only'>(() => prefill?.mode || 'sync');

  // Shared
  const [dateIso, setDateIso] = useState(() => prefill?.date || getTodayIso());
  const [syncColorId, setSyncColorId] = useState(() =>
    prefill?.vendor && /^(hin|tn)\b/i.test(prefill.vendor) ? '5' : ''
  );
  const [calOnlyColorId, setCalOnlyColorId] = useState('');

  // Sync mode fields
  const [jobName, setJobName] = useState('');
  const [vendor, setVendor] = useState(() => prefill?.vendor || '');
  const [balance, setBalance] = useState('');
  const [note, setNote] = useState('');
  const [calendarTitle, setCalendarTitle] = useState(() => prefill?.calendarTitle || '');
  const [calendarTitleTouched, setCalendarTitleTouched] = useState(() =>
    Boolean(prefill?.calendarTitle)
  );
  const [skipCalendarIfPrefilled, setSkipCalendarIfPrefilled] = useState(() =>
    Boolean(prefill?.calendarTitle)
  );

  // Calendar-only fields
  const [calOnlyTitle, setCalOnlyTitle] = useState('');
  const [isAllDay, setIsAllDay] = useState(true);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('18:00');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Apply prefill from Tab 3 / Countdown Banner ("補入 Sheet")
  useEffect(() => {
    if (!prefill) return;
    setMode(prefill.mode || 'sync');
    if (prefill.date) setDateIso(prefill.date);
    if (prefill.vendor) setVendor(prefill.vendor);
    if (prefill.calendarTitle) {
      setCalendarTitle(prefill.calendarTitle);
      setCalendarTitleTouched(true);
      setSkipCalendarIfPrefilled(true);
    }
    onClearPrefill();
  }, [prefill, onClearPrefill]);

  // Auto-suggest Calendar title & color only in sync mode
  useEffect(() => {
    if (mode !== 'sync') return;
    if (!calendarTitleTouched) {
      setCalendarTitle(suggestCalendarTitle(vendor, jobName));
    }
    if (/^(hin|tn)\b/i.test(vendor)) {
      setSyncColorId('5');
    } else if (/^(km|kidd)\b/i.test(vendor)) {
      setSyncColorId('');
    }
  }, [mode, vendor, jobName, calendarTitleTouched]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!dateIso) {
      setErrorMsg('請選擇日期');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'sync') {
        if (!jobName.trim()) {
          setErrorMsg('請輸入新人或 Job 名稱');
          setSubmitting(false);
          return;
        }
        await onCreateSync({
          name: jobName.trim(),
          dateIso,
          vendor: vendor.trim(),
          balance: balance.trim(),
          note: note.trim(),
          calendarTitle: calendarTitle.trim() || suggestCalendarTitle(vendor, jobName),
          colorId: syncColorId,
          skipCalendar: skipCalendarIfPrefilled,
        });
        setSuccessMsg(
          skipCalendarIfPrefilled
            ? `已補入 Google Sheet (${SHEET_TAB})！`
            : `已同步新增至 Sheet (${SHEET_TAB}) 及日曆 (${calendarSummary || TARGET_CALENDAR_NAME})！`
        );
        setJobName('');
        setBalance('');
        setNote('');
        setCalendarTitleTouched(false);
        setSkipCalendarIfPrefilled(false);
      } else {
        if (!calOnlyTitle.trim()) {
          setErrorMsg('請輸入日曆事件標題');
          setSubmitting(false);
          return;
        }
        await onCreateCalendarOnly({
          summary: calOnlyTitle.trim(),
          dateIso,
          isAllDay,
          startTime,
          endTime,
          location: location.trim(),
          description: description.trim(),
          colorId: calOnlyColorId,
        });
        setSuccessMsg(`已新增至日曆 (${calendarSummary || TARGET_CALENDAR_NAME})！`);
        setCalOnlyTitle('');
        setLocation('');
        setDescription('');
      }
    } catch (err) {
      setErrorMsg((err as Error).message || '新增失敗，請稍後再試');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-2xs dark:border-slate-800 dark:bg-[#121622] dark:shadow-none">
        <button
          type="button"
          onClick={() => {
            setMode('sync');
            setErrorMsg(null);
            setSuccessMsg(null);
          }}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
            mode === 'sync'
              ? 'bg-amber-500 text-white shadow-xs dark:text-slate-950'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Layers className="h-4 w-4" />
          出 Job 同步 Sheet+Calendar
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('calendar-only');
            setSkipCalendarIfPrefilled(false);
            setErrorMsg(null);
            setSuccessMsg(null);
          }}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
            mode === 'calendar-only'
              ? 'bg-sky-500 text-white shadow-xs dark:text-slate-950'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <CalendarPlus className="h-4 w-4" />
          只加日曆
        </button>
      </div>

      {successMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {successMsg}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#121622] dark:shadow-none">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
              日期 *
            </label>
            <input
              type="date"
              required
              value={dateIso}
              onChange={(e) => {
                setDateIso(e.target.value);
                if (skipCalendarIfPrefilled) {
                  setSkipCalendarIfPrefilled(false);
                  setCalendarTitleTouched(false);
                }
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-amber-500 focus:bg-white dark:focus:bg-[#0b0e16] focus:outline-none dark:border-slate-700/80 dark:bg-[#0b0e16] dark:text-white"
            />
          </div>

          {mode === 'sync' ? (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  新人 / Job 名稱 *
                </label>
                <input
                  type="text"
                  required
                  value={jobName}
                  onChange={(e) => setJobName(e.target.value)}
                  placeholder="例如：Yanki Billy"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-amber-500 focus:bg-white dark:focus:bg-[#0b0e16] focus:outline-none dark:border-slate-700/80 dark:bg-[#0b0e16] dark:text-white dark:placeholder-slate-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Vendor (公司 / 主攝)
                </label>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {vendorOptions.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setVendor(v)}
                      className={`rounded-xl border px-2.5 py-1 text-xs font-medium transition ${
                        vendor === v
                          ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-500 dark:bg-amber-500/20 dark:text-amber-300'
                          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700/80 dark:bg-[#0b0e16] dark:text-slate-400'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  placeholder="選擇上方或自行輸入 Vendor"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-amber-500 focus:bg-white dark:focus:bg-[#0b0e16] focus:outline-none dark:border-slate-700/80 dark:bg-[#0b0e16] dark:text-white dark:placeholder-slate-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Balance (金額)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={balance}
                    onChange={(e) => setBalance(e.target.value)}
                    placeholder="3500"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder-slate-400 focus:border-amber-500 focus:bg-white dark:focus:bg-[#0b0e16] focus:outline-none dark:border-slate-700/80 dark:bg-[#0b0e16] dark:text-white dark:placeholder-slate-500"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                    日曆顏色
                  </label>
                  <select
                    value={syncColorId}
                    onChange={(e) => setSyncColorId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-amber-500 focus:bg-white dark:focus:bg-[#0b0e16] focus:outline-none dark:border-slate-700/80 dark:bg-[#0b0e16] dark:text-white"
                  >
                    {CALENDAR_COLORS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    日曆事件標題 ({calendarSummary || TARGET_CALENDAR_NAME})
                  </label>
                  {skipCalendarIfPrefilled && (
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      <input
                        type="checkbox"
                        checked={skipCalendarIfPrefilled}
                        onChange={(e) => setSkipCalendarIfPrefilled(e.target.checked)}
                        className="accent-amber-500"
                      />
                      日曆已有此 Bigday (僅補入 Sheet)
                    </label>
                  )}
                </div>
                <input
                  type="text"
                  disabled={skipCalendarIfPrefilled}
                  value={calendarTitle}
                  onChange={(e) => {
                    setCalendarTitle(e.target.value);
                    setCalendarTitleTouched(true);
                  }}
                  placeholder="例如：Hin) Bigday"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-amber-500 focus:bg-white dark:focus:bg-[#0b0e16] focus:outline-none disabled:opacity-50 dark:border-slate-700/80 dark:bg-[#0b0e16] dark:text-white dark:placeholder-slate-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Note (備註)
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="例如：OT 200 / Taxi..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-amber-500 focus:bg-white dark:focus:bg-[#0b0e16] focus:outline-none dark:border-slate-700/80 dark:bg-[#0b0e16] dark:text-white dark:placeholder-slate-500"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  日曆事件標題 *
                </label>
                <input
                  type="text"
                  required
                  value={calOnlyTitle}
                  onChange={(e) => setCalOnlyTitle(e.target.value)}
                  placeholder="例如：HOLD) 客戶名 / 商攝 / 個人行程"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:bg-white dark:focus:bg-[#0b0e16] focus:outline-none dark:border-slate-700/80 dark:bg-[#0b0e16] dark:text-white dark:placeholder-slate-500"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-[#0b0e16]">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  全日事件 (All-day)
                </span>
                <button
                  type="button"
                  onClick={() => setIsAllDay((v) => !v)}
                  className={`relative h-6 w-11 rounded-full transition ${
                    isAllDay ? 'bg-sky-500' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                      isAllDay ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {!isAllDay && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                      開始時間
                    </label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white dark:focus:bg-[#0b0e16] focus:outline-none dark:border-slate-700/80 dark:bg-[#0b0e16] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                      結束時間
                    </label>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white dark:focus:bg-[#0b0e16] focus:outline-none dark:border-slate-700/80 dark:bg-[#0b0e16] dark:text-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  日曆顏色
                </label>
                <div className="flex flex-wrap gap-2">
                  {CALENDAR_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCalOnlyColorId(c.id)}
                      className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium ${
                        calOnlyColorId === c.id
                          ? 'border-sky-400 bg-sky-50 text-sky-700 dark:bg-sky-500/20 dark:text-sky-200'
                          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700/80 dark:bg-[#0b0e16] dark:text-slate-400'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: c.hex }}
                      />
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  地點 (選填)
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="酒店 / 場地"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:bg-white dark:focus:bg-[#0b0e16] focus:outline-none dark:border-slate-700/80 dark:bg-[#0b0e16] dark:text-white dark:placeholder-slate-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  說明 (選填)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="備註詳情..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:bg-white dark:focus:bg-[#0b0e16] focus:outline-none dark:border-slate-700/80 dark:bg-[#0b0e16] dark:text-white dark:placeholder-slate-500"
                />
              </div>
            </>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white shadow-lg transition active:scale-[0.98] disabled:opacity-60 dark:text-slate-950 ${
            mode === 'sync'
              ? 'bg-amber-500 shadow-amber-500/20'
              : 'bg-sky-500 shadow-sky-500/20'
          }`}
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              處理中...
            </>
          ) : mode === 'sync' ? (
            <>
              <Sparkles className="h-4 w-4" />
              {skipCalendarIfPrefilled ? `只補入 Sheet (${SHEET_TAB})` : '新增並同步 Sheet + Calendar'}
            </>
          ) : (
            <>
              <CalendarPlus className="h-4 w-4" />
              只新增至日曆 ({calendarSummary || TARGET_CALENDAR_NAME})
            </>
          )}
        </button>
      </form>
    </div>
  );
};
