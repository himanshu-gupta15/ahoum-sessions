import type { ReactNode } from "react";
import type { Category } from "../api/types";

/**
 * Sessions without a photo get a drawing based on their category: rings for
 * meditation, arcs for yoga, waves for breath, and so on. The id shifts the
 * composition, so two sessions in one category do not look identical.
 */
const range = (count: number) => Array.from({ length: count }, (_, index) => index);

const ART: Record<Category, { background: string; draw: (seed: number) => ReactNode }> = {
  meditation: {
    background: "#0b4a57",
    draw: () => (
      <g fill="none" stroke="#f4b03e" strokeWidth="2">
        {range(12).map((i) => {
          const angle = (i * Math.PI) / 6;
          return (
            <circle key={i} cx={200 + 46 * Math.cos(angle)} cy={125 + 46 * Math.sin(angle)} r="46" />
          );
        })}
        <circle cx="200" cy="125" r="9" fill="#f4b03e" />
      </g>
    ),
  },
  yoga: {
    background: "#efa63a",
    draw: () => (
      <g fill="none" strokeWidth="13">
        {range(6).map((i) => (
          <path
            key={i}
            d={`M ${200 - 30 - i * 24} 260 A ${30 + i * 24} ${30 + i * 24} 0 0 1 ${230 + i * 24} 260`}
            stroke={i % 2 ? "#fff3d9" : "#8f2f1b"}
          />
        ))}
      </g>
    ),
  },
  breathwork: {
    background: "#bfe0de",
    draw: () => (
      <g fill="none" stroke="#0e6373" strokeWidth="3">
        {range(9).map((i) => {
          const height = 8 + i * 6;
          return (
            <path
              key={i}
              opacity={0.35 + i * 0.07}
              d={`M -100 ${40 + i * 21} ${range(5)
                .map((n) => `q 60 ${n % 2 ? height : -height} 120 0`)
                .join(" ")}`}
            />
          );
        })}
      </g>
    ),
  },
  sound: {
    background: "#46233f",
    draw: () => (
      <g fill="none" strokeWidth="2.5">
        {range(9).map((i) => (
          <circle key={`a${i}`} cx="130" cy="150" r={14 + i * 19} stroke="#f0a58f" opacity={1 - i * 0.09} />
        ))}
        {range(9).map((i) => (
          <circle key={`b${i}`} cx="285" cy="100" r={14 + i * 19} stroke="#f4b03e" opacity={1 - i * 0.09} />
        ))}
      </g>
    ),
  },
  astrology: {
    background: "#1a2747",
    draw: (seed) => {
      const points = range(8).map((i) => [50 + i * 43, 60 + (((i + 1) * 67 + seed * 31) % 130)]);
      return (
        <g>
          <circle cx="200" cy="125" r="104" fill="none" stroke="#5f78b5" strokeDasharray="2 9" strokeWidth="2" />
          <polyline
            points={points.map((point) => point.join(",")).join(" ")}
            fill="none"
            stroke="#8ea5dc"
            strokeWidth="1.5"
          />
          {points.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 3 ? 4 : 8} fill="#f7d58a" />
          ))}
        </g>
      );
    },
  },
  coaching: {
    background: "#dd6b52",
    draw: () => (
      <g>
        <circle cx="160" cy="125" r="78" fill="#ffd9a0" />
        <circle cx="240" cy="125" r="78" fill="#7d2438" opacity="0.88" />
        <path d="M200 58 a78 78 0 0 1 0 134 a78 78 0 0 1 0 -134" fill="#fff4e4" />
      </g>
    ),
  },
};

interface Props {
  session: { id: number; category: Category; cover_image: string | null };
  className?: string;
}

export function SessionCover({ session, className = "" }: Props) {
  if (session.cover_image) {
    return <img src={session.cover_image} alt="" loading="lazy" className={`object-cover ${className}`} />;
  }
  const { background, draw } = ART[session.category];
  return (
    <svg
      viewBox="0 0 400 250"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      className={className}
      style={{ background }}
    >
      <g transform={`rotate(${((session.id * 17) % 21) - 10} 200 125)`}>{draw(session.id)}</g>
    </svg>
  );
}
