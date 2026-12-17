import { DatabaseSync } from "node:sqlite";
import type { AttemptReport, FeedItem, Stats } from "@agent-allowance/core";

export interface PaymentRow {
  txHash: string;
  account: string;
  ruleId: number;
  payee: string;
  amount: string;
  ledger: number;
  at: number;
}

export interface AgentRow {
  account: string;
  ruleId: number;
  publicKey: string;
  addedTx: string;
  removed: boolean;
}

export interface FeedQuery {
  account?: string;
  ruleId?: number;
  limit?: number;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS agents (
    account TEXT NOT NULL, rule_id INTEGER NOT NULL, public_key TEXT NOT NULL,
    added_tx TEXT NOT NULL, removed INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (account, rule_id)
  );
  CREATE TABLE IF NOT EXISTS payments (
    tx_hash TEXT PRIMARY KEY, account TEXT NOT NULL, rule_id INTEGER NOT NULL,
    payee TEXT NOT NULL, amount TEXT NOT NULL, ledger INTEGER NOT NULL, at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS attempts (
    id INTEGER PRIMARY KEY, account TEXT NOT NULL, rule_id INTEGER NOT NULL, endpoint TEXT NOT NULL,
    payee TEXT NOT NULL, amount TEXT NOT NULL, status TEXT NOT NULL, code TEXT, reason TEXT,
    tx_hash TEXT UNIQUE, at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS attempts_by_agent ON attempts (account, rule_id, at);
  CREATE INDEX IF NOT EXISTS payments_by_agent ON payments (account, rule_id, at);
`;

/**
 * One feed out of two sources. The chain is the authority on payments. Agent reports add the endpoint
 * to a payment, show it a few seconds before it is indexed, and are the only record of blocked tries.
 */
const FEED = `
  SELECT p.tx_hash AS id, p.account, p.rule_id, 'paid' AS status, p.payee, p.amount, a.endpoint,
         NULL AS code, NULL AS reason, p.tx_hash, 1 AS on_chain, p.at
    FROM payments p LEFT JOIN attempts a ON a.tx_hash = p.tx_hash
  UNION ALL
  SELECT COALESCE(a.tx_hash, 'attempt-' || a.id), a.account, a.rule_id, a.status, a.payee, a.amount, a.endpoint,
         a.code, a.reason, a.tx_hash, 0, a.at
    FROM attempts a WHERE a.tx_hash IS NULL OR a.tx_hash NOT IN (SELECT tx_hash FROM payments)
`;

const toItem = (row: Record<string, unknown>): FeedItem => ({
  id: row.id as string,
  account: row.account as string,
  ruleId: row.rule_id as number,
  status: row.status as FeedItem["status"],
  payee: row.payee as string,
  amount: row.amount as string,
  endpoint: row.endpoint as string | null,
  code: row.code as string | null,
  reason: row.reason as string | null,
  txHash: row.tx_hash as string | null,
  onChain: row.on_chain === 1,
  at: row.at as number,
});

export class Store {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode = WAL");
    this.db.exec(SCHEMA);
  }

  /** Run `fn` atomically, so an indexed range and its cursor are saved together or not at all. */
  transaction(fn: () => void): void {
    this.db.exec("BEGIN");
    try {
      fn();
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  getMeta(key: string): string | undefined {
    return this.db.prepare("SELECT value FROM meta WHERE key = ?").get(key)?.value as string | undefined;
  }
  setMeta(key: string, value: string): void {
    this.db.prepare("INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, value);
  }

  addAgent(agent: Omit<AgentRow, "removed">): void {
    this.db.prepare("INSERT OR IGNORE INTO agents (account, rule_id, public_key, added_tx) VALUES (?, ?, ?, ?)")
      .run(agent.account, agent.ruleId, agent.publicKey, agent.addedTx);
  }
  removeAgent(account: string, ruleId: number): void {
    this.db.prepare("UPDATE agents SET removed = 1 WHERE account = ? AND rule_id = ?").run(account, ruleId);
  }
  agents(account: string): AgentRow[] {
    return this.db.prepare("SELECT * FROM agents WHERE account = ? ORDER BY rule_id").all(account).map((row) => ({
      account: row.account as string,
      ruleId: row.rule_id as number,
      publicKey: row.public_key as string,
      addedTx: row.added_tx as string,
      removed: row.removed === 1,
    }));
  }
  /** Accounts that have or had an agent. Only their transfers are indexed. */
  accounts(): string[] {
    return this.db.prepare("SELECT DISTINCT account FROM agents").all().map((row) => row.account as string);
  }

  /** Returns false if the payment was already known. */
  addPayment(p: PaymentRow): boolean {
    return this.db.prepare("INSERT OR IGNORE INTO payments VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(p.txHash, p.account, p.ruleId, p.payee, p.amount, p.ledger, p.at).changes === 1;
  }

  /** Returns the feed ID, or null if this transaction was already reported. */
  addAttempt(a: AttemptReport): string | null {
    const { changes, lastInsertRowid } = this.db.prepare(
      `INSERT OR IGNORE INTO attempts (account, rule_id, endpoint, payee, amount, status, code, reason, tx_hash, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(a.account, a.ruleId, a.endpoint, a.payee, a.amount, a.status, a.code ?? null, a.reason ?? null, a.txHash ?? null, a.at);
    return changes === 1 ? a.txHash ?? `attempt-${lastInsertRowid}` : null;
  }

  feedItem(id: string): FeedItem | null {
    const row = this.db.prepare(`SELECT * FROM (${FEED}) WHERE id = ?`).get(id);
    return row ? toItem(row) : null;
  }

  /** Newest first. Transfers the owner made are left out: the owner rule is 0 and is not an agent. */
  feed({ account, ruleId, limit = 100 }: FeedQuery): FeedItem[] {
    return this.db.prepare(
      `SELECT * FROM (${FEED}) WHERE rule_id > 0 AND (?1 IS NULL OR account = ?1) AND (?2 IS NULL OR rule_id = ?2)
       ORDER BY at DESC LIMIT ?3`,
    ).all(account ?? null, ruleId ?? null, limit).map(toItem);
  }

  stats({ account, ruleId }: Omit<FeedQuery, "limit">): Stats {
    const items = this.feed({ account, ruleId, limit: -1 });
    const summary = (status: FeedItem["status"]) => {
      const matching = items.filter((i) => i.status === status);
      return { count: matching.length, total: matching.reduce((sum, i) => sum + BigInt(i.amount), 0n).toString() };
    };
    const [paid, blocked] = [summary("paid"), summary("blocked")];
    const agents = this.db.prepare(
      "SELECT COUNT(*) AS n FROM agents WHERE removed = 0 AND (?1 IS NULL OR account = ?1)",
    ).get(account ?? null)!.n as number;
    return {
      paidCount: paid.count, paidTotal: paid.total,
      blockedCount: blocked.count, blockedTotal: blocked.total, agents,
    };
  }

  close(): void {
    this.db.close();
  }
}
