import type { Metadata } from "next";
import { Bodoni_Moda, IBM_Plex_Mono, Instrument_Sans } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { WalletProvider } from "@/components/Wallets";
import "./globals.css";
import "./quorrel.css";

const display = Bodoni_Moda({ subsets: ["latin"], weight: ["500", "700"], variable: "--ff-display" });
const body = Instrument_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--ff-body" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--ff-mono" });

export const metadata: Metadata = {
  title: "Quorrel: who answers for this agent",
  description:
    "Quorrel shows any Ethereum contract or agent that a verified, answerable person stands behind an agent, from a Concordium identity, without revealing who they are.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <WalletProvider>
          <SiteHeader />
          <main>{children}</main>
          <footer className="site-footer">
            <div className="wrap">
              Quorrel runs on Concordium testnet and Base Sepolia. A mark means a verified person answers for the agent; it is
              not an endorsement of what the agent does.
            </div>
          </footer>
        </WalletProvider>
      </body>
    </html>
  );
}
