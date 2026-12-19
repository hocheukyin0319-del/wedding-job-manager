import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ExternalLink,
  FileText,
  FolderOpen,
  Loader2,
  Plus,
  Receipt,
  Save,
  X,
} from 'lucide-react';
import type { DriveReceiptFile, JobUpdatePayload, WeddingJob } from '../types';
import { listReceiptsForMonth, uploadReceiptToDrive } from '../services/appsScriptApi';
import { getCurrentMonthKey } from '../utils/format';

interface JobBottomSheetProps {
  job: WeddingJob;
  vendorOptions: string[];
  hideMoney: boolean;
  onClose: () => void;
  onSave: (rowIndex: number, payload: JobUpdatePayload) => Promise<void>;
}

const CHECKBOX_FIELDS: Array<{
  key: keyof Pick<
    JobUpdatePayload,
    'retouch' | 'paid' | 'serverUploaded' | 'coldBackup' | 'rawDelete' | 'jpgBackup'
  >;
  label: string;
  sub: string;
}> = [
  { key: 'retouch', label: 'Retouch', sub: '執相完成' },
  { key: 'paid', label: 'Paid', sub: '已收數' },
  { key: 'serverUploaded', label: 'Server Uploaded', sub: '已上 Server' },
  { key: 'coldBackup', label: 'Cold Backup', sub: '冷備份' },
  { key: 'rawDelete', label: 'Raw Delete', sub: '已刪 RAW' },
  { key: 'jpgBackup', label: 'JPG Backup', sub: 'JPG 備份' },
];

export const JobBottomSheet: React.FC<JobBottomSheetProps> = ({
  job,
  vendorOptions,
  hideMoney,
  onClose,
  onSave,
}) => {
  const [form, setForm] = useState<JobUpdatePayload>({
    retouch: job.retouch,
    paid: job.paid,
    serverUploaded: job.serverUploaded,
    coldBackup: job.coldBackup,
    rawDelete: job.rawDelete,
    jpgBackup: job.jpgBackup,
    note: job.note,
    balance: job.balance,
    claim: job.claim,
    vendor: job.vendor,
  });

  const [otInput, setOtInput] = useState('');
  const [taxiInput, setTaxiInput] = useState('');
  const [taxiPaid, setTaxiPaid] = useState(false);

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<DriveReceiptFile[]>([]);
  const [loadingReceipts, setLoadingReceipts] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const monthKey = job.date?.monthKey || getCurrentMonthKey();

  useEffect(() => {
    let active = true;
    const loadReceipts = async () => {
      setLoadingReceipts(true);
      try {
        const files = await listReceiptsForMonth(monthKey);
        if (active) setReceipts(files);
      } catch {
        // ignore list errors silently
      } finally {
        if (active) setLoadingReceipts(false);
      }
    };
    loadReceipts();
    return () => {
      active = false;
    };
  }, [monthKey]);

  const toggleCheckbox = (
    key: keyof Pick<
      JobUpdatePayload,
      'retouch' | 'paid' | 'serverUploaded' | 'coldBackup' | 'rawDelete' | 'jpgBackup'
    >
  ) => {
    setForm((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const appendNoteLine = (line: string) => {
    setForm((prev) => {
      const existing = prev.note.trimEnd();
      return {
        ...prev,
        note: existing ? `${existing}\n${line}` : line,
      };
    });
  };

  const handleQuickAddOt = (amount?: number) => {
    const val = amount !== undefined ? String(amount) : otInput.trim();
    if (!val) return;
    appendNoteLine(`OT ${val}`);
    if (amount === undefined) setOtInput('');
  };

  const handleQuickAddTaxi = () => {
    const val = taxiInput.trim();
    if (!val) return;
    appendNoteLine(`Taxi ${val}${taxiPaid ? ' 已收' : ''}`);
    setTaxiInput('');
    setTaxiPaid(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    setUploadError(null);
    const prefix = `${job.date?.iso || monthKey}_${job.name || 'Job'}`;

    try {
      const uploadedList: DriveReceiptFile[] = [];
      for (const file of Array.from(files)) {
        const uploaded = await uploadReceiptToDrive(file, monthKey, prefix);
        uploadedList.push(uploaded);
      }
      setReceipts((prev) => [...uploadedList, ...prev]);
    } catch (err) {
      setUploadError((err as Error).message || '上傳失敗');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async () => {
    setSaving(true);
    try {
      await onSave(job.rowIndex, form);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const matchedReceipts = receipts.filter((f) => {
    const lower = f.name.toLowerCase();
    const dateMatch = job.date?.iso && lower.includes(job.date.iso);
    const nameMatch = job.name && lower.includes(job.name.toLowerCase().split(' ')[0]);
    return Boolean(dateMatch || nameMatch);
  });

  const displayReceipts = matchedReceipts.length > 0 ? matchedReceipts : receipts.slice(0, 6);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs dark:bg-black/75"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="animate-slide-up flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl border-t border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#10141e]">
        {/* Handle + Header */}
        <div className="flex flex-col items-center border-b border-slate-100 px-5 pt-3 pb-3 dark:border-slate-800/80">
          <div className="mb-3 h-1.5 w-11 rounded-full bg-slate-300 dark:bg-slate-700" />
          <div className="flex w-full items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-lg font-bold text-slate-900 dark:text-white">
                  {job.name || '(未命名)'}
                </h2>
                <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  Row {job.rowIndex}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {job.date ? `${job.date.iso} (${job.date.weekday})` : job.dateRaw || '未設日期'}
                {form.vendor ? ` · ${form.vendor}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 active:scale-95 dark:bg-slate-800/90 dark:text-slate-300"
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* 6 Checkboxes */}
          <section>
            <h3 className="mb-2.5 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              工作進度 (6 項 Checkbox)
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              {CHECKBOX_FIELDS.map((field) => {
                const checked = form[field.key];
                return (
                  <button
                    key={field.key}
                    type="button"
                    onClick={() => toggleCheckbox(field.key)}
                    className={`flex min-h-[54px] items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition active:scale-[0.98] ${
                      checked
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-500/60 dark:bg-emerald-500/15 dark:text-emerald-100'
                        : 'border-slate-200 bg-slate-50/70 text-slate-700 dark:border-slate-800 dark:bg-[#151a27] dark:text-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{field.label}</div>
                      <div
                        className={`text-[11px] ${
                          checked
                            ? 'text-emerald-700 dark:text-emerald-300/90'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {field.sub}
                      </div>
                    </div>
                    <div
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition ${
                        checked
                          ? 'border-emerald-500 bg-emerald-500 text-white dark:border-emerald-400 dark:text-slate-950'
                          : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900/60'
                      }`}
                    >
                      {checked && <Check className="h-4 w-4 stroke-[3]" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* OT / Taxi Quick Input */}
          <section className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-slate-800/90 dark:bg-[#141925]">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold tracking-wider text-amber-600 uppercase dark:text-amber-400">
                OT / Taxi 快速輸入
              </h3>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">自動寫入 Note</span>
            </div>

            {/* OT Quick Row */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  OT
                </span>
                {[200, 400, 600, 800].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleQuickAddOt(amt)}
                    className="rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700 active:scale-95 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                  >
                    +{amt}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={otInput}
                  onChange={(e) => setOtInput(e.target.value)}
                  placeholder="自訂 OT 金額 (例: 300)"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-amber-500 focus:outline-none dark:border-slate-700/80 dark:bg-[#0d111a] dark:text-white dark:placeholder-slate-500"
                />
                <button
                  type="button"
                  onClick={() => handleQuickAddOt()}
                  className="flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-100/80 px-3.5 py-2 text-xs font-semibold text-amber-800 active:scale-95 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  加 OT
                </button>
              </div>
            </div>

            {/* Taxi Quick Row */}
            <div className="space-y-2 border-t border-slate-200/80 pt-2 dark:border-slate-800/80">
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={taxiInput}
                  onChange={(e) => setTaxiInput(e.target.value)}
                  placeholder="Taxi 金額 (例: 250 或 200+180)"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-amber-500 focus:outline-none dark:border-slate-700/80 dark:bg-[#0d111a] dark:text-white dark:placeholder-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setTaxiPaid((v) => !v)}
                  className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                    taxiPaid
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/50 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-[#0d111a] dark:text-slate-400'
                  }`}
                >
                  已收
                </button>
                <button
                  type="button"
                  onClick={handleQuickAddTaxi}
                  className="flex items-center gap-1 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 active:scale-95 dark:border-sky-500/40 dark:bg-sky-500/20 dark:text-sky-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Taxi
                </button>
              </div>
            </div>

            {/* Raw Note Textarea */}
            <div>
              <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                Note (完整備註)
              </label>
              <textarea
                rows={3}
                value={form.note}
                onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
                placeholder="例如：OT 200&#10;Taxi 300 + 337 已收"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-amber-500 focus:outline-none dark:border-slate-700/80 dark:bg-[#0d111a] dark:text-white dark:placeholder-slate-500"
              />
            </div>
          </section>

          {/* Balance & Vendor */}
          <section className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
                Balance (金額)
              </label>
              <input
                type={hideMoney ? 'password' : 'text'}
                inputMode="numeric"
                value={form.balance}
                onChange={(e) => setForm((prev) => ({ ...prev, balance: e.target.value }))}
                placeholder="3500"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-amber-500 focus:bg-white dark:focus:bg-[#141925] focus:outline-none dark:border-slate-700/80 dark:bg-[#141925] dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
                Vendor
              </label>
              <select
                value={form.vendor}
                onChange={(e) => setForm((prev) => ({ ...prev, vendor: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-amber-500 focus:bg-white dark:focus:bg-[#141925] focus:outline-none dark:border-slate-700/80 dark:bg-[#141925] dark:text-white"
              >
                <option value="">(未指定)</option>
                {Array.from(new Set([...vendorOptions, form.vendor].filter(Boolean))).map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Google Drive Receipt Upload */}
          <section className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-slate-800/90 dark:bg-[#141925]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <h3 className="text-xs font-semibold tracking-wider text-slate-600 uppercase dark:text-slate-300">
                  Drive 收據上傳
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 px-2 py-0.5 text-[11px] font-mono text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <FolderOpen className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                Wedding_Receipts/{monthKey}/
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-amber-400 bg-amber-50 py-3 text-sm font-semibold text-amber-700 transition active:scale-[0.98] disabled:opacity-60 dark:border-amber-500/50 dark:bg-amber-500/10 dark:text-amber-300"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  正在壓縮並上傳至 Google Drive...
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4" />
                  拍照或選擇收據上傳 (自動壓縮)
                </>
              )}
            </button>

            {uploadError && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                {uploadError}
              </p>
            )}

            {loadingReceipts ? (
              <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                讀取本月收據中...
              </div>
            ) : displayReceipts.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-[11px] text-slate-500">
                  {matchedReceipts.length > 0
                    ? `此 Job 相關收據 (${matchedReceipts.length})`
                    : `${monthKey} 資料夾收據 (最近 ${displayReceipts.length} 份)`}
                </p>
                {displayReceipts.map((file) => (
                  <a
                    key={file.id}
                    href={file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0d111a] dark:text-slate-200 dark:hover:border-slate-700"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span className="truncate">{file.name}</span>
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 dark:text-slate-500">此月份暫未有收據紀錄</p>
            )}
          </section>
        </div>

        {/* Sticky Footer */}
        <div className="safe-bottom border-t border-slate-100 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-[#10141e]">
          <button
            type="button"
            disabled={saving}
            onClick={handleSubmit}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-amber-500/20 transition active:scale-[0.98] disabled:opacity-60 dark:text-slate-950"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                正在同步至 Google Sheet...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                儲存變更 (不改動原有格式)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
