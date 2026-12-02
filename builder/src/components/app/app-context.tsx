"use client";

import { createContext, useContext } from "react";
import type { Role } from "@/lib/client/types";

export type AppContextValue = {
  user: { id: string; phoneMasked: string; name: string | null; role: Role };
  sitesDomain: string;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ value, children }: { value: AppContextValue; children: React.ReactNode }) {
  return <AppContext value={value}>{children}</AppContext>;
}

export function useApp(): AppContextValue {
  const v = useContext(AppContext);
  if (!v) throw new Error("useApp must be used inside AppProvider");
  return v;
}
