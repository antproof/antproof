"use client";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { Wallet } from "lucide-react";
import { Button } from "./ui";

export function WalletButton({ small = true, tone = "accent", className }: { small?: boolean; tone?: "accent" | "plain"; className?: string }) {
  return (
    <ConnectButton.Custom>
      {({ account, chain, mounted, openAccountModal, openChainModal, openConnectModal }) => {
        if (!mounted || !account || !chain) return <Button tone={tone} small={small} className={className} onClick={openConnectModal} disabled={!mounted}><Wallet size={16} strokeWidth={1.75} />Connect</Button>;
        if (chain.unsupported) return <Button tone="accent" small={small} className={className} onClick={openChainModal}>Switch network</Button>;
        return <Button small={small} className={className} onClick={openAccountModal}><span className="size-2 rounded-full bg-pass" /><span className="font-mono text-[13px]">{account.displayName}</span></Button>;
      }}
    </ConnectButton.Custom>
  );
}
