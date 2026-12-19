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

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('讀取檔案失敗'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Compresses large receipt photos client-side (max 1600px, JPEG 0.82)
 * so iPhone camera uploads finish quickly without hitting Apps Script payload limits.
 * Non-image files (e.g. PDF) are uploaded as-is.
 */
async function prepareReceiptPayload(
  file: File
): Promise<{ blob: Blob; fileName: string; mimeType: string }> {
  const isImage = file.type.startsWith('image/') && file.type !== 'image/svg+xml';
  if (!isImage || file.size <= 350 * 1024) {
    return {
      blob: file,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
    };
  }

  try {
    const imgUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('image decode failed'));
      el.src = imgUrl;
    });
    URL.revokeObjectURL(imgUrl);

    const maxDim = 1600;
    let { naturalWidth: w, naturalHeight: h } = img;
    if (w > maxDim || h > maxDim) {
      const scale = maxDim / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas unavailable');
    ctx.drawImage(img, 0, 0, w, h);

    const compressed = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.82)
    );
    if (!compressed) throw new Error('toBlob failed');

    const baseName = file.name.replace(/\.[^.]+$/, '');
    return {
      blob: compressed,
      fileName: `${baseName}.jpg`,
      mimeType: 'image/jpeg',
    };
  } catch {
    // Fallback to original file if browser cannot decode/compress (e.g. raw HEIC on unsupported browser)
    return {
      blob: file,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
    };
  }
}

export async function uploadReceiptToDrive(
  file: File,
  monthKey: string,
  prefix: string
): Promise<DriveReceiptFile> {
  const prepared = await prepareReceiptPayload(file);
  const base64Data = await blobToBase64(prepared.blob);
  const data = await postJson<{ ok: boolean; error?: string; file?: DriveReceiptFile }>({
    action: 'uploadReceipt',
    monthKey,
    prefix,
    fileName: prepared.fileName,
    mimeType: prepared.mimeType,
    base64Data,
  });
  if (!data.file) {
    throw new Error('上傳失敗：伺服器未回傳檔案資訊');
  }
  return data.file;
}
