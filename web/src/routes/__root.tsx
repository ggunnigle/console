import { createContext, useContext, useMemo, useState } from "react";
import { createRootRoute, Outlet } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Transport } from "@connectrpc/connect";
import { AppShell } from "@/components/shell/AppShell";
import { getConfig } from "@/services/config";
import { createMillTransport } from "@/services/mill/transport";
import { createMillClient } from "@/services/mill/client";
import { MillWatchContext, useMillWatch } from "@/services/mill/watch";
import { createDaggerTransport } from "@/services/dagger/transport";

// The one place mill's and dagger's transports are built for the running
// app: not a module singleton, because the base URLs come from
// /config.json (services/config.ts), read once before main.tsx renders.
export interface Transports {
  mill: Transport;
  dagger: Transport;
}
export const TransportContext = createContext<Transports | undefined>(undefined);

export function useTransports(): Transports {
  const transports = useContext(TransportContext);
  if (!transports) throw new Error("useTransports must be used within RootComponent");
  return transports;
}

function RootComponent() {
  const [queryClient] = useState(() => new QueryClient());
  const transports = useMemo<Transports>(() => {
    const config = getConfig();
    return {
      mill: createMillTransport(config.services.mill),
      dagger: createDaggerTransport(config.services.dagger),
    };
  }, []);
  const millClient = useMemo(() => createMillClient(transports.mill), [transports.mill]);
  const watchState = useMillWatch(millClient, queryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <TransportContext.Provider value={transports}>
        <MillWatchContext.Provider value={watchState}>
          <AppShell>
            <Outlet />
          </AppShell>
        </MillWatchContext.Provider>
      </TransportContext.Provider>
    </QueryClientProvider>
  );
}

export const Route = createRootRoute({
  component: RootComponent,
});
