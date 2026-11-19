// One struck hallmark. The shape encodes the kind of mark, so it reads even without the caption.
export type PunchKind = "owner" | "verifiedBy" | "traceable" | "validTo";

const SHAPES: Record<PunchKind, React.ReactNode> = {
  owner: <path d="M20 8h110l-8 64-47 14-47-14z" />,
  verifiedBy: <ellipse cx="75" cy="46" rx="62" ry="38" />,
  traceable: <rect x="14" y="10" width="122" height="72" />,
  validTo: <path d="M30 8h90l22 22v32l-22 22H30L8 62V30z" />,
};

interface Props {
  kind: PunchKind;
  value: string;
  title: string;
  caption: string;
  revoked?: boolean;
}

export function Punch({ kind, value, title, caption, revoked = false }: Props) {
  const gradId = `bev-${kind}`;
  const size = value.length > 4 ? 22 : value.length > 2 ? 26 : 30;
  return (
    <div className={revoked ? "punch punch-revoked" : "punch"}>
      <svg viewBox="0 0 150 92" role="img" aria-label={`${title}: ${value}${revoked ? ", revoked" : ""}`}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--punch-top)" />
            <stop offset="1" stopColor="var(--punch-bottom)" />
          </linearGradient>
        </defs>
        <g fill={`url(#${gradId})`}>{SHAPES[kind]}</g>
        <text
          x="75"
          y={46 + size * 0.34}
          textAnchor="middle"
          fontFamily="var(--font-display)"
          fontWeight="700"
          fontSize={size}
          fill="var(--silver)"
        >
          {value}
        </text>
        {revoked && <line x1="10" y1="84" x2="140" y2="8" stroke="var(--revoked)" strokeWidth="5" />}
      </svg>
      <h3>{title}</h3>
      <p>{caption}</p>
    </div>
  );
}
