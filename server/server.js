require('dotenv').config();

const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Pool } = require('pg');
const {
  getSheetsStatus,
  syncExpenseUpsert,
  syncExpenseDelete,
  syncAllExpensesToSheets,
} = require('./sheetsSync');

const PAYMENT_TYPES = ['Cash', 'UPI', 'Credit Card', 'Debit Card', 'Bank Transfer', 'Cheque', 'Other'];
const CATEGORIES = [
  'Travel',
  'Food',
  'Accommodation',
  'Office Supplies',
  'Software',
  'Marketing',
  'Salary',
  'Utilities',
  'Equipment',
  'Other',
];
const USER_ROLES = new Set(['admin', 'employee']);
const ALLOWED_RECEIPT_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf']);
const MAX_AMOUNT = 9999999999.99;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function isValidReceiptReference(value) {
  if (value === null || value === undefined || value === '') {
    return true;
  }
  if (typeof value !== 'string') {
    return false;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return true;
  }
  if (/^(file|content|ph|assets-library):/i.test(trimmed)) {
    return false;
  }
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/api/receipts/')) {
    return true;
  }
  try {
    const url = new URL(trimmed);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function findCanonicalOption(value, options) {
  const normalized = String(value || '').trim().toLowerCase();
  return options.find((opt) => opt.toLowerCase() === normalized) || null;
}

function validateExpense(body) {
  const errors = [];
  const project = String(body.project || '').trim();
  const amount = Number(body.amount);
  const date = String(body.date || '').trim();
  const paymentType = findCanonicalOption(body.paymentType, PAYMENT_TYPES);
  const rawCategory =
    body.category === undefined || body.category === null || String(body.category).trim() === ''
      ? 'Other'
      : String(body.category).trim();
  const category = findCanonicalOption(rawCategory, CATEGORIES);
  const paidBy = String(body.paidBy || '').trim();
  const paidFor = String(body.paidFor || '').trim();
  const receipt = body.receipt === undefined || body.receipt === null ? null : String(body.receipt).trim() || null;

  if (!project) errors.push('Project name is required.');
  if (project.length > 180) errors.push('Project name must be 180 characters or fewer.');
  if (!Number.isFinite(amount) || amount <= 0) errors.push('Amount must be greater than zero.');
  else if (amount > MAX_AMOUNT) errors.push('Amount exceeds the maximum supported limit.');
  if (!isValidCalendarDate(date)) errors.push('Expense date must be a valid calendar date in YYYY-MM-DD format.');
  if (!paymentType) errors.push(`Payment type must be one of: ${PAYMENT_TYPES.join(', ')}.`);
  if (!category) errors.push(`Category must be one of: ${CATEGORIES.join(', ')}.`);
  if (!paidBy) errors.push('Paid By is required.');
  if (paidBy.length > 160) errors.push('Paid By must be 160 characters or fewer.');
  if (!paidFor) errors.push('Paid For is required.');
  if (paidFor.length > 160) errors.push('Paid For must be 160 characters or fewer.');
  if (!isValidReceiptReference(receipt)) {
    errors.push('Receipt must be a valid uploaded HTTP(S) URL or /api/receipts path, not a temporary device file path.');
  }

  return {
    errors,
    normalized: {
      project,
      amount: Math.round(amount * 100) / 100,
      date,
      paymentType: paymentType || 'Other',
      category: category || 'Other',
      description: String(body.description || '').trim(),
      paidBy,
      paidFor,
      receipt,
    },
  };
}

function parsePositiveId(rawId) {
  if (!/^\d+$/.test(String(rawId || ''))) {
    return null;
  }
  const num = Number(rawId);
  return Number.isSafeInteger(num) && num > 0 ? String(rawId) : null;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function toBase64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function fromBase64Url(input) {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signJwt(payload, secret, ttlSeconds = 7 * 24 * 60 * 60) {
  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = toBase64Url(JSON.stringify({ ...payload, iat: now, exp: now + ttlSeconds }));
  const data = `${header}.${body}`;
  const sig = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${data}.${sig}`;
}

function verifyJwt(token, secret) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const data = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(fromBase64Url(payloadB64));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

const selectFields = `
  e.id,
  e.project_name AS project,
  e.amount::float8 AS amount,
  to_char(e.expense_date, 'YYYY-MM-DD') AS date,
  e.payment_type AS "paymentType",
  e.category,
  e.description,
  e.paid_by AS "paidBy",
  e.paid_for AS "paidFor",
  e.receipt_url AS receipt,
  e.created_by AS "createdById",
  u.name AS "createdByName",
  u.email AS "createdByEmail",
  e.created_at AS "createdAt",
  e.updated_at AS "updatedAt"
`;

function sanitizeUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    active: row.active,
    createdAt: row.createdAt || row.created_at,
  };
}

function createApp(pool, options = {}) {
  const app = express();
  const jwtSecret =
    options.jwtSecret ||
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV === 'production'
      ? null
      : crypto.createHash('sha256').update('pulse-dev-secret-change-me').digest('hex'));

  if (!jwtSecret) {
    throw new Error('JWT_SECRET environment variable is required in production.');
  }

  const allowedOrigins = (process.env.CORS_ORIGIN || '*')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use(cors({ origin: allowedOrigins.includes('*') ? '*' : allowedOrigins }));
  app.use(express.json({ limit: '1mb' }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, callback) => {
      if (!ALLOWED_RECEIPT_MIMES.has(file.mimetype)) {
        const err = new Error('Only JPG, PNG, WEBP or PDF receipts are supported.');
        err.status = 400;
        return callback(err);
      }
      callback(null, true);
    },
  });

  function extractToken(req) {
    const authHeader = req.get('authorization') || '';
    if (authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    if (typeof req.query.token === 'string' && req.query.token.trim()) {
      return req.query.token.trim();
    }
    return null;
  }

  async function requireAuth(req, res, next) {
    try {
      const token = extractToken(req);
      if (!token) {
        return res.status(401).json({ error: 'Authentication required. Please sign in.' });
      }
      const claims = verifyJwt(token, jwtSecret);
      if (!claims || !claims.sub) {
        return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      }
      const result = await pool.query(
        'SELECT id, name, email, role, active, created_at AS "createdAt" FROM users WHERE id = $1',
        [claims.sub],
      );
      if (!result.rowCount) {
        return res.status(401).json({ error: 'Account no longer exists.' });
      }
      const user = result.rows[0];
      if (!user.active) {
        return res.status(403).json({ error: 'Your account has been deactivated by an administrator.' });
      }
      req.user = sanitizeUser(user);
      next();
    } catch (error) {
      next(error);
    }
  }

  function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Administrator permission required.' });
    }
    next();
  }

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({
        ok: true,
        database: 'connected',
        storage: 'postgres-receipts',
        auth: 'jwt',
        googleSheets: getSheetsStatus(),
      });
    } catch {
      res.status(503).json({ ok: false, database: 'disconnected', error: 'Database connection failed.' });
    }
  });

  app.post('/api/sheets/sync', requireAuth, requireAdmin, async (_req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT ${selectFields} FROM expenses e LEFT JOIN users u ON u.id = e.created_by ORDER BY e.expense_date DESC, e.id DESC`,
      );
      await syncAllExpensesToSheets(result.rows);
      res.json({ synced: true, count: result.rows.length });
    } catch (error) {
      if (error instanceof Error && error.message.includes('GOOGLE_SHEETS_WEBHOOK_URL')) {
        return res.status(400).json({ error: error.message });
      }
      next(error);
    }
  });

  app.post('/api/auth/register', async (req, res, next) => {
    try {
      const name = String(req.body?.name || '').trim();
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!name || name.length > 120) {
        return res.status(400).json({ error: 'Full name is required (up to 120 characters).' });
      }
      if (!EMAIL_REGEX.test(email) || email.length > 190) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      }

      const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
      if (existing.rowCount > 0) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }

      const countRes = await pool.query('SELECT COUNT(*)::int AS count FROM users');
      const role = countRes.rows[0].count === 0 ? 'admin' : 'employee';
      const passwordHash = hashPassword(password);

      const inserted = await pool.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, email, role, active, created_at AS "createdAt"`,
        [name, email, passwordHash, role],
      );
      const user = sanitizeUser(inserted.rows[0]);
      const token = signJwt({ sub: String(user.id), role: user.role }, jwtSecret);
      res.status(201).json({ token, user });
    } catch (error) {
      if (error && error.code === '23505') {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      next(error);
    }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!EMAIL_REGEX.test(email) || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      const result = await pool.query(
        'SELECT id, name, email, password_hash, role, active, created_at AS "createdAt" FROM users WHERE email = $1',
        [email],
      );
      if (!result.rowCount) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const row = result.rows[0];
      if (!verifyPassword(password, row.password_hash)) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      if (!row.active) {
        return res.status(403).json({ error: 'Your account has been deactivated by an administrator.' });
      }

      const user = sanitizeUser(row);
      const token = signJwt({ sub: String(user.id), role: user.role }, jwtSecret);
      res.json({ token, user });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  app.get('/api/users', requireAuth, requireAdmin, async (_req, res, next) => {
    try {
      const result = await pool.query(
        'SELECT id, name, email, role, active, created_at AS "createdAt" FROM users ORDER BY created_at ASC, id ASC',
      );
      res.json(result.rows.map(sanitizeUser));
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/users/:id', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid user ID.' });

      const targetRes = await pool.query(
        'SELECT id, name, email, role, active, created_at AS "createdAt" FROM users WHERE id = $1',
        [id],
      );
      if (!targetRes.rowCount) return res.status(404).json({ error: 'User not found.' });
      const target = targetRes.rows[0];

      const nextRole = req.body?.role !== undefined ? String(req.body.role).trim().toLowerCase() : target.role;
      const nextActive = req.body?.active !== undefined ? Boolean(req.body.active) : target.active;

      if (!USER_ROLES.has(nextRole)) {
        return res.status(400).json({ error: 'Role must be admin or employee.' });
      }

      if (target.role === 'admin' && target.active && (nextRole !== 'admin' || !nextActive)) {
        const activeAdmins = await pool.query(
          "SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin' AND active = TRUE",
        );
        if (activeAdmins.rows[0].count <= 1) {
          return res.status(400).json({ error: 'Cannot remove or deactivate the last active administrator.' });
        }
      }

      const updated = await pool.query(
        `UPDATE users SET role = $1, active = $2, updated_at = NOW()
         WHERE id = $3
         RETURNING id, name, email, role, active, created_at AS "createdAt"`,
        [nextRole, nextActive, id],
      );
      res.json(sanitizeUser(updated.rows[0]));
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/expenses', requireAuth, async (req, res, next) => {
    try {
      const { project, paymentType, category, from, to, q, sort, createdBy } = req.query;
      if (from && !isValidCalendarDate(String(from))) {
        return res.status(400).json({ error: 'Invalid "from" date. Use YYYY-MM-DD format.' });
      }
      if (to && !isValidCalendarDate(String(to))) {
        return res.status(400).json({ error: 'Invalid "to" date. Use YYYY-MM-DD format.' });
      }

      const values = [];
      const conditions = [];
      const add = (value, sql) => {
        values.push(value);
        conditions.push(sql.replace('?', `$${values.length}`));
      };

      if (project) add(String(project).trim(), 'e.project_name = ?');
      if (paymentType) add(String(paymentType).trim(), 'e.payment_type = ?');
      if (category) add(String(category).trim(), 'e.category = ?');
      if (from) add(String(from).trim(), 'e.expense_date >= ?::date');
      if (to) add(String(to).trim(), 'e.expense_date <= ?::date');
      if (createdBy) {
        const uid = parsePositiveId(createdBy);
        if (!uid) return res.status(400).json({ error: 'Invalid createdBy user ID.' });
        add(uid, 'e.created_by = ?');
      }
      if (q && String(q).trim()) {
        values.push(`%${String(q).trim()}%`);
        const p = `$${values.length}`;
        conditions.push(
          `(e.project_name ILIKE ${p} OR e.description ILIKE ${p} OR e.paid_by ILIKE ${p} OR e.paid_for ILIKE ${p} OR e.category ILIKE ${p} OR e.payment_type ILIKE ${p} OR COALESCE(u.name, '') ILIKE ${p})`,
        );
      }

      const sortMap = {
        newest: 'e.expense_date DESC, e.id DESC',
        oldest: 'e.expense_date ASC, e.id ASC',
        highest: 'e.amount DESC, e.expense_date DESC, e.id DESC',
        lowest: 'e.amount ASC, e.expense_date DESC, e.id DESC',
      };
      const orderBy = sortMap[String(sort || 'newest').toLowerCase()] || sortMap.newest;

      const sql = `SELECT ${selectFields} FROM expenses e LEFT JOIN users u ON u.id = e.created_by ${
        conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
      } ORDER BY ${orderBy}`;
      const result = await pool.query(sql, values);
      res.json(result.rows);
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/expenses/:id', requireAuth, async (req, res, next) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid expense ID.' });
      const result = await pool.query(
        `SELECT ${selectFields} FROM expenses e LEFT JOIN users u ON u.id = e.created_by WHERE e.id=$1`,
        [id],
      );
      if (!result.rowCount) return res.status(404).json({ error: 'Expense not found.' });
      res.json(result.rows[0]);
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/dashboard', requireAuth, async (_req, res, next) => {
    try {
      const [summary, month, week, projects, payments, categories, recent] = await Promise.all([
        pool.query(
          'SELECT COALESCE(SUM(amount), 0)::float8 AS total, COALESCE(AVG(amount), 0)::float8 AS "averageAmount", COUNT(*)::int AS count, COUNT(DISTINCT project_name)::int AS "projectCount" FROM expenses',
        ),
        pool.query(
          "SELECT COALESCE(SUM(amount), 0)::float8 AS total FROM expenses WHERE date_trunc('month', expense_date) = date_trunc('month', CURRENT_DATE)",
        ),
        pool.query(
          "SELECT COALESCE(SUM(amount), 0)::float8 AS total FROM expenses WHERE expense_date >= date_trunc('week', CURRENT_DATE)::date",
        ),
        pool.query(
          'SELECT project_name AS project, SUM(amount)::float8 AS total, COUNT(*)::int AS count FROM expenses GROUP BY project_name ORDER BY total DESC',
        ),
        pool.query(
          'SELECT payment_type AS type, SUM(amount)::float8 AS total, COUNT(*)::int AS count FROM expenses GROUP BY payment_type ORDER BY total DESC',
        ),
        pool.query(
          'SELECT category, SUM(amount)::float8 AS total, COUNT(*)::int AS count FROM expenses GROUP BY category ORDER BY total DESC',
        ),
        pool.query(
          `SELECT ${selectFields} FROM expenses e LEFT JOIN users u ON u.id = e.created_by ORDER BY e.expense_date DESC, e.id DESC LIMIT 5`,
        ),
      ]);
      res.json({
        total: summary.rows[0].total,
        averageAmount: summary.rows[0].averageAmount,
        count: summary.rows[0].count,
        projectCount: summary.rows[0].projectCount,
        thisMonth: month.rows[0].total,
        thisWeek: week.rows[0].total,
        byProject: projects.rows,
        byPaymentType: payments.rows,
        byCategory: categories.rows,
        recent: recent.rows,
      });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/upload', requireAuth, (req, res, next) => {
    upload.single('receipt')(req, res, async (error) => {
      if (error) {
        if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'Receipt file must be 8 MB or smaller.' });
        }
        return next(error);
      }
      if (!req.file) return res.status(400).json({ error: 'Please select a receipt file.' });

      try {
        const receiptId = crypto.randomUUID();
        const mimeType = req.file.mimetype === 'image/jpg' ? 'image/jpeg' : req.file.mimetype;
        const safeFilename = path.basename(req.file.originalname || `receipt-${Date.now()}.jpg`);

        await pool.query(
          `INSERT INTO receipt_files (id, filename, mime_type, size_bytes, data, uploaded_by)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [receiptId, safeFilename, mimeType, req.file.size, req.file.buffer, req.user.id],
        );

        const relativePath = `/api/receipts/${receiptId}`;
        res.status(201).json({
          id: receiptId,
          url: `${req.protocol}://${req.get('host')}${relativePath}`,
          path: relativePath,
          filename: safeFilename,
          size: req.file.size,
          mimeType,
        });
      } catch (dbErr) {
        next(dbErr);
      }
    });
  });

  app.get('/api/receipts/:id', requireAuth, async (req, res, next) => {
    try {
      const receiptId = String(req.params.id || '').trim();
      if (!UUID_REGEX.test(receiptId)) {
        return res.status(400).json({ error: 'Invalid receipt ID.' });
      }
      const result = await pool.query(
        'SELECT filename, mime_type AS "mimeType", size_bytes AS "sizeBytes", data FROM receipt_files WHERE id = $1',
        [receiptId],
      );
      if (!result.rowCount) {
        return res.status(404).json({ error: 'Receipt not found.' });
      }
      const row = result.rows[0];
      res.setHeader('Content-Type', row.mimeType);
      res.setHeader('Content-Length', String(row.sizeBytes));
      res.setHeader('Cache-Control', 'private, max-age=86400');
      res.setHeader('Content-Disposition', `inline; filename="${row.filename.replace(/"/g, '')}"`);
      res.send(row.data);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/expenses', requireAuth, async (req, res, next) => {
    try {
      const { errors, normalized } = validateExpense(req.body || {});
      if (errors.length) return res.status(400).json({ error: errors.join(' ') });
      const values = [
        normalized.project,
        normalized.amount,
        normalized.date,
        normalized.paymentType,
        normalized.category,
        normalized.description,
        normalized.paidBy,
        normalized.paidFor,
        normalized.receipt,
        req.user.id,
      ];
      const inserted = await pool.query(
        `INSERT INTO expenses (project_name, amount, expense_date, payment_type, category, description, paid_by, paid_for, receipt_url, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        values,
      );
      const created = await pool.query(
        `SELECT ${selectFields} FROM expenses e LEFT JOIN users u ON u.id = e.created_by WHERE e.id = $1`,
        [inserted.rows[0].id],
      );
      await syncExpenseUpsert(created.rows[0]);
      res.status(201).json(created.rows[0]);
    } catch (error) {
      next(error);
    }
  });

  app.put('/api/expenses/:id', requireAuth, async (req, res, next) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid expense ID.' });

      const existing = await pool.query('SELECT id, created_by FROM expenses WHERE id = $1', [id]);
      if (!existing.rowCount) return res.status(404).json({ error: 'Expense not found.' });

      const ownerId = existing.rows[0].created_by;
      const canModify = req.user.role === 'admin' || (ownerId !== null && String(ownerId) === String(req.user.id));
      if (!canModify) {
        return res.status(403).json({ error: 'Only an administrator or the creator of this expense can edit it.' });
      }

      const { errors, normalized } = validateExpense(req.body || {});
      if (errors.length) return res.status(400).json({ error: errors.join(' ') });
      const values = [
        normalized.project,
        normalized.amount,
        normalized.date,
        normalized.paymentType,
        normalized.category,
        normalized.description,
        normalized.paidBy,
        normalized.paidFor,
        normalized.receipt,
        id,
      ];
      await pool.query(
        `UPDATE expenses SET project_name=$1, amount=$2, expense_date=$3, payment_type=$4, category=$5,
         description=$6, paid_by=$7, paid_for=$8, receipt_url=$9, updated_at=NOW()
         WHERE id=$10`,
        values,
      );
      const updated = await pool.query(
        `SELECT ${selectFields} FROM expenses e LEFT JOIN users u ON u.id = e.created_by WHERE e.id = $1`,
        [id],
      );
      await syncExpenseUpsert(updated.rows[0]);
      res.json(updated.rows[0]);
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/expenses/:id', requireAuth, async (req, res, next) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid expense ID.' });

      const existing = await pool.query('SELECT id, created_by FROM expenses WHERE id = $1', [id]);
      if (!existing.rowCount) return res.status(404).json({ error: 'Expense not found.' });

      const ownerId = existing.rows[0].created_by;
      const canModify = req.user.role === 'admin' || (ownerId !== null && String(ownerId) === String(req.user.id));
      if (!canModify) {
        return res.status(403).json({ error: 'Only an administrator or the creator of this expense can delete it.' });
      }

      const result = await pool.query('DELETE FROM expenses WHERE id=$1 RETURNING id', [id]);
      await syncExpenseDelete(result.rows[0].id);
      res.json({ deleted: true, id: result.rows[0].id });
    } catch (error) {
      next(error);
    }
  });

  app.use((error, _req, res, _next) => {
    if (process.env.NODE_ENV !== 'test') {
      console.error(error);
    }
    const status = error.status || (error instanceof multer.MulterError ? 400 : 500);
    res.status(status).json({ error: error.message || 'Unexpected server error.' });
  });

  return app;
}

async function start() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: String(process.env.PGSSL).toLowerCase() === 'true' ? { rejectUnauthorized: false } : undefined,
  });
  const PORT = Number(process.env.PORT || 4000);
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(schema);
  const app = createApp(pool);
  app.listen(PORT, '0.0.0.0', () => console.log(`PULSE Expense API running on port ${PORT}`));
}

if (require.main === module) {
  start().catch((error) => {
    console.error('Could not start API. Check DATABASE_URL and PostgreSQL status.', error);
    process.exit(1);
  });
}

module.exports = {
  createApp,
  validateExpense,
  isValidCalendarDate,
  isValidReceiptReference,
  hashPassword,
  verifyPassword,
  signJwt,
  verifyJwt,
  PAYMENT_TYPES,
  CATEGORIES,
};
