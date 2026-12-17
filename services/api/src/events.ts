import { rpc } from "@stellar/stellar-sdk";

export interface EventFilter {
  contractId: string;
  /** Base64 XDR per topic position. Positions left out match anything. */
  topics?: string[];
}

export interface ChainEvent {
  id: string;
  ledger: number;
  at: number;
  txHash: string;
  topic: rpc.Api.EventResponse["topic"];
  value: rpc.Api.EventResponse["value"];
}

const PAGE = 200;
/** RPC limits for getEvents: 5 filters per request. */
const FILTERS_PER_REQUEST = 5;

const toEvent = (e: {
  id: string; ledger: number; ledgerClosedAt: string; txHash: string;
  topic: ChainEvent["topic"]; value: ChainEvent["value"];
}): ChainEvent => ({
  id: e.id, ledger: e.ledger, at: Date.parse(e.ledgerClosedAt), txHash: e.txHash, topic: e.topic, value: e.value,
});

/**
 * Reads contract events for a closed ledger range.
 *
 * `queryEvents` is the newer method but is in beta, and the public testnet RPC does not serve it yet.
 * The first call finds out, and `getEvents` is used from then on if it is missing.
 */
export class EventSource {
  private hasQueryEvents: boolean | undefined;

  constructor(private readonly server: rpc.Server) {}

  get method(): string {
    return this.hasQueryEvents ? "queryEvents" : "getEvents";
  }

  async range(filters: EventFilter[], from: number, to: number): Promise<ChainEvent[]> {
    const events: ChainEvent[] = [];
    for (let i = 0; i < filters.length; i += FILTERS_PER_REQUEST) {
      events.push(...(await this.batch(filters.slice(i, i + FILTERS_PER_REQUEST), from, to)));
    }
    return events.sort((a, b) => (a.id < b.id ? -1 : 1));
  }

  private async batch(filters: EventFilter[], from: number, to: number): Promise<ChainEvent[]> {
    if (this.hasQueryEvents !== false) {
      try {
        const events = await this.query(filters, from, to);
        this.hasQueryEvents = true;
        return events;
      } catch (error) {
        const missing = (error as { code?: number }).code === -32601 || /method not found/i.test(String((error as Error).message));
        if (!missing) throw error;
        this.hasQueryEvents = false;
      }
    }
    return this.get(filters, from, to);
  }

  private async query(filters: EventFilter[], from: number, to: number): Promise<ChainEvent[]> {
    const events: ChainEvent[] = [];
    let page = await this.server.queryEvents({
      minLedger: from, maxLedger: to, order: "asc", limit: PAGE,
      filters: filters.map(({ contractId, topics = [] }) => ({
        type: "contract" as const, contractId,
        ...Object.fromEntries(topics.map((topic, i) => [`topic${i}`, topic])),
      })),
    });
    for (;;) {
      events.push(...page.events.map(toEvent));
      if (page.scanStatus !== "HAS_MORE" || !page.cursor) return events;
      page = await this.server.queryEvents({ cursor: page.cursor, limit: PAGE });
    }
  }

  private async get(filters: EventFilter[], from: number, to: number): Promise<ChainEvent[]> {
    const request = filters.map(({ contractId, topics }) => ({
      type: "contract" as const, contractIds: [contractId],
      ...(topics ? { topics: [[...topics, "**"]] } : {}),
    }));
    const events: ChainEvent[] = [];
    // `endLedger` is exclusive.
    let page = await this.server.getEvents({ filters: request, startLedger: from, endLedger: to + 1, limit: PAGE });
    for (;;) {
      const inRange = page.events.filter((e) => e.ledger <= to);
      events.push(...inRange.map(toEvent));
      if (page.events.length < PAGE || inRange.length < page.events.length) return events;
      page = await this.server.getEvents({ filters: request, cursor: page.cursor, limit: PAGE });
    }
  }
}
