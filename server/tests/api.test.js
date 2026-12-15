const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createApp,
  validateExpense,
  isValidCalendarDate,
  isValidReceiptReference,
  hashPassword,
  verifyPassword,
} = require('../server');

function createMockPool() {
  let nextUserId = 1;
  let nextExpenseId = 1;
  const users = [];
  const expenses = [];
  const receipts = new Map();

  const attachCreator = (row) => {
    const creator = users.find((u) => String(u.id) === String(row.createdById));
    return {
      ...row,
      createdByName: creator ? creator.name : null,
      createdByEmail: creator ? creator.email : null,
    };
  };

  const query = async (sql, params = []) => {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized === 'SELECT 1') {
      return { rows: [{ '?column?': 1 }], rowCount: 1 };
    }

    if (normalized.startsWith('SELECT id FROM users WHERE email = $1')) {
      const found = users.filter((u) => u.email === params[0]);
      return { rows: found.map((u) => ({ id: u.id })), rowCount: found.length };
    }

    if (normalized === 'SELECT COUNT(*)::int AS count FROM users') {
      return { rows: [{ count: users.length }], rowCount: 1 };
    }

    if (normalized === "SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin' AND active = TRUE") {
      const count = users.filter((u) => u.role === 'admin' && u.active).length;
      return { rows: [{ count }], rowCount: 1 };
    }

    if (normalized.startsWith('INSERT INTO users')) {
      const [name, email, password_hash, role] = params;
      const user = {
        id: nextUserId++,
        name,
        email,
        password_hash,
        role,
        active: true,
        createdAt: new Date().toISOString(),
      };
      users.push(user);
      return { rows: [user], rowCount: 1 };
    }

    if (normalized.startsWith('SELECT id, name, email, password_hash, role, active')) {
      const found = users.filter((u) => u.email === params[0]);
      return { rows: found, rowCount: found.length };
    }

    if (normalized.startsWith('SELECT id, name, email, role, active, created_at AS "createdAt" FROM users WHERE id = $1')) {
      const found = users.filter((u) => String(u.id) === String(params[0]));
      return { rows: found, rowCount: found.length };
    }

    if (normalized.startsWith('SELECT id, name, email, role, active, created_at AS "createdAt" FROM users ORDER BY')) {
      return { rows: [...users], rowCount: users.length };
    }

    if (normalized.startsWith('UPDATE users SET role = $1, active = $2')) {
      const [role, active, id] = params;
      const user = users.find((u) => String(u.id) === String(id));
      if (!user) return { rows: [], rowCount: 0 };
      user.role = role;
      user.active = active;
      return { rows: [user], rowCount: 1 };
    }

    if (normalized.startsWith('INSERT INTO receipt_files')) {
      const [id, filename, mimeType, sizeBytes, data, uploadedBy] = params;
      receipts.set(id, { id, filename, mimeType, sizeBytes, data, uploadedBy });
      return { rows: [], rowCount: 1 };
    }

    if (normalized.startsWith('SELECT filename, mime_type AS "mimeType", size_bytes AS "sizeBytes", data FROM receipt_files')) {
      const item = receipts.get(params[0]);
      return { rows: item ? [item] : [], rowCount: item ? 1 : 0 };
    }

    if (normalized.startsWith('INSERT INTO expenses')) {
      const [project, amount, date, paymentType, category, description, paidBy, paidFor, receipt, createdById] = params;
      const now = new Date().toISOString();
      const record = {
        id: nextExpenseId++,
        project,
        amount: Number(amount),
        date,
        paymentType,
        category,
        description,
        paidBy,
        paidFor,
        receipt,
        createdById,
        createdAt: now,
        updatedAt: now,
      };
      expenses.push(record);
      return { rows: [{ id: record.id }], rowCount: 1 };
    }

    if (normalized === 'SELECT id, created_by FROM expenses WHERE id = $1') {
      const found = expenses.filter((r) => String(r.id) === String(params[0]));
      return {
        rows: found.map((r) => ({ id: r.id, created_by: r.createdById })),
        rowCount: found.length,
      };
    }

    if (normalized.startsWith('UPDATE expenses SET')) {
      const [project, amount, date, paymentType, category, description, paidBy, paidFor, receipt, id] = params;
      const idx = expenses.findIndex((r) => String(r.id) === String(id));
      if (idx === -1) return { rows: [], rowCount: 0 };
      expenses[idx] = {
        ...expenses[idx],
        project,
        amount: Number(amount),
        date,
        paymentType,
        category,
        description,
        paidBy,
        paidFor,
        receipt,
        updatedAt: new Date().toISOString(),
      };
      return { rows: [], rowCount: 1 };
    }

    if (normalized.startsWith('DELETE FROM expenses WHERE id=$1')) {
      const idx = expenses.findIndex((r) => String(r.id) === String(params[0]));
      if (idx === -1) return { rows: [], rowCount: 0 };
      const [removed] = expenses.splice(idx, 1);
      return { rows: [{ id: removed.id }], rowCount: 1 };
    }

    if (normalized.includes('WHERE e.id = $1') || normalized.includes('WHERE e.id=$1')) {
      const found = expenses.filter((r) => String(r.id) === String(params[0])).map(attachCreator);
      return { rows: found, rowCount: found.length };
    }

    if (normalized.includes('AVG(amount)')) {
      const total = expenses.reduce((s, r) => s + r.amount, 0);
      const count = expenses.length;
      const projectCount = new Set(expenses.map((r) => r.project)).size;
      return { rows: [{ total, averageAmount: count ? total / count : 0, count, projectCount }], rowCount: 1 };
    }

    if (normalized.includes("date_trunc('month'")) {
      const month = new Date().toISOString().slice(0, 7);
      const total = expenses.filter((r) => r.date.slice(0, 7) === month).reduce((s, r) => s + r.amount, 0);
      return { rows: [{ total }], rowCount: 1 };
    }

    if (normalized.includes("date_trunc('week'")) {
      const total = expenses.reduce((s, r) => s + r.amount, 0);
      return { rows: [{ total }], rowCount: 1 };
    }

    if (normalized.includes('GROUP BY project_name')) {
      const map = new Map();
      for (const r of expenses) {
        const cur = map.get(r.project) || { project: r.project, total: 0, count: 0 };
        cur.total += r.amount;
        cur.count += 1;
        map.set(r.project, cur);
      }
      return { rows: Array.from(map.values()).sort((a, b) => b.total - a.total), rowCount: map.size };
    }

    if (normalized.includes('GROUP BY payment_type')) {
      const map = new Map();
      for (const r of expenses) {
        const cur = map.get(r.paymentType) || { type: r.paymentType, total: 0, count: 0 };
        cur.total += r.amount;
        cur.count += 1;
        map.set(r.paymentType, cur);
      }
      return { rows: Array.from(map.values()).sort((a, b) => b.total - a.total), rowCount: map.size };
    }

    if (normalized.includes('GROUP BY category')) {
      const map = new Map();
      for (const r of expenses) {
        const cur = map.get(r.category) || { category: r.category, total: 0, count: 0 };
        cur.total += r.amount;
        cur.count += 1;
        map.set(r.category, cur);
      }
      return { rows: Array.from(map.values()).sort((a, b) => b.total - a.total), rowCount: map.size };
    }

    if (normalized.startsWith('SELECT') && normalized.includes('FROM expenses e')) {
      let filtered = expenses.map(attachCreator);
      if (normalized.includes('ORDER BY e.expense_date ASC')) {
        filtered.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
      } else {
        filtered.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
      }
      if (normalized.includes('LIMIT 5')) filtered = filtered.slice(0, 5);
      return { rows: filtered, rowCount: filtered.length };
    }

    throw new Error(`Unhandled mock query: ${normalized}`);
  };

  return { query };
}

test('validators and password hashing behave securely', () => {
  assert.equal(isValidCalendarDate('2026-02-28'), true);
  assert.equal(isValidCalendarDate('2026-02-30'), false);
  assert.equal(isValidReceiptReference('/api/receipts/550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isValidReceiptReference('file:///data/user/0/cache/img.jpg'), false);

  const hash = hashPassword('StrongPass123');
  assert.equal(verifyPassword('StrongPass123', hash), true);
  assert.equal(verifyPassword('WrongPass', hash), false);

  const bad = validateExpense({
    project: '   ',
    amount: -10,
    date: '2026-02-30',
    paymentType: 'Bitcoin',
    paidBy: '',
    paidFor: '',
    receipt: 'file:///tmp/photo.jpg',
  });
  assert.ok(bad.errors.length >= 6);
});

test('multi-user auth, RBAC, PostgreSQL receipt upload, and CRUD work end-to-end', async (t) => {
  const pool = createMockPool();
  const app = createApp(pool, { jwtSecret: 'test-jwt-secret-key' });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => server.close());

  const { port } = server.address();
  const base = `http://127.0.0.1:${port}/api`;

  // Health is public
  const healthRes = await fetch(`${base}/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.auth, 'jwt');
  assert.equal(health.storage, 'postgres-receipts');

  // Protected routes reject unauthenticated calls
  const unauthRes = await fetch(`${base}/expenses`);
  assert.equal(unauthRes.status, 401);

  // First registered user becomes admin
  const regAdminRes = await fetch(`${base}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Harish Admin', email: 'harish@rsr.com', password: 'password123' }),
  });
  assert.equal(regAdminRes.status, 201);
  const adminSession = await regAdminRes.json();
  assert.equal(adminSession.user.role, 'admin');

  // Second registered user becomes employee
  const regEmpRes = await fetch(`${base}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Meera Employee', email: 'meera@rsr.com', password: 'password123' }),
  });
  assert.equal(regEmpRes.status, 201);
  const empSession = await regEmpRes.json();
  assert.equal(empSession.user.role, 'employee');

  // Employee cannot list users
  const empUsersRes = await fetch(`${base}/users`, {
    headers: { Authorization: `Bearer ${empSession.token}` },
  });
  assert.equal(empUsersRes.status, 403);

  // Admin uploads receipt to PostgreSQL receipt_files
  const form = new FormData();
  const fileBlob = new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpg' });
  form.append('receipt', fileBlob, 'bill.jpg');
  const uploadRes = await fetch(`${base}/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminSession.token}` },
    body: form,
  });
  assert.equal(uploadRes.status, 201);
  const uploadJson = await uploadRes.json();
  assert.ok(uploadJson.path.startsWith('/api/receipts/'));

  // Receipt endpoint enforces auth and serves stored bytes
  const unauthReceipt = await fetch(`${base.replace('/api', '')}${uploadJson.path}`);
  assert.equal(unauthReceipt.status, 401);
  const authReceipt = await fetch(`${base.replace('/api', '')}${uploadJson.path}`, {
    headers: { Authorization: `Bearer ${empSession.token}` },
  });
  assert.equal(authReceipt.status, 200);
  assert.equal(authReceipt.headers.get('content-type'), 'image/jpeg');

  // Admin creates expense
  const createRes = await fetch(`${base}/expenses`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminSession.token}`,
    },
    body: JSON.stringify({
      project: 'HQ Renovation',
      amount: 2500.5,
      date: '2026-12-15',
      paymentType: 'upi',
      category: 'Office Supplies',
      paidBy: 'Harish',
      paidFor: 'HQ Lobby',
      description: 'Reception lighting',
      receipt: uploadJson.url,
    }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.createdByName, 'Harish Admin');

  // Employee can view shared expenses
  const empListRes = await fetch(`${base}/expenses`, {
    headers: { Authorization: `Bearer ${empSession.token}` },
  });
  assert.equal(empListRes.status, 200);
  const empList = await empListRes.json();
  assert.equal(empList.length, 1);

  // Employee cannot edit or delete Admin's expense (403)
  const empEditAdminRes = await fetch(`${base}/expenses/${created.id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${empSession.token}`,
    },
    body: JSON.stringify({
      project: 'HQ Renovation',
      amount: 999,
      date: '2026-12-15',
      paymentType: 'UPI',
      category: 'Office Supplies',
      paidBy: 'Meera',
      paidFor: 'HQ',
    }),
  });
  assert.equal(empEditAdminRes.status, 403);

  // Admin can update and delete
  const adminUpdateRes = await fetch(`${base}/expenses/${created.id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminSession.token}`,
    },
    body: JSON.stringify({
      project: 'HQ Renovation',
      amount: 3000,
      date: '2026-12-15',
      paymentType: 'Bank Transfer',
      category: 'Equipment',
      paidBy: 'Harish',
      paidFor: 'HQ Lobby',
      description: 'Updated lighting',
      receipt: uploadJson.url,
    }),
  });
  assert.equal(adminUpdateRes.status, 200);

  const adminDelRes = await fetch(`${base}/expenses/${created.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminSession.token}` },
  });
  assert.equal(adminDelRes.status, 200);
});

test('Google Sheets webhook automatically receives upsert, sync_all, and delete events', async (t) => {
  const express = require('express');
  const receivedEvents = [];
  const webhookApp = express();
  webhookApp.use(express.json());
  webhookApp.post('/', (req, res) => {
    receivedEvents.push(req.body);
    res.json({ ok: true });
  });

  const webhookServer = await new Promise((resolve) => {
    const s = webhookApp.listen(0, '127.0.0.1', () => resolve(s));
  });
  const prevUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL;
  const prevSecret = process.env.GOOGLE_SHEETS_SECRET;
  process.env.GOOGLE_SHEETS_WEBHOOK_URL = `http://127.0.0.1:${webhookServer.address().port}/`;
  process.env.GOOGLE_SHEETS_SECRET = 'sheet-secret';

  const pool = createMockPool();
  const app = createApp(pool, { jwtSecret: 'test-jwt-secret-key' });
  const apiServer = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  t.after(() => {
    apiServer.close();
    webhookServer.close();
    if (prevUrl === undefined) delete process.env.GOOGLE_SHEETS_WEBHOOK_URL;
    else process.env.GOOGLE_SHEETS_WEBHOOK_URL = prevUrl;
    if (prevSecret === undefined) delete process.env.GOOGLE_SHEETS_SECRET;
    else process.env.GOOGLE_SHEETS_SECRET = prevSecret;
  });

  const base = `http://127.0.0.1:${apiServer.address().port}/api`;
  const regRes = await fetch(`${base}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Admin', email: 'admin@rsr.com', password: 'password123' }),
  });
  const { token } = await regRes.json();

  const createRes = await fetch(`${base}/expenses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      project: 'Sheets Test',
      amount: 500,
      date: '2026-12-15',
      paymentType: 'UPI',
      category: 'Travel',
      paidBy: 'Admin',
      paidFor: 'Cab',
    }),
  });
  const created = await createRes.json();
  assert.equal(receivedEvents.length, 1);
  assert.equal(receivedEvents[0].action, 'upsert');
  assert.equal(receivedEvents[0].secret, 'sheet-secret');
  assert.equal(receivedEvents[0].expense.project, 'Sheets Test');

  const syncRes = await fetch(`${base}/sheets/sync`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(syncRes.status, 200);
  assert.equal(receivedEvents[1].action, 'sync_all');
  assert.equal(receivedEvents[1].expenses.length, 1);

  await fetch(`${base}/expenses/${created.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(receivedEvents[2].action, 'delete');
  assert.equal(receivedEvents[2].id, String(created.id));
});
