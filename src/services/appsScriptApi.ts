import { APPS_SCRIPT_URL } from '../config';
import type {
  CalendarEventItem,
  DriveReceiptFile,
  JobUpdatePayload,
  WeddingJob,
} from '../types';
import { parseCurrency, parseSheetDate } from '../utils/format';

interface RawSheetJob {
  rowIndex: number;
  name: string;
  dateRaw: string;
  retouch: boolean;
  paid: boolean;
  serverUploaded: boolean;
  note: string;
  weddingDate: string;
  coldBackup: boolean;
  rawDelete: boolean;
  card: string;
  folder: string;
  jpgBackup: boolean;
  balance: string;
  claim: string;
  vendor: string;
}

interface GetAllResponse {
  ok: boolean;
  error?: string;
  jobs?: RawSheetJob[];
  nextEmptyRow?: number;
  calendarSummary?: string;
  calendarEvents?: CalendarEventItem[];
}

async function getJson<T extends { ok?: boolean; error?: string }>(
  params: Record<string, string>
): Promise<T> {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${APPS_SCRIPT_URL}?${qs}`, {
    method: 'GET',
    redirect: 'follow',
  });
  if (!res.ok) {
    throw new Error(`伺服器回應錯誤 (HTTP ${res.status})`);
  }
  const data = (await res.json()) as T;
  if (data.ok === false) {
    throw new Error(data.error || '讀取資料失敗');
  }
  return data;
}

async function postJson<T extends { ok?: boolean; error?: string }>(
  body: Record<string, unknown>
): Promise<T> {
  // Use text/plain to avoid CORS preflight OPTIONS (Apps Script Web App requirement)
  const res = await fetch(APPS_SCRIPT_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`伺服器回應錯誤 (HTTP ${res.status})`);
  }
  const data = (await res.json()) as T;
  if (data.ok === false) {
    throw new Error(data.error || '寫入資料失敗');
  }
  return data;
}

export async function fetchAllData(): Promise<{
  jobs: WeddingJob[];
  nextEmptyRow: number;
  calendarSummary: string;
  calendarEvents: CalendarEventItem[];
}> {
  const data = await getJson<GetAllResponse>({ action: 'getAll' });

  const jobs: WeddingJob[] = (data.jobs || []).map((raw) => ({
    ...raw,
    date: parseSheetDate(raw.dateRaw),
    balanceNum: parseCurrency(raw.balance),
  }));

  return {
    jobs,
    nextEmptyRow: data.nextEmptyRow || jobs.length + 2,
    calendarSummary: data.calendarSummary || 'CheukYin Ho',
    calendarEvents: data.calendarEvents || [],
  };
}

export async function updateSheetJob(rowIndex: number, payload: JobUpdatePayload): Promise<void> {
  await postJson({
    action: 'updateJob',
    rowIndex,
    ...payload,
  });
}

export async function addJobSync(payload: {
  name: string;
  dateIso: string;
  vendor: string;
  balance: string;
  note: string;
  calendarTitle: string;
  colorId: string;
  skipCalendar?: boolean;
}): Promise<void> {
  await postJson({
    action: 'addJobSync',
    ...payload,
  });
}

export async function addCalendarOnly(payload: {
  summary: string;
  dateIso: string;
  isAllDay: boolean;
  startTime: string;
  endTime: string;
  location: string;
  description: string;
  colorId: string;
}): Promise<void> {
  await postJson({
    action: 'addCalendarOnly',
    ...payload,
  });
}

export async function listReceiptsForMonth(monthKey: string): Promise<DriveReceiptFile[]> {
  const data = await getJson<{ ok: boolean; error?: string; files?: DriveReceiptFile[] }>({
    action: 'listReceipts',
    monthKey,
  });
  return data.files || [];
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('讀取檔案失敗'));
    reader.readAsDataURL(file);
  });
}

export async function uploadReceiptToDrive(
  file: File,
  monthKey: string,
  prefix: string
): Promise<DriveReceiptFile> {
  const base64Data = await fileToBase64(file);
  const data = await postJson<{ ok: boolean; error?: string; file?: DriveReceiptFile }>({
    action: 'uploadReceipt',
    monthKey,
    prefix,
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    base64Data,
  });
  if (!data.file) {
    throw new Error('上傳失敗：伺服器未回傳檔案資訊');
  }
  return data.file;
}
