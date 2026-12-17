"use client";
import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { OwnerProvider } from "@/hooks/useOwner";
import { ApprovalDialog } from "./ApprovalDialog";

export function Providers({ children }: { children: ReactNode }) {
  // "user" turns movement into plain fades for people who ask their system for less motion.
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.28, ease: [0.19, 1, 0.22, 1] }}>
      <OwnerProvider>{children}</OwnerProvider>
      <ApprovalDialog />
    </MotionConfig>
  );
}
