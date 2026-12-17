import type { Metadata } from "next";
import { Gabarito, Spline_Sans_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { Providers } from "@/components/Providers";
import "./globals.css";

const gabarito = Gabarito({ subsets: ["latin"], variable: "--font-gabarito" });
const receipt = Spline_Sans_Mono({ subsets: ["latin"], variable: "--font-receipt" });

export const metadata: Metadata = {
  title: "AgentAllowance",
  description: "Give an AI agent its own spending key on Stellar, with limits enforced on chain.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${gabarito.variable} ${receipt.variable}`}>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
