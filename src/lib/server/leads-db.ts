import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { LeadInput } from './lead-input.ts';

export type DeliveryStatus = 'pending' | 'sending' | 'sent' | 'failed';

export interface Lead {
  id: string;
  created_at: string;
  form: LeadInput['form'];
  name: string;
  phone: string;
  object_type: string | null;
  coating: string | null;
  address: string | null;
  area: number | null;
  source: string;
  consent_version: string;
  delivery_status: DeliveryStatus;
  attempts: number;
  last_attempt_at: number | null;
  delivered_at: number | null;
  last_error: string | null;
}

let database: DatabaseSync | undefined;
const maxAttempts = 5;
const leaseMs = 5 * 60_000;

export function openLeadsDatabase() {
  if (database) return database;

  const file = resolve(process.env.LEADS_DB_PATH || '.data/leads.sqlite');
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      submission_id TEXT UNIQUE,
      created_at TEXT NOT NULL,
      form TEXT NOT NULL CHECK (form IN ('calc', 'call')),
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      object_type TEXT,
      coating TEXT,
      address TEXT,
      area INTEGER,
      source TEXT NOT NULL,
      consent_version TEXT NOT NULL,
      delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'sending', 'sent', 'failed')),
      attempts INTEGER NOT NULL DEFAULT 0,
      next_attempt_at INTEGER NOT NULL DEFAULT 0,
      last_attempt_at INTEGER,
      delivered_at INTEGER,
      last_error TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS leads_created_at ON leads (created_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS leads_delivery ON leads (delivery_status, next_attempt_at);
  `);
  database = db;
  return db;
}

export function storeLead(lead: LeadInput) {
  const db = openLeadsDatabase();
  const id = randomUUID();
  const consentVersion = process.env.LEAD_CONSENT_VERSION || '2026-11-30';
  const inserted = db.prepare(`
    INSERT INTO leads (id, submission_id, created_at, form, name, phone, object_type, coating, address, area, source, consent_version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (submission_id) DO NOTHING
  `).run(id, lead.submissionId, new Date().toISOString(), lead.form, lead.name, lead.phone, lead.type, lead.coating, lead.address, lead.area, lead.source, consentVersion);
  if (inserted.changes) return { id, created: true };

  const existing = db.prepare('SELECT id FROM leads WHERE submission_id = ?').get(lead.submissionId);
  if (!existing) throw new Error('Existing lead could not be read');
  return { id: String(existing.id), created: false };
}

export function readLead(id: string) {
  return openLeadsDatabase().prepare('SELECT * FROM leads WHERE id = ?').get(id) as unknown as Lead | undefined;
}

export function readLeadPage(requestedPage: number, limit = 20) {
  const db = openLeadsDatabase();
  const total = Number(db.prepare('SELECT count(*) AS count FROM leads').get()?.count ?? 0);
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.max(1, Math.min(requestedPage, pages));
  const leads = db.prepare('SELECT * FROM leads ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?')
    .all(limit, (page - 1) * limit) as unknown as Lead[];
  return { leads, total, page, pages };
}

export function claimLeadForDelivery() {
  const db = openLeadsDatabase();
  const now = Date.now();
  const expired = now - leaseMs;
  db.prepare(`UPDATE leads SET delivery_status = 'failed', last_error = 'Отправка прервана'
    WHERE delivery_status = 'sending' AND last_attempt_at < ? AND attempts >= ?`).run(expired, maxAttempts);

  return db.prepare(`
    UPDATE leads SET delivery_status = 'sending', attempts = attempts + 1, last_attempt_at = ?
    WHERE id = (
      SELECT id FROM leads
      WHERE attempts < ? AND (
        (delivery_status = 'pending' AND next_attempt_at <= ?) OR
        (delivery_status = 'sending' AND last_attempt_at < ?)
      )
      ORDER BY created_at, id LIMIT 1
    )
    RETURNING *
  `).get(now, maxAttempts, now, expired) as unknown as Lead | undefined;
}

export function recordDelivery(lead: Lead, error?: string, retryable = true) {
  const now = Date.now();
  const status: DeliveryStatus = !error ? 'sent' : retryable && lead.attempts < maxAttempts ? 'pending' : 'failed';
  const nextAttempt = status === 'pending' ? now + 60_000 * 2 ** (lead.attempts - 1) : 0;
  openLeadsDatabase().prepare(`
    UPDATE leads SET delivery_status = ?, next_attempt_at = ?, delivered_at = ?, last_error = ?
    WHERE id = ? AND delivery_status = 'sending' AND attempts = ?
  `).run(status, nextAttempt, status === 'sent' ? now : null, error ?? null, lead.id, lead.attempts);
  return status;
}
