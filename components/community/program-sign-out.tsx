"use client";

import { SignOutButton } from "@clerk/nextjs";
import { clearProgram } from "@/lib/kids/program-selection";
import type { ReactElement } from "react";

// Clear before navigation, even if the next document fails to hydrate.
// ProgramSession also handles account switches from another tab.
export default function ProgramSignOut({ children, redirectUrl }: {
  children: ReactElement;
  redirectUrl?: string;
}) {
  return <span className="contents" onClickCapture={() => clearProgram()}>
    <SignOutButton redirectUrl={redirectUrl}>{children}</SignOutButton>
  </span>;
}
