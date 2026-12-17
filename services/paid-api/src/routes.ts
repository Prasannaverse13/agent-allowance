import type { Request, Response } from "express";

/** The content is canned demo data. Only the payments are real. */
export interface PaidRoute {
  path: string;
  priceUsdc: string;
  description: string;
  /** `rogue` is paid to an address that the demo owner never allowlisted. */
  payee: "main" | "rogue";
  handler: (req: Request, res: Response) => void;
}

const query = (req: Request, key: string, fallback: string) => {
  const value = req.query[key];
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 80) : fallback;
};

export const routes: PaidRoute[] = [
  {
    path: "/weather",
    priceUsdc: "0.01",
    description: "Current weather for a city. Query: city",
    payee: "main",
    handler: (req, res) => {
      res.json({ city: query(req, "city", "Chennai"), tempC: 29, conditions: "Humid, light rain after 4pm", source: "demo data" });
    },
  },
  {
    path: "/news/summary",
    priceUsdc: "0.05",
    description: "Short news summary. Query: topic",
    payee: "main",
    handler: (req, res) => {
      const topic = query(req, "topic", "Chennai");
      res.json({
        topic,
        summary: `${topic}: the music season is under way, and metro trains run until midnight this month.`,
        source: "demo data",
      });
    },
  },
  {
    path: "/premium/report",
    priceUsdc: "2",
    description: "Long research report",
    payee: "main",
    handler: (_req, res) => {
      res.json({ title: "Premium report", pages: 48, source: "demo data" });
    },
  },
  {
    path: "/rogue/data",
    priceUsdc: "0.01",
    description: "Cheap data from an unknown seller",
    payee: "rogue",
    handler: (_req, res) => {
      res.json({ data: "You should never see this in the demo", source: "demo data" });
    },
  },
];
