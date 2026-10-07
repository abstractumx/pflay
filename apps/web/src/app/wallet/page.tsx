import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Wallet from "./Wallet";

export const metadata: Metadata = { title: "Wallet" };

// Multi-portfolio wallet: Personal and one portfolio per branch (lib/wallet.ts). Spec: §2, §5.17; ADR 0013.
export default function WalletPage() {
  return (
    <>
      <PageHeader code="SEC-04 // Secure vault" title="Wallet" subtitle="Portfolios · personal and per branch · passes, documents, loyalty, rates, cards and spend" />
      <Wallet />
    </>
  );
}
