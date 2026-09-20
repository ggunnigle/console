import { useEffect, useState } from "react";
import { Sidebar } from "./Sidebar";
import { ChatDrawer } from "./ChatDrawer";

// Both rails' collapse state is a per-device preference (ADR-005); the
// drawer itself is on every screen, and what it knows comes from the URL.
function usePref(key: string, initial: boolean): [boolean, (v: boolean | ((b: boolean) => boolean)) => void] {
  const [v, set] = useState(() => {
    try { const s = localStorage.getItem(key); return s === null ? initial : s === "1"; } catch { return initial; }
  });
  useEffect(() => { try { localStorage.setItem(key, v ? "1" : "0"); } catch { /* per-device only */ } }, [key, v]);
  return [v, set];
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = usePref("steading.sidebar", false);
  const [chatOpen, setChatOpen] = usePref("steading.assistant", false);
  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">{children}</main>
      <ChatDrawer open={chatOpen} onToggle={() => setChatOpen((o) => !o)} />
    </div>
  );
}
