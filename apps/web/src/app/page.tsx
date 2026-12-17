"use client";
import { AccountPanel } from "@/components/AccountPanel";
import { AddAgent } from "@/components/AddAgent";
import { Agents } from "@/components/Agents";
import { BlockedList, PaymentFeed } from "@/components/Feed";
import { Shell } from "@/components/Shell";

export default function Home() {
  return (
    <Shell>
      {({ account, stats, feed, live, refresh }) => (
        <>
          <AccountPanel account={account} stats={stats} refresh={refresh} />
          <Agents agents={account.agents} refresh={refresh} />
          <AddAgent refresh={refresh} />
          <PaymentFeed items={feed} live={live} />
          <BlockedList items={feed} />
        </>
      )}
    </Shell>
  );
}
