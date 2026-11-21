"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { adapterMode, usingMock } from "@/lib/adapters";

const NAV = [
  { href: "/", label: "Check an agent" },
  { href: "/answerable", label: "Make my agent answerable" },
  { href: "/bounty", label: "Bounty board" },
  { href: "/atlas", label: "Atlas" },
  { href: "/developers", label: "Developers" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      {usingMock && (
        <div className="sample-banner">
          <div className="wrap">
            {adapterMode === "live-reads"
              ? "Agent checks read live from Base Sepolia and Concordium testnet. Wallet steps and the bounty board are simulated until the contracts are deployed."
              : "Preview with sample data. No wallet or chain is touched yet; every transaction link is a placeholder."}
          </div>
        </div>
      )}
      <header className="site-header" style={{ position: "relative" }}>
        <div className="wrap">
          <Link href="/" className="brand">
            Quorrel
          </Link>
          <nav id="main-nav" aria-label="Main" className={open ? "site-nav open" : "site-nav"}>
            {/* The current-page marker needs the URL, which only exists at request time. */}
            <Suspense fallback={<NavLinks current={null} onNavigate={close} />}>
              <CurrentNavLinks onNavigate={close} />
            </Suspense>
          </nav>
          <span className="net-note">Concordium testnet and Base Sepolia</span>
          <button
            type="button"
            className="btn menu-toggle"
            aria-expanded={open}
            aria-controls="main-nav"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </header>
    </>
  );
}

function CurrentNavLinks({ onNavigate }: { onNavigate: () => void }) {
  return <NavLinks current={usePathname()} onNavigate={onNavigate} />;
}

function NavLinks({ current, onNavigate }: { current: string | null; onNavigate: () => void }) {
  const isCurrent = (href: string) =>
    current !== null && (href === "/" ? current === "/" || current.startsWith("/agents") : current.startsWith(href));
  return (
    <>
      {NAV.map((n) => (
        <Link key={n.href} href={n.href} aria-current={isCurrent(n.href) ? "page" : undefined} onClick={onNavigate}>
          {n.label}
        </Link>
      ))}
    </>
  );
}
