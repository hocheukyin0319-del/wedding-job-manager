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
import { listReceiptsForMonth, uploadReceiptToDrive } from '../services/googleApi';
import { getCurrentMonthKey } from '../utils/format';

interface JobBottomSheetProps {
  job: WeddingJob;
  accessToken: string;
  vendorOptions: string[];
  onClose: () => void;
  onSave: (rowIndex: number, payload: JobUpdatePayload) => Promise<void>;
  onAuthError: () => void;
}

const CHECKBOX_FIELDS: Array<{
  key: keyof Pick<
    JobUpdatePayload,
    'retouch' | 'paid' | 'serverUploaded' | 'coldBackup' | 'rawDelete' | 'jpgBackup'
  >;
  label: string;
  sub: string;
  accent: string;
}> = [
  { key: 'retouch', label: 'Retouch', sub: '執相完成', accent: 'amber' },
  { key: 'paid', label: 'Paid', sub: '已收數', accent: 'emerald' },
  { key: 'serverUploaded', label: 'Server Uploaded', sub: '已上 Server', accent: 'sky' },
  { key: 'coldBackup', label: 'Cold Backup', sub: '冷備份', accent: 'indigo' },
  { key: 'rawDelete', label: 'Raw Delete', sub: '已刪 RAW', accent: 'rose' },
  { key: 'jpgBackup', label: 'JPG Backup', sub: 'JPG 備份', accent: 'teal' },
];

export const JobBottomSheet: React.FC<JobBottomSheetProps> = ({
  job,
  accessToken,
  vendorOptions,
  onClose,
  onSave,
  onAuthError,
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
        const files = await listReceiptsForMonth(accessToken, monthKey);
        if (active) setReceipts(files);
      } catch (err) {
        if ((err as Error).name === 'AuthExpiredError') {
          onAuthError();
        }
      } finally {
        if (active) setLoadingReceipts(false);
      }
    };
    loadReceipts();
    return () => {
      active = false;
    };
  }, [accessToken, monthKey, onAuthError]);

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
        const uploaded = await uploadReceiptToDrive(accessToken, file, monthKey, prefix);
        uploadedList.push(uploaded);
      }
      setReceipts((prev) => [...uploadedList, ...prev]);
    } catch (err) {
      if ((err as Error).name === 'AuthExpiredError') {
        onAuthError();
      } else {
        setUploadError((err as Error).message || '上傳失敗');
      }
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="animate-slide-up flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl border-t border-slate-800 bg-[#10141e] shadow-2xl">
        {/* Handle + Header */}
        <div className="flex flex-col items-center px-5 pt-3 pb-3 border-b border-slate-800/80">
          <div className="mb-3 h-1.5 w-11 rounded-full bg-slate-700" />
          <div className="flex w-full items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-lg font-bold text-white">{job.name || '(未命名)'}</h2>
                <span className="shrink-0 rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-400">
                  Row {job.rowIndex}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {job.date ? `${job.date.iso} (${job.date.weekday})` : job.dateRaw || '未設日期'}
                {form.vendor ? ` · ${form.vendor}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800/90 text-slate-300 active:scale-95"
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
            <h3 className="mb-2.5 text-xs font-semibold tracking-wider text-slate-400 uppercase">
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
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-100'
                        : 'border-slate-800 bg-[#151a27] text-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{field.label}</div>
                      <div
                        className={`text-[11px] ${
                          checked ? 'text-emerald-300/90' : 'text-slate-500'
                        }`}
                      >
                        {field.sub}
                      </div>
                    </div>
                    <div
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition ${
                        checked
                          ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                          : 'border-slate-600 bg-slate-900/60'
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
          <section className="rounded-2xl border border-slate-800/90 bg-[#141925] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold tracking-wider text-amber-400 uppercase">
                OT / Taxi 快速輸入
              </h3>
              <span className="text-[11px] text-slate-500">自動寫入 Note</span>
            </div>

            {/* OT Quick Row */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-medium text-slate-400">OT</span>
                {[200, 400, 600, 800].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleQuickAddOt(amt)}
                    className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 active:scale-95"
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
                  className="flex-1 rounded-xl border border-slate-700/80 bg-[#0d111a] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleQuickAddOt()}
                  className="flex items-center gap-1 rounded-xl bg-amber-500/20 px-3.5 py-2 text-xs font-semibold text-amber-300 border border-amber-500/40 active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5" />
                  加 OT
                </button>
              </div>
            </div>

            {/* Taxi Quick Row */}
            <div className="space-y-2 pt-1 border-t border-slate-800/80">
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={taxiInput}
                  onChange={(e) => setTaxiInput(e.target.value)}
                  placeholder="Taxi 金額 (例: 250 或 200+180)"
                  className="flex-1 rounded-xl border border-slate-700/80 bg-[#0d111a] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setTaxiPaid((v) => !v)}
                  className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                    taxiPaid
                      ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                      : 'border-slate-700 bg-[#0d111a] text-slate-400'
                  }`}
                >
                  已收
                </button>
                <button
                  type="button"
                  onClick={handleQuickAddTaxi}
                  className="flex items-center gap-1 rounded-xl bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-300 border border-sky-500/40 active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Taxi
                </button>
              </div>
            </div>

            {/* Raw Note Textarea */}
            <div>
              <label className="mb-1 block text-xs text-slate-400">Note (完整備註)</label>
              <textarea
                rows={3}
                value={form.note}
                onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
                placeholder="例如：OT 200&#10;Taxi 300 + 337 已收"
                className="w-full rounded-xl border border-slate-700/80 bg-[#0d111a] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </section>

          {/* Balance & Vendor */}
          <section className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">
                Balance (金額)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={form.balance}
                onChange={(e) => setForm((prev) => ({ ...prev, balance: e.target.value }))}
                placeholder="3500"
                className="w-full rounded-xl border border-slate-700/80 bg-[#141925] px-3 py-2.5 text-sm font-semibold text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">Vendor</label>
              <select
                value={form.vendor}
                onChange={(e) => setForm((prev) => ({ ...prev, vendor: e.target.value }))}
                className="w-full rounded-xl border border-slate-700/80 bg-[#141925] px-3 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none"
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
          <section className="rounded-2xl border border-slate-800/90 bg-[#141925] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-amber-400" />
                <h3 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
                  Drive 收據上傳
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-0.5 text-[11px] font-mono text-slate-300">
                <FolderOpen className="h-3 w-3 text-amber-400" />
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
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-amber-500/50 bg-amber-500/10 py-3 text-sm font-semibold text-amber-300 transition active:scale-[0.98] disabled:opacity-60"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  正在上傳至 Google Drive...
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4" />
                  拍照或選擇收據上傳 (JPG / PNG / PDF)
                </>
              )}
            </button>

            {uploadError && (
              <p className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
                {uploadError}
              </p>
            )}

            {loadingReceipts ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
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
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0d111a] px-3 py-2 text-xs text-slate-200 hover:border-slate-700"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span className="truncate">{file.name}</span>
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">此月份暫未有收據紀錄</p>
            )}
          </section>
        </div>

        {/* Sticky Footer */}
        <div className="safe-bottom border-t border-slate-800 bg-[#10141e] px-5 py-3.5">
          <button
            type="button"
            disabled={saving}
            onClick={handleSubmit}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition active:scale-[0.98] disabled:opacity-60"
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
