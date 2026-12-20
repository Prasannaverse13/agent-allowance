import express from "express";
import { paymentMiddleware, x402ResourceServer } from "@x402/express";
import { ExactStellarScheme } from "@x402/stellar/exact/server";
import { TESTNET, USDC, parseUsdc, requireEnv } from "@agent-allowance/core/node";
import { createFacilitator } from "./facilitator";
import { routes } from "./routes";

const port = Number(process.env.PORT ?? process.env.PAID_API_PORT ?? 4021);
const host = process.env.HOST ?? "localhost";
const payTo = { main: requireEnv("PAYEE_ADDRESS"), rogue: requireEnv("ROGUE_PAYEE_ADDRESS") };

const app = express();

app.get("/", (_req, res) => {
  res.set("access-control-allow-origin", "*"); // Public price list. The dashboard reads it.
  res.json({
    name: "AgentAllowance demo paid API",
    network: TESTNET.caip2,
    routes: routes.map((r) => ({
      path: r.path, priceUsdc: r.priceUsdc, description: r.description, payTo: payTo[r.payee],
    })),
  });
});

app.use(
  paymentMiddleware(
    Object.fromEntries(
      routes.map((r) => [
        `GET ${r.path}`,
        {
          accepts: {
            scheme: "exact",
            network: TESTNET.caip2,
            payTo: payTo[r.payee],
            price: { asset: USDC.contractId, amount: parseUsdc(r.priceUsdc).toString() },
            maxTimeoutSeconds: 60,
          },
          description: r.description,
          mimeType: "application/json",
        },
      ]),
    ),
    new x402ResourceServer(createFacilitator()).register(TESTNET.caip2, new ExactStellarScheme()),
  ),
);

for (const route of routes) app.get(route.path, route.handler);

app.listen(port, host, () => console.log(`paid-api listening on http://${host}:${port}`));
