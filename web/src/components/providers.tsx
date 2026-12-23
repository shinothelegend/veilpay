"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useState, type ReactNode } from "react";
import { fallback, http } from "viem";
import { bscTestnet } from "viem/chains";
import { createConfig, WagmiProvider } from "wagmi";
import { injected } from "wagmi/connectors";
import { ZamaProvider } from "@zama-fhe/react-sdk";
import { createConfig as createZamaConfig } from "@zama-fhe/react-sdk/wagmi";
import { indexedDBStorage } from "@zama-fhe/sdk";
import { bscTestnet as zamaBscTestnet, type FheChain } from "@zama-fhe/sdk/chains";
import { web } from "@zama-fhe/sdk/web";
import { FiguresProvider } from "@/hooks/use-figures";
import { OperationsProvider } from "@/hooks/use-operations";
import { WorkspaceProvider } from "@/hooks/use-workspace";
import { LOGS_RPC_URL, RPC_URL } from "@/lib/config";
import { figureStorage, forgetSavedFigures } from "@/lib/figure-storage";

function createClients() {
  const wagmiConfig = createConfig({
    chains: [bscTestnet],
    connectors: [injected()],
    transports: { [bscTestnet.id]: fallback([http(RPC_URL), http(LOGS_RPC_URL)]) },
    batch: { multicall: { wait: 24 } },
    pollingInterval: 2_000,
  });
  const zamaChain = { ...zamaBscTestnet, network: RPC_URL } as const satisfies FheChain;
  // Without IndexedDB, as in some private windows, the SDK reports the problem on first use.
  void forgetSavedFigures(indexedDBStorage).catch(() => undefined);
  const zamaConfig = createZamaConfig({
    chains: [zamaChain],
    wagmiConfig,
    relayers: { [zamaChain.id]: web() },
    storage: figureStorage(indexedDBStorage),
    // A permit unlocks every figure its wallet may read, so it lasts a day and not the default month.
    permitTTL: 1, // days
    telemetry: "off",
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 8_000, retry: 2, refetchOnWindowFocus: true } },
  });
  return { wagmiConfig, zamaConfig, queryClient };
}

/** Browser only. Loaded with `ssr: false`, because the FHE runtime needs WASM, workers and IndexedDB. */
export default function Providers({ children }: { children: ReactNode }) {
  const [{ wagmiConfig, zamaConfig, queryClient }] = useState(createClients);
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ZamaProvider config={zamaConfig}>
          <MotionConfig reducedMotion="user" transition={{ type: "spring", bounce: 0, duration: 0.45 }}>
            <WorkspaceProvider>
              <FiguresProvider>
                <OperationsProvider>{children}</OperationsProvider>
              </FiguresProvider>
            </WorkspaceProvider>
          </MotionConfig>
        </ZamaProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
