import type { Metadata } from "next";
import type { ReactNode } from "react";
import { OwnerProvider } from "@/hooks/useOwner";
import "./globals.css";

export const metadata: Metadata = {
  title: "AgentAllowance",
  description: "Give an AI agent its own spending key on Stellar, with limits enforced on chain.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><OwnerProvider>{children}</OwnerProvider></body></html>;
}
