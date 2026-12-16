export function LineChart({
  points,
  unit,
  caption,
}: {
  points: { label: string; value: number | null }[];
  unit?: string;
  caption: string;
}) {
  const known = points.flatMap((point) => (point.value === null ? [] : [point.value]));
  if (known.length === 0) return <p className="muted">Nothing in this range yet.</p>;
  const min = Math.min(...known);
  const max = Math.max(...known);
  const span = max - min || 1;
  const width = 320;
  const height = 150;
  const pad = 16;
  const coords = points.map((point, index) => {
    if (point.value === null) return null;
    const x = pad + (index / Math.max(points.length - 1, 1)) * (width - pad * 2);
    const y = pad + (1 - (point.value - min) / span) * (height - pad * 2);
    return { ...point, x, y };
  });
  const commands: string[] = [];
  let pen = false;
  for (const point of coords) {
    if (!point) {
      pen = false;
      continue;
    }
    commands.push(`${pen ? "L" : "M"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`);
    pen = true;
  }
  const path = commands.join(" ");
  const last = [...coords].reverse().find(Boolean);
  return (
    <figure>
      <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={caption}>
        <path d={path} fill="none" stroke="#275f90" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {coords.map((point, index) => point ? <circle key={index} cx={point.x} cy={point.y} r="3.5" fill="#275f90" /> : null)}
        {last ? <text x={width - pad} y="14" textAnchor="end" fontSize="12" fill="#5c6b7c">{last.value}{unit ? ` ${unit}` : ""}</text> : null}
      </svg>
      <figcaption className="fine">{caption}. Low {min}{unit ? ` ${unit}` : ""}, high {max}{unit ? ` ${unit}` : ""}.</figcaption>
    </figure>
  );
}

export function Meter({ label, value, goal, unit }: { label: string; value: number; goal: number | null; unit: string }) {
  const width = goal && goal > 0 ? Math.min(100, Math.round((value / goal) * 100)) : 0;
  return (
    <div className="card stat">
      <span>{label}</span>
      <b>{value.toLocaleString("en-US")}</b>
      <span>{goal ? `of ${goal.toLocaleString("en-US")} ${unit}` : unit}</span>
      {goal ? <div className="bar" aria-hidden="true"><i style={{ width: `${width}%` }} /></div> : null}
    </div>
  );
}
