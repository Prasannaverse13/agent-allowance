import type { ModuleInterface } from "@creit.tech/stellar-wallets-kit/types";
import { TESTNET } from "@agent-allowance/core";
import { askToOpen, watchPopup } from "./popup";

/**
 * Wallets from Stellar Wallets Kit. Each module loads on demand, because together they are large.
 * Only transaction signing is used, so wallets that cannot sign Soroban auth entries work too.
 */
interface WalletInfo {
  id: string;
  name: string;
  url: string;
  /** Works in any browser through a pop-up window, with nothing installed. */
  popup: boolean;
  load: () => Promise<ModuleInterface>;
}

export const WALLETS: WalletInfo[] = [
  { id: "varial", name: "Varial (Freighter)", url: "https://varialwallet.com", popup: false, load: async () => new (await import("@creit.tech/stellar-wallets-kit/modules/varial")).VarialModule() },
  { id: "albedo", name: "Albedo", url: "https://albedo.link", popup: true, load: async () => new (await import("@creit.tech/stellar-wallets-kit/modules/albedo")).AlbedoModule() },
  { id: "xbull", name: "xBull", url: "https://xbull.app", popup: true, load: async () => new (await import("@creit.tech/stellar-wallets-kit/modules/xbull")).xBullModule() },
  { id: "lobstr", name: "LOBSTR", url: "https://lobstr.co", popup: false, load: async () => new (await import("@creit.tech/stellar-wallets-kit/modules/lobstr")).LobstrModule() },
  { id: "hana", name: "Hana", url: "https://hanawallet.io", popup: false, load: async () => new (await import("@creit.tech/stellar-wallets-kit/modules/hana")).HanaModule() },
  { id: "rabet", name: "Rabet", url: "https://rabet.io", popup: false, load: async () => new (await import("@creit.tech/stellar-wallets-kit/modules/rabet")).RabetModule() },
];

export interface WalletOption extends Omit<WalletInfo, "load"> {
  icon: string;
  available: boolean;
}

/** Every wallet, with the ones that work in this browser first. */
export async function listWallets(): Promise<WalletOption[]> {
  const options = await Promise.all(WALLETS.map(async ({ load, ...info }) => {
    const wallet = await load();
    return { ...info, icon: wallet.productIcon, available: info.popup || (await wallet.isAvailable().catch(() => false)) };
  }));
  return options.sort((a, b) => Number(b.available) - Number(a.available));
}

export async function openWallet(id: string) {
  const info = WALLETS.find((w) => w.id === id);
  if (!info) throw new Error("Unknown wallet");
  const wallet = await info.load();
  const call = <T>(request: () => Promise<T>): Promise<T> =>
    (info.popup ? watchPopup(info.name, request) : request()).catch(asError);
  return {
    name: info.name,
    getAddress: async () => (await call(() => wallet.getAddress())).address,
    sign: (address: string) => async (xdr: string) => {
      if (info.popup) await askToOpen(info.name);
      return (await call(() => wallet.signTransaction(xdr, { address, networkPassphrase: TESTNET.passphrase }))).signedTxXdr;
    },
  };
}

/** Wallet modules reject with plain objects. */
function asError(error: unknown): never {
  if (error instanceof Error) throw error;
  const message = (error as { message?: string } | null)?.message;
  throw new Error(message ?? "The wallet did not answer");
}
