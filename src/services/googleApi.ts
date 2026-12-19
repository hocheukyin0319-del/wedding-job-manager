import {
  DRIVE_ROOT_FOLDER_NAME,
  GOOGLE_SHEET_ID,
  SHEET_TAB,
  TARGET_CALENDAR_NAME,
} from '../config';
import type {
  CalendarEventItem,
  DriveReceiptFile,
  JobUpdatePayload,
  WeddingJob,
} from '../types';
import { addOneDay, isoToSheetDate, parseCurrency, parseSheetDate } from '../utils/format';

export class AuthExpiredError extends Error {
  constructor() {
    super('Google 登入憑證已過期，請重新登入');
    this.name = 'AuthExpiredError';
  }
}

async function apiFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    throw new AuthExpiredError();
  }
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message || detail;
    } catch {
      // ignore json parse error
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

function toBool(val?: string): boolean {
  return String(val ?? '').trim().toUpperCase() === 'TRUE';
}

/**
 * Reads all rows from '2026-2027'!A1:O500 (never touches _CalSnapshot or formatting).
 */
export async function fetchSheetJobs(
  accessToken: string
): Promise<{ jobs: WeddingJob[]; nextEmptyRow: number }> {
  const range = encodeURIComponent(`'${SHEET_TAB}'!A1:O500`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${GOOGLE_SHEET_ID}/values/${range}?valueRenderOption=FORMATTED_VALUE`;

  const data = await apiFetch<{ values?: string[][] }>(url, accessToken);
  const rows = data.values || [];

  const jobs: WeddingJob[] = [];
  let lastPopulatedRow = 1; // Row 1 is header

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i] || [];
    const name = (row[0] || '').trim();
    const dateRaw = (row[1] || '').trim();

    const hasAnyContent = row.some((cell) => String(cell ?? '').trim() !== '');
    if (hasAnyContent) {
      lastPopulatedRow = i + 1;
    }

    if (!name && !dateRaw) continue;

    const balance = (row[12] || '').trim();
    jobs.push({
      rowIndex: i + 1,
      name,
      dateRaw,
      date: parseSheetDate(dateRaw),
      retouch: toBool(row[2]),
      paid: toBool(row[3]),
      serverUploaded: toBool(row[4]),
      note: row[5] || '',
      weddingDate: row[6] || '',
      coldBackup: toBool(row[7]),
      rawDelete: toBool(row[8]),
      card: row[9] || '',
      folder: row[10] || '',
      jpgBackup: toBool(row[11]),
      balance,
      balanceNum: parseCurrency(balance),
      claim: row[13] || '',
      vendor: (row[14] || '').trim(),
    });
  }

  return { jobs, nextEmptyRow: lastPopulatedRow + 1 };
}

/**
 * Updates ONLY the editable value cells of an existing job row.
 * Uses values.batchUpdate (USER_ENTERED) so existing formatting, checkboxes,
 * dropdowns, and _CalSnapshot are NEVER modified.
 */
export async function updateSheetJob(
  accessToken: string,
  rowIndex: number,
  payload: JobUpdatePayload
): Promise<void> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${GOOGLE_SHEET_ID}/values:batchUpdate`;

  const body = {
    valueInputOption: 'USER_ENTERED',
    data: [
      {
        range: `'${SHEET_TAB}'!C${rowIndex}:F${rowIndex}`,
        values: [[payload.retouch, payload.paid, payload.serverUploaded, payload.note]],
      },
      {
        range: `'${SHEET_TAB}'!H${rowIndex}:I${rowIndex}`,
        values: [[payload.coldBackup, payload.rawDelete]],
      },
      {
        range: `'${SHEET_TAB}'!L${rowIndex}:O${rowIndex}`,
        values: [[payload.jpgBackup, payload.balance, payload.claim, payload.vendor]],
      },
    ],
  };

  await apiFetch(url, accessToken, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/**
 * Adds a new job row at the next empty row in '2026-2027' using values.batchUpdate.
 * Leaves untouched columns blank and never modifies sheet formatting or validation.
 */
export async function appendSheetJob(
  accessToken: string,
  targetRow: number,
  job: {
    name: string;
    dateIso: string;
    balance: string;
    vendor: string;
    note: string;
  }
): Promise<void> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${GOOGLE_SHEET_ID}/values:batchUpdate`;

  const body = {
    valueInputOption: 'USER_ENTERED',
    data: [
      {
        range: `'${SHEET_TAB}'!A${targetRow}:F${targetRow}`,
        values: [[job.name, isoToSheetDate(job.dateIso), false, false, false, job.note]],
      },
      {
        range: `'${SHEET_TAB}'!H${targetRow}:I${targetRow}`,
        values: [[false, false]],
      },
      {
        range: `'${SHEET_TAB}'!L${targetRow}:M${targetRow}`,
        values: [[false, job.balance]],
      },
      {
        range: `'${SHEET_TAB}'!O${targetRow}`,
        values: [[job.vendor]],
      },
    ],
  };

  await apiFetch(url, accessToken, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/**
 * Resolves the target Google Calendar ID matching TARGET_CALENDAR_NAME ("CheukYin Ho"),
 * falling back to the user's primary calendar.
 */
export async function resolveCalendarId(
  accessToken: string
): Promise<{ id: string; summary: string }> {
  const url = 'https://www.googleapis.com/calendar/v3/users/me/calendarList';
  const data = await apiFetch<{
    items?: Array<{
      id: string;
      summary?: string;
      summaryOverride?: string;
      primary?: boolean;
    }>;
  }>(url, accessToken);

  const items = data.items || [];
  const exact = items.find(
    (c) =>
      c.summary?.toLowerCase() === TARGET_CALENDAR_NAME.toLowerCase() ||
      c.summaryOverride?.toLowerCase() === TARGET_CALENDAR_NAME.toLowerCase()
  );
  if (exact) {
    return { id: exact.id, summary: exact.summaryOverride || exact.summary || TARGET_CALENDAR_NAME };
  }

  const primary = items.find((c) => c.primary);
  if (primary) {
    return { id: primary.id, summary: primary.summaryOverride || primary.summary || 'primary' };
  }

  return { id: 'primary', summary: TARGET_CALENDAR_NAME };
}

/**
 * Fetches calendar events for a date range (e.g., 2026-08-01 to 2028-01-01).
 */
export async function fetchCalendarEvents(
  accessToken: string,
  calendarId: string,
  timeMinIso = '2026-08-01T00:00:00+08:00',
  timeMaxIso = '2028-01-01T00:00:00+08:00'
): Promise<CalendarEventItem[]> {
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: timeMinIso,
    timeMax: timeMaxIso,
    maxResults: '500',
  });
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
    calendarId
  )}/events?${params.toString()}`;

  const data = await apiFetch<{
    items?: Array<{
      id: string;
      summary?: string;
      start?: { date?: string; dateTime?: string };
      end?: { date?: string; dateTime?: string };
      colorId?: string;
      description?: string;
      location?: string;
      htmlLink?: string;
      status?: string;
    }>;
  }>(url, accessToken);

  return (data.items || [])
    .filter((item) => item.status !== 'cancelled')
    .map((item) => {
      const isAllDay = Boolean(item.start?.date);
      const startDate = item.start?.date || (item.start?.dateTime || '').slice(0, 10);
      const endDate = item.end?.date || (item.end?.dateTime || '').slice(0, 10);
      return {
        id: item.id,
        summary: item.summary || '(無標題)',
        startDate,
        endDate,
        isAllDay,
        colorId: item.colorId,
        description: item.description,
        location: item.location,
        htmlLink: item.htmlLink,
      };
    });
}

/**
 * Creates a Google Calendar event (all-day or timed) in the resolved calendar.
 */
export async function createCalendarEvent(
  accessToken: string,
  calendarId: string,
  event: {
    summary: string;
    dateIso: string;
    isAllDay: boolean;
    startTime?: string; // HH:mm
    endTime?: string; // HH:mm
    description?: string;
    location?: string;
    colorId?: string;
  }
): Promise<CalendarEventItem> {
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
    calendarId
  )}/events`;

  const payload: Record<string, unknown> = {
    summary: event.summary,
    description: event.description || undefined,
    location: event.location || undefined,
    colorId: event.colorId || undefined,
  };

  if (event.isAllDay) {
    payload.start = { date: event.dateIso };
    payload.end = { date: addOneDay(event.dateIso) };
    payload.transparency = 'transparent';
  } else {
    const startT = event.startTime || '09:00';
    const endT = event.endTime || '18:00';
    payload.start = {
      dateTime: `${event.dateIso}T${startT}:00+08:00`,
      timeZone: 'Asia/Hong_Kong',
    };
    payload.end = {
      dateTime: `${event.dateIso}T${endT}:00+08:00`,
      timeZone: 'Asia/Hong_Kong',
    };
  }

  const created = await apiFetch<{
    id: string;
    summary?: string;
    start?: { date?: string; dateTime?: string };
    end?: { date?: string; dateTime?: string };
    colorId?: string;
    description?: string;
    location?: string;
    htmlLink?: string;
  }>(url, accessToken, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return {
    id: created.id,
    summary: created.summary || event.summary,
    startDate: created.start?.date || (created.start?.dateTime || event.dateIso).slice(0, 10),
    endDate: created.end?.date || created.end?.dateTime?.slice(0, 10),
    isAllDay: Boolean(created.start?.date),
    colorId: created.colorId,
    description: created.description,
    location: created.location,
    htmlLink: created.htmlLink,
  };
}

/**
 * Finds or creates a Drive folder by name (optionally inside a parentId).
 */
async function findOrCreateDriveFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<string> {
  const escaped = folderName.replace(/'/g, "\\'");
  const parentClause = parentId ? ` and '${parentId}' in parents` : '';
  const q = `name='${escaped}' and mimeType='application/vnd.google-apps.folder' and trashed=false${parentClause}`;

  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&fields=files(id,name)&pageSize=5`;

  const found = await apiFetch<{ files?: Array<{ id: string; name: string }> }>(
    searchUrl,
    accessToken
  );

  if (found.files && found.files.length > 0) {
    return found.files[0].id;
  }

  const createUrl = 'https://www.googleapis.com/drive/v3/files?fields=id,name';
  const meta: Record<string, unknown> = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    meta.parents = [parentId];
  }

  const created = await apiFetch<{ id: string }>(createUrl, accessToken, {
    method: 'POST',
    body: JSON.stringify(meta),
  });

  return created.id;
}

/**
 * Ensures Wedding_Receipts/YYYY-MM/ exists in Google Drive and returns the subfolder ID.
 */
export async function ensureReceiptMonthFolder(
  accessToken: string,
  monthKey: string
): Promise<string> {
  const rootId = await findOrCreateDriveFolder(accessToken, DRIVE_ROOT_FOLDER_NAME);
  return findOrCreateDriveFolder(accessToken, monthKey, rootId);
}

/**
 * Uploads a receipt file into Wedding_Receipts/YYYY-MM/ via Google Drive multipart upload.
 */
export async function uploadReceiptToDrive(
  accessToken: string,
  file: File,
  monthKey: string,
  filenamePrefix: string
): Promise<DriveReceiptFile> {
  const folderId = await ensureReceiptMonthFolder(accessToken, monthKey);
  const safePrefix = filenamePrefix.replace(/[\\/:*?"<>|]/g, '_').trim();
  const targetName = safePrefix ? `${safePrefix}_${file.name}` : file.name;

  const metadata = {
    name: targetName,
    parents: [folderId],
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', file);

  const url =
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,thumbnailLink,createdTime,mimeType';

  return apiFetch<DriveReceiptFile>(url, accessToken, {
    method: 'POST',
    body: form,
  });
}

/**
 * Lists receipts inside Wedding_Receipts/YYYY-MM/ (returns [] if folder doesn't exist yet).
 */
export async function listReceiptsForMonth(
  accessToken: string,
  monthKey: string
): Promise<DriveReceiptFile[]> {
  const rootQ = `name='${DRIVE_ROOT_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
  const rootRes = await apiFetch<{ files?: Array<{ id: string }> }>(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(rootQ)}&fields=files(id)&pageSize=5`,
    accessToken
  );
  const rootId = rootRes.files?.[0]?.id;
  if (!rootId) return [];

  const monthQ = `name='${monthKey}' and mimeType='application/vnd.google-apps.folder' and '${rootId}' in parents and trashed=false`;
  const monthRes = await apiFetch<{ files?: Array<{ id: string }> }>(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(monthQ)}&fields=files(id)&pageSize=5`,
    accessToken
  );
  const monthId = monthRes.files?.[0]?.id;
  if (!monthId) return [];

  const filesQ = `'${monthId}' in parents and trashed=false`;
  const filesRes = await apiFetch<{ files?: DriveReceiptFile[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      filesQ
    )}&orderBy=createdTime desc&fields=files(id,name,webViewLink,thumbnailLink,createdTime,mimeType)&pageSize=50`,
    accessToken
  );
  return filesRes.files || [];
}
