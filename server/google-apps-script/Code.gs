/**
 * PULSE – Smart Expense Tracker (RSR Technologies)
 * Google Apps Script Webhook for automatic PostgreSQL -> Google Sheets mirror.
 *
 * Setup:
 * 1. Create a Google Sheet and open Extensions -> Apps Script.
 * 2. Paste this entire file into Code.gs and save.
 * 3. Optional security: in Project Settings -> Script Properties, add
 *    SYNC_SECRET = <same random string as server GOOGLE_SHEETS_SECRET>.
 * 4. Click Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Copy the Web app URL into server/.env as GOOGLE_SHEETS_WEBHOOK_URL.
 */

var SHEET_NAME = 'Expenses';
var HEADERS = [
  'id',
  'project',
  'amount',
  'date',
  'paymentType',
  'category',
  'description',
  'paidBy',
  'paidFor',
  'addedBy',
  'receipt',
  'createdAt',
  'updatedAt',
];

function getOrCreateSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function toRow_(expense) {
  return [
    String(expense.id || ''),
    String(expense.project || ''),
    Number(expense.amount || 0),
    String(expense.date || ''),
    String(expense.paymentType || ''),
    String(expense.category || ''),
    String(expense.description || ''),
    String(expense.paidBy || ''),
    String(expense.paidFor || ''),
    String(expense.addedBy || ''),
    String(expense.receipt || ''),
    String(expense.createdAt || ''),
    String(expense.updatedAt || ''),
  ];
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var expectedSecret = PropertiesService.getScriptProperties().getProperty('SYNC_SECRET');
    if (expectedSecret && payload.secret !== expectedSecret) {
      return jsonOut_({ ok: false, error: 'Unauthorized webhook secret.' });
    }

    var sheet = getOrCreateSheet_();
    var action = String(payload.action || '');

    if (action === 'upsert' && payload.expense) {
      var targetId = String(payload.expense.id);
      var rowValues = toRow_(payload.expense);
      var lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
        for (var i = 0; i < ids.length; i++) {
          if (String(ids[i][0]) === targetId) {
            sheet.getRange(i + 2, 1, 1, HEADERS.length).setValues([rowValues]);
            return jsonOut_({ ok: true, action: 'updated', id: targetId });
          }
        }
      }
      sheet.appendRow(rowValues);
      return jsonOut_({ ok: true, action: 'inserted', id: targetId });
    }

    if (action === 'delete' && payload.id) {
      var delId = String(payload.id);
      var rowCount = sheet.getLastRow();
      if (rowCount > 1) {
        var colIds = sheet.getRange(2, 1, rowCount - 1, 1).getValues();
        for (var j = colIds.length - 1; j >= 0; j--) {
          if (String(colIds[j][0]) === delId) {
            sheet.deleteRow(j + 2);
            return jsonOut_({ ok: true, action: 'deleted', id: delId });
          }
        }
      }
      return jsonOut_({ ok: true, action: 'not_found', id: delId });
    }

    if (action === 'sync_all' && Array.isArray(payload.expenses)) {
      sheet.clearContents();
      sheet.appendRow(HEADERS);
      sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
      if (payload.expenses.length > 0) {
        var rows = payload.expenses.map(toRow_);
        sheet.getRange(2, 1, rows.length, HEADERS.length).setValues(rows);
      }
      return jsonOut_({ ok: true, action: 'sync_all', count: payload.expenses.length });
    }

    return jsonOut_({ ok: false, error: 'Unsupported action.' });
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}
