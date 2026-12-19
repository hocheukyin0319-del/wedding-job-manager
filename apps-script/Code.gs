/**
 * Wedding Job Manager — Zero-Login Google Apps Script Backend
 *
 * 部署方式：
 * 1. 在 Google Sheet 開啟「擴充功能」→「Apps Script」
 * 2. 貼上本檔案全部程式碼並儲存
 * 3. 點擊右上角「部署」→「新增部署作業」→ 類型選「網頁應用程式」
 *    - 執行身分：我 (hocheukyin0319@gmail.com)
 *    - 誰可以存取：所有人
 * 4. 首次部署完成授權後，複製「網頁應用程式網址」(https://script.google.com/macros/s/.../exec)
 *
 * 安全規則：
 * - 絕不讀取或修改 _CalSnapshot
 * - 絕不改動任何儲存格格式、checkbox 或 dropdown 規則，僅寫入儲存格數值
 */

const SHEET_ID = '10I6xHswwtwO1i1kt8GjELg_j_SNMILpOHJlnLHuM7dE';
const SHEET_TAB = '2026-2027';
const TARGET_CALENDAR_NAME = 'CheukYin Ho';
const DRIVE_ROOT_FOLDER = 'Wedding_Receipts';

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function getTargetSheet() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(SHEET_TAB);
  if (!sheet) {
    throw new Error('找不到工作表分頁：' + SHEET_TAB);
  }
  return sheet;
}

function getTargetCalendar() {
  const byName = CalendarApp.getCalendarsByName(TARGET_CALENDAR_NAME);
  if (byName && byName.length > 0) {
    return byName[0];
  }
  return CalendarApp.getDefaultCalendar();
}

function formatDateYMD(dateObj) {
  const tz = Session.getScriptTimeZone() || 'Asia/Hong_Kong';
  return Utilities.formatDate(dateObj, tz, 'yyyy-MM-dd');
}

function parseIsoToLocalDate(iso) {
  const parts = String(iso).split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function toBool(val) {
  if (val === true) return true;
  return String(val || '').trim().toUpperCase() === 'TRUE';
}

function handleGetAllData() {
  const sheet = getTargetSheet();
  const lastRow = Math.max(sheet.getLastRow(), 1);
  const displayValues = sheet.getRange(1, 1, Math.min(lastRow, 500), 15).getDisplayValues();
  const rawValues = sheet.getRange(1, 1, Math.min(lastRow, 500), 15).getValues();

  const jobs = [];
  let lastPopulatedRow = 1;

  for (let i = 1; i < displayValues.length; i++) {
    const dRow = displayValues[i];
    const rRow = rawValues[i];
    const hasContent = dRow.some(function (c) {
      return String(c || '').trim() !== '';
    });
    if (hasContent) {
      lastPopulatedRow = i + 1;
    }

    const name = String(dRow[0] || '').trim();
    const dateRaw = String(dRow[1] || '').trim();
    if (!name && !dateRaw) continue;

    jobs.push({
      rowIndex: i + 1,
      name: name,
      dateRaw: dateRaw,
      retouch: toBool(rRow[2]),
      paid: toBool(rRow[3]),
      serverUploaded: toBool(rRow[4]),
      note: String(dRow[5] || ''),
      weddingDate: String(dRow[6] || ''),
      coldBackup: toBool(rRow[7]),
      rawDelete: toBool(rRow[8]),
      card: String(dRow[9] || ''),
      folder: String(dRow[10] || ''),
      jpgBackup: toBool(rRow[11]),
      balance: String(dRow[12] || '').trim(),
      claim: String(dRow[13] || '').trim(),
      vendor: String(dRow[14] || '').trim(),
    });
  }

  const cal = getTargetCalendar();
  const calStart = new Date(2026, 7, 1); // 2026-08-01
  const calEnd = new Date(2028, 0, 1); // 2028-01-01
  const calEvents = cal.getEvents(calStart, calEnd).map(function (ev) {
    const isAllDay = ev.isAllDayEvent();
    const startDate = isAllDay
      ? formatDateYMD(ev.getAllDayStartDate())
      : formatDateYMD(ev.getStartTime());
    const endDate = isAllDay
      ? formatDateYMD(ev.getAllDayEndDate())
      : formatDateYMD(ev.getEndTime());
    return {
      id: ev.getId(),
      summary: ev.getTitle() || '(無標題)',
      startDate: startDate,
      endDate: endDate,
      isAllDay: isAllDay,
      colorId: ev.getColor() || '',
      description: ev.getDescription() || '',
      location: ev.getLocation() || '',
    };
  });

  return {
    ok: true,
    jobs: jobs,
    nextEmptyRow: lastPopulatedRow + 1,
    calendarSummary: cal.getName() || TARGET_CALENDAR_NAME,
    calendarEvents: calEvents,
  };
}

function handleUpdateJob(payload) {
  const rowIndex = Number(payload.rowIndex);
  if (!rowIndex || rowIndex < 2) {
    throw new Error('無效的列數 rowIndex');
  }
  const sheet = getTargetSheet();

  // Only update cell values — preserves existing checkboxes, dropdowns, and formatting
  sheet.getRange(rowIndex, 3, 1, 4).setValues([
    [
      Boolean(payload.retouch),
      Boolean(payload.paid),
      Boolean(payload.serverUploaded),
      String(payload.note || ''),
    ],
  ]);
  sheet
    .getRange(rowIndex, 8, 1, 2)
    .setValues([[Boolean(payload.coldBackup), Boolean(payload.rawDelete)]]);
  const balRaw = String(payload.balance || '').trim();
  const balVal = balRaw !== '' && !isNaN(Number(balRaw)) ? Number(balRaw) : balRaw;

  sheet.getRange(rowIndex, 12, 1, 4).setValues([
    [
      Boolean(payload.jpgBackup),
      balVal,
      String(payload.claim || ''),
      String(payload.vendor || ''),
    ],
  ]);

  return { ok: true, rowIndex: rowIndex };
}

function handleAddJobSync(payload) {
  const sheet = getTargetSheet();
  const lastRow = Math.max(sheet.getLastRow(), 1);
  const colAB = sheet.getRange(1, 1, lastRow, 2).getDisplayValues();
  let lastPopulatedRow = 1;
  for (let i = 1; i < colAB.length; i++) {
    if (String(colAB[i][0] || '').trim() !== '' || String(colAB[i][1] || '').trim() !== '') {
      lastPopulatedRow = i + 1;
    }
  }
  const targetRow = lastPopulatedRow + 1;

  const dateIso = String(payload.dateIso || '');
  const parts = dateIso.split('-').map(Number);
  const sheetDateStr =
    parts.length === 3 ? parts[0] + '/' + parts[1] + '/' + parts[2] : dateIso;

  const balRaw = String(payload.balance || '').trim();
  const balVal = balRaw !== '' && !isNaN(Number(balRaw)) ? Number(balRaw) : balRaw;

  sheet.getRange(targetRow, 1, 1, 6).setValues([
    [
      String(payload.name || '').trim(),
      sheetDateStr,
      false,
      false,
      false,
      String(payload.note || '').trim(),
    ],
  ]);
  sheet.getRange(targetRow, 8, 1, 2).setValues([[false, false]]);
  sheet.getRange(targetRow, 12, 1, 2).setValues([[false, balVal]]);
  sheet.getRange(targetRow, 15).setValue(String(payload.vendor || '').trim());

  // Render the 6 boolean cells as real Google Sheets tickboxes (not TRUE/FALSE text)
  sheet.getRange(targetRow, 3, 1, 3).insertCheckboxes();
  sheet.getRange(targetRow, 8, 1, 2).insertCheckboxes();
  sheet.getRange(targetRow, 12, 1, 1).insertCheckboxes();

  let createdEventId = null;
  if (!payload.skipCalendar) {
    const cal = getTargetCalendar();
    const evDate = parseIsoToLocalDate(dateIso);
    const desc = [payload.name, payload.vendor, payload.note].filter(Boolean).join('\n');
    const ev = cal.createAllDayEvent(String(payload.calendarTitle || payload.name), evDate, {
      description: desc,
    });
    if (payload.colorId) {
      try {
        ev.setColor(String(payload.colorId));
      } catch (e) {
        // ignore unsupported colorId
      }
    }
    createdEventId = ev.getId();
  }

  return { ok: true, rowIndex: targetRow, eventId: createdEventId };
}

function handleAddCalendarOnly(payload) {
  const cal = getTargetCalendar();
  const dateIso = String(payload.dateIso || '');
  const summary = String(payload.summary || '').trim();
  const options = {};
  if (payload.description) options.description = String(payload.description);
  if (payload.location) options.location = String(payload.location);

  let ev;
  if (payload.isAllDay) {
    ev = cal.createAllDayEvent(summary, parseIsoToLocalDate(dateIso), options);
  } else {
    const parts = dateIso.split('-').map(Number);
    const sParts = String(payload.startTime || '10:00').split(':').map(Number);
    const eParts = String(payload.endTime || '18:00').split(':').map(Number);
    const startDt = new Date(parts[0], parts[1] - 1, parts[2], sParts[0], sParts[1] || 0);
    const endDt = new Date(parts[0], parts[1] - 1, parts[2], eParts[0], eParts[1] || 0);
    ev = cal.createEvent(summary, startDt, endDt, options);
  }

  if (payload.colorId) {
    try {
      ev.setColor(String(payload.colorId));
    } catch (e) {
      // ignore unsupported colorId
    }
  }

  return { ok: true, eventId: ev.getId() };
}

function getOrCreateFolder(parent, name) {
  const it = parent.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parent.createFolder(name);
}

function findFolder(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : null;
}

function handleListReceipts(monthKey) {
  const root = findFolder(DriveApp.getRootFolder(), DRIVE_ROOT_FOLDER);
  if (!root) return { ok: true, files: [] };
  const monthFolder = findFolder(root, monthKey);
  if (!monthFolder) return { ok: true, files: [] };

  const files = [];
  const it = monthFolder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    files.push({
      id: f.getId(),
      name: f.getName(),
      webViewLink: f.getUrl(),
      createdTime: f.getDateCreated().toISOString(),
      mimeType: f.getMimeType(),
    });
  }
  files.sort(function (a, b) {
    return b.createdTime.localeCompare(a.createdTime);
  });
  return { ok: true, files: files.slice(0, 50) };
}

function handleUploadReceipt(payload) {
  const monthKey = String(payload.monthKey || '');
  const root = getOrCreateFolder(DriveApp.getRootFolder(), DRIVE_ROOT_FOLDER);
  const monthFolder = getOrCreateFolder(root, monthKey);

  const safePrefix = String(payload.prefix || '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim();
  const rawName = String(payload.fileName || 'receipt.jpg');
  const targetName = safePrefix ? safePrefix + '_' + rawName : rawName;
  const mimeType = String(payload.mimeType || 'image/jpeg');
  const bytes = Utilities.base64Decode(String(payload.base64Data || ''));
  const blob = Utilities.newBlob(bytes, mimeType, targetName);
  const file = monthFolder.createFile(blob);

  return {
    ok: true,
    file: {
      id: file.getId(),
      name: file.getName(),
      webViewLink: file.getUrl(),
      createdTime: file.getDateCreated().toISOString(),
      mimeType: file.getMimeType(),
    },
  };
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'getAll';
    if (action === 'getAll') {
      return jsonResponse(handleGetAllData());
    }
    if (action === 'listReceipts') {
      const monthKey = (e && e.parameter && e.parameter.monthKey) || '';
      return jsonResponse(handleListReceipts(monthKey));
    }
    if (action === 'ping') {
      return jsonResponse({ ok: true, service: 'wedding-job-manager' });
    }
    return jsonResponse({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = body.action;

    if (action === 'updateJob') {
      return jsonResponse(handleUpdateJob(body));
    }
    if (action === 'addJobSync') {
      return jsonResponse(handleAddJobSync(body));
    }
    if (action === 'addCalendarOnly') {
      return jsonResponse(handleAddCalendarOnly(body));
    }
    if (action === 'uploadReceipt') {
      return jsonResponse(handleUploadReceipt(body));
    }

    return jsonResponse({ ok: false, error: 'Unknown POST action: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
