import { startServices } from "./services";

await startServices();
console.log("\nDashboard: http://localhost:3210 (choose \"Open demo account\")\nIn another terminal: pnpm agent:demo\nStop with Ctrl+C.");
