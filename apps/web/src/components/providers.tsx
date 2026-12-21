"use client";
import "@rainbow-me/rainbowkit/styles.css";
import { chains } from "@antproof/engine/client";
import { connectorsForWallets, darkTheme, lightTheme, RainbowKitProvider } from "@rainbow-me/rainbowkit";
import { injectedWallet } from "@rainbow-me/rainbowkit/wallets";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createConfig, http, WagmiProvider } from "wagmi";
import { Ant } from "./logo";
import type { SiteConfig } from "@/lib/site";

type Theme = "light" | "dark";
const Site = createContext<SiteConfig | null>(null);
const ThemeContext = createContext<{ theme: Theme; toggle: () => void }>({ theme: "light", toggle: () => {} });
export const useSite = () => useContext(Site)!;
export const useTheme = () => useContext(ThemeContext);

const WalletAvatar = ({ address, size }: { address: string; size: number }) => (
  <span className="grid place-items-center bg-accent text-[#17130f]" style={{ width: size, height: size, rotate: `${parseInt(address.slice(2, 4), 16)}deg` }}><Ant className="size-3/5" /></span>
);

export function Providers({ site, children }: { site: SiteConfig; children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: 1, refetchOnWindowFocus: false } } }));
  const config = useMemo(() => {
    const chain = chains[site.chainId];
    const connectors = connectorsForWallets([{ groupName: "Browser wallets", wallets: [injectedWallet] }], { appName: "ANTPROOF", projectId: "injected-only" });
    return createConfig({ chains: [chain], connectors, transports: { [chain.id]: http("/api/rpc", { batch: true }) } as never, ssr: true });
  }, [site.chainId]);

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
    const track = (event: PointerEvent) => {
      const glass = (event.target as Element | null)?.closest?.<HTMLElement>(".glass");
      if (!glass) return;
      const box = glass.getBoundingClientRect();
      glass.style.setProperty("--x", `${event.clientX - box.left}px`);
      glass.style.setProperty("--y", `${event.clientY - box.top}px`);
    };
    document.addEventListener("pointermove", track, { passive: true });
    return () => document.removeEventListener("pointermove", track);
  }, []);

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("antproof-theme", next);
    setTheme(next);
  };
  const kit = (theme === "dark" ? darkTheme : lightTheme)({ accentColor: theme === "dark" ? "#e07b52" : "#d66f47", accentColorForeground: "#17130f", borderRadius: "medium", fontStack: "system" });
  kit.fonts.body = "var(--font-text)";
  kit.colors.modalBackground = "var(--surface)";
  kit.colors.modalText = "var(--ink)";
  kit.colors.modalTextSecondary = "var(--ink-2)";
  kit.colors.modalBorder = "var(--line)";
  kit.colors.menuItemBackground = "var(--raised)";

  return (
    <Site value={site}>
      <ThemeContext value={{ theme, toggle }}>
        <MotionConfig reducedMotion="user">
          <WagmiProvider config={config}>
            <QueryClientProvider client={queryClient}>
              <RainbowKitProvider theme={kit} modalSize="compact" avatar={WalletAvatar}>{children}</RainbowKitProvider>
            </QueryClientProvider>
          </WagmiProvider>
        </MotionConfig>
      </ThemeContext>
    </Site>
  );
}
