'use client';
import { createContext, useCallback, useContext, useRef, useState } from 'react';
type Prepare = () => Promise<string>;
const Context = createContext<{ stopped: boolean; setStopped: (value: boolean) => void; register: (prepare: Prepare | null) => void; prepare: () => Promise<string | undefined> }>({ stopped: false, setStopped() {}, register() {}, prepare: async () => undefined });
export function AttemptProvider({ children }: { children: React.ReactNode }) {
  const [stopped, setStopped] = useState(false);
  const callback = useRef<Prepare | null>(null);
  const register = useCallback((prepare: Prepare | null) => { callback.current = prepare; }, []);
  const prepare = useCallback(async () => callback.current?.(), []);
  return <Context.Provider value={{ register, prepare, stopped, setStopped }}>{children}</Context.Provider>;
}
export const useAttempt = () => useContext(Context);
