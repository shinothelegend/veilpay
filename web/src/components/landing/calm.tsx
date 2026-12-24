"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/** Lets the landing page follow the system's reduced motion setting, as the app does. */
export function Calm({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
