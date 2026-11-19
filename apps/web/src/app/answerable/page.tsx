import { Onboarding } from "./Onboarding";

export const metadata = { title: "Make my agent answerable · Quorrel" };

export default function AnswerablePage() {
  return (
    <div className="wrap">
      <section className="hero" style={{ paddingBottom: 8 }}>
        <h1 className="h1" style={{ maxWidth: "16ch" }}>
          Make your agent answerable without naming yourself.
        </h1>
        <p className="lead">
          Bind your agent&apos;s Ethereum key to your verified Concordium identity. Quorrel then writes four marks on the
          agent&apos;s own ERC-8004 record on Base, where any contract can read them.
        </p>
      </section>
      <Onboarding />
    </div>
  );
}
