// Decorative line-art for the gradient signal cards. All aria-hidden.

export function Rings() {
  return (
    <svg className="decor decor-rings" viewBox="0 0 200 200" aria-hidden="true">
      {[90, 70, 52, 36].map((r) => (
        <circle key={r} cx="100" cy="100" r={r} fill="none" stroke="currentColor" strokeOpacity={0.22} />
      ))}
      <circle className="pulse" cx="100" cy="100" r="22" fill="none" stroke="currentColor" strokeOpacity={0.5} />
      <circle cx="100" cy="100" r="17" fill="var(--lime)" />
      <circle cx="100" cy="100" r="6" fill="#7a2e44" />
    </svg>
  );
}

export function Waves() {
  return (
    <svg className="decor decor-waves" viewBox="0 0 320 110" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          d={`M0 ${80 - i * 4} C 60 ${100 - i * 10}, 90 ${20 + i * 8}, 160 ${55 + i * 3} S 270 ${10 + i * 12}, 310 ${30 + i * 2}`}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.55 - i * 0.1}
          strokeWidth="1.2"
        />
      ))}
      <circle cx="310" cy="30" r="4.5" fill="var(--lime)" />
    </svg>
  );
}

export function Orbit() {
  return (
    <svg className="decor decor-orbit" viewBox="0 0 260 140" aria-hidden="true">
      {[-18, -6, 8, 20].map((rot) => (
        <ellipse
          key={rot}
          cx="120"
          cy="72"
          rx="92"
          ry="38"
          transform={`rotate(${rot} 120 72)`}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.45}
        />
      ))}
      <line x1="120" y1="72" x2="250" y2="44" stroke="currentColor" strokeOpacity={0.3} />
      <circle cx="210" cy="52" r="2.5" fill="currentColor" fillOpacity={0.8} />
      <circle cx="66" cy="84" r="5" fill="var(--lime)" />
    </svg>
  );
}

/** Ruler ticks with a marker; position is 0..1 along the scale. */
export function Ticks({ position }: { position: number }) {
  const count = 30;
  const marker = Math.round(Math.min(1, Math.max(0, position)) * (count - 1));
  return (
    <svg className="decor-ticks" viewBox="0 0 300 34" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <line
          key={i}
          x1={5 + i * 10}
          x2={5 + i * 10}
          y1={i === marker ? 0 : i % 5 === 0 ? 8 : 12}
          y2="24"
          stroke="currentColor"
          strokeOpacity={i === marker ? 1 : 0.45}
          strokeWidth={i === marker ? 2 : 1}
        />
      ))}
      <line x1="0" x2="300" y1="33" y2="33" stroke="currentColor" strokeOpacity={0.45} />
    </svg>
  );
}
