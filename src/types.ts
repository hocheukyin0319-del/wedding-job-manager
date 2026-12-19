export interface ParsedDate {
  iso: string; // YYYY-MM-DD
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  monthKey: string; // YYYY-MM
  weekday: string; // 週日..週六
  weekdayShort: string; // Sun..Sat
  timestamp: number;
}

export interface WeddingJob {
  rowIndex: number; // 1-based Google Sheet row number (row 2 is first data row)
  name: string; // Col A
  dateRaw: string; // Col B
  date: ParsedDate | null;
  retouch: boolean; // Col C
  paid: boolean; // Col D
  serverUploaded: boolean; // Col E
  note: string; // Col F
  weddingDate: string; // Col G
  coldBackup: boolean; // Col H
  rawDelete: boolean; // Col I
  card: string; // Col J
  folder: string; // Col K
  jpgBackup: boolean; // Col L
  balance: string; // Col M
  balanceNum: number;
  claim: string; // Col N
  vendor: string; // Col O
}

export interface JobUpdatePayload {
  retouch: boolean;
  paid: boolean;
  serverUploaded: boolean;
  coldBackup: boolean;
  rawDelete: boolean;
  jpgBackup: boolean;
  note: string;
  balance: string;
  claim: string;
  vendor: string;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  startDate: string; // YYYY-MM-DD
  endDate?: string;
  isAllDay: boolean;
  colorId?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
}

export interface DriveReceiptFile {
  id: string;
  name: string;
  webViewLink?: string;
  thumbnailLink?: string;
  createdTime?: string;
  mimeType?: string;
}

export type ActiveTab = 'jobs' | 'add' | 'stats';

export interface AddPrefill {
  date?: string;
  vendor?: string;
  calendarTitle?: string;
  mode?: 'sync' | 'calendar-only';
}
