import type { Model, Wing } from "@/lib/envelope/envelope";
import { wingProfile } from "@/lib/envelope/envelope";
import { sideNames } from "./WingCard";

export const WING_COLOURS: readonly string[] = [
  "#2f6f4e",
  "#3c6e9e",
  "#9a6b2f",
  "#7a4f8f",
  "#a14646",
  "#3e8a87",
  "#6b6b2f",
  "#4d5b6b",
];
const fmt = (n: number) => Math.round(n).toLocaleString("en-GB");

/** Plan view: x to the right, y downwards - the same way round as the drawings. */
export function PlanSketch({ model }: { model: Model }) {
  const xs: number[] = [],
    ys: number[] = [];
  model.wings.forEach((w) => {
    const [lx, ly] = w.ridgeAlong === "x" ? [w.length, w.width] : [w.width, w.length];
    xs.push(w.x, w.x + lx);
    ys.push(w.y, w.y + ly);
  });
  model.boxes.forEach((b) => {
    xs.push(b.x0, b.x1);
    ys.push(b.y0, b.y1);
  });
  if (!xs.length) return <EmptySketch text="Add a wing to see the plan" />;
  const pad = 1200;
  const minX = Math.min(...xs) - pad,
    maxX = Math.max(...xs) + pad,
    minY = Math.min(...ys) - pad,
    maxY = Math.max(...ys) + pad;
  const w = maxX - minX,
    h = maxY - minY;
  const fs = Math.max(w, h) / 60;
  return (
    <svg
      viewBox={`${minX} ${minY} ${w} ${h}`}
      className="h-auto w-full"
      role="img"
      aria-label="Plan sketch of the wings"
    >
      <defs>
        <pattern
          id="hatch"
          width={fs * 0.8}
          height={fs * 0.8}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line x1="0" y1="0" x2="0" y2={fs * 0.8} stroke="#b3261e" strokeWidth={fs * 0.12} />
        </pattern>
      </defs>
      {model.wings.map((wg, i) => {
        const c = wingColour(i);
        const [lx, ly] = wg.ridgeAlong === "x" ? [wg.length, wg.width] : [wg.width, wg.length];
        const names = sideNames(wg);
        const cx = wg.x + lx / 2,
          cy = wg.y + ly / 2;
        return (
          <g key={wg.id}>
            <rect
              x={wg.x}
              y={wg.y}
              width={lx}
              height={ly}
              fill={c}
              fillOpacity={0.14}
              stroke={c}
              strokeWidth={fs * 0.12}
            />
            {wg.ridgeAlong === "x" ? (
              <line
                x1={wg.x}
                x2={wg.x + lx}
                y1={cy}
                y2={cy}
                stroke={c}
                strokeDasharray={`${fs} ${fs / 2}`}
                strokeWidth={fs * 0.08}
              />
            ) : (
              <line
                y1={wg.y}
                y2={wg.y + ly}
                x1={cx}
                x2={cx}
                stroke={c}
                strokeDasharray={`${fs} ${fs / 2}`}
                strokeWidth={fs * 0.08}
              />
            )}
            <text
              x={cx}
              y={cy - fs * 0.5}
              fontSize={fs}
              textAnchor="middle"
              fill={c}
              fontWeight={600}
            >
              {wg.name}
            </text>
            <text x={cx} y={cy + fs * 1.2} fontSize={fs * 0.8} textAnchor="middle" fill="#444">
              {fmt(lx)} × {fmt(ly)}
            </text>
            {wg.ridgeAlong === "x" ? (
              <>
                <text x={cx} y={wg.y + fs * 1.1} fontSize={fs * 0.75} textAnchor="middle" fill={c}>
                  A
                </text>
                <text
                  x={cx}
                  y={wg.y + ly - fs * 0.4}
                  fontSize={fs * 0.75}
                  textAnchor="middle"
                  fill={c}
                >
                  B
                </text>
              </>
            ) : (
              <>
                <text x={wg.x + fs * 0.5} y={cy} fontSize={fs * 0.75} fill={c}>
                  A
                </text>
                <text
                  x={wg.x + lx - fs * 0.5}
                  y={cy}
                  fontSize={fs * 0.75}
                  textAnchor="end"
                  fill={c}
                >
                  B
                </text>
              </>
            )}
            <title>{`${wg.name}: ${names.a} / ${names.b}`}</title>
          </g>
        );
      })}
      {model.boxes.map((b) => (
        <g key={b.id}>
          <rect
            x={Math.min(b.x0, b.x1)}
            y={Math.min(b.y0, b.y1)}
            width={Math.abs(b.x1 - b.x0)}
            height={Math.abs(b.y1 - b.y0)}
            fill={b.kind === "remove" ? "url(#hatch)" : b.kind === "void" ? "none" : "#2f6f4e"}
            fillOpacity={b.kind === "remove" ? 0.7 : 0.25}
            stroke={b.kind === "remove" ? "#b3261e" : b.kind === "void" ? "#666666" : "#2f6f4e"}
            strokeDasharray={`${fs / 2} ${fs / 3}`}
            strokeWidth={fs * 0.1}
          />
          <title>{b.name}</title>
        </g>
      ))}
      <g>
        <line
          x1={minX + pad / 2}
          x2={minX + pad / 2 + 1000}
          y1={maxY - pad / 2}
          y2={maxY - pad / 2}
          stroke="#222"
          strokeWidth={fs * 0.15}
        />
        <text x={minX + pad / 2} y={maxY - pad / 2 - fs * 0.4} fontSize={fs * 0.75} fill="#222">
          1 m
        </text>
        <circle cx={0} cy={0} r={fs * 0.25} fill="#222" />
        <text x={fs * 0.4} y={-fs * 0.4} fontSize={fs * 0.7} fill="#222">
          0,0
        </text>
      </g>
    </svg>
  );
}

/** Cross-section of one wing, side A on the left. */
export function SectionSketch({
  wing,
  colour,
  storeys,
}: {
  wing: Wing;
  colour: string;
  storeys: Model["storeys"];
}) {
  let prof: [number, number][];
  try {
    prof = wingProfile(wing);
  } catch {
    return <EmptySketch text="Needs a ceiling height or a pitch" />;
  }
  const apex = Math.max(...prof.map((p) => p[1]));
  const W = wing.width,
    H = apex;
  const fs = Math.max(W, H) / 16;
  const padX = fs * 3.2,
    padTop = fs * 1.6,
    padBot = fs * 1.6;
  const vw = W + padX * 2,
    vh = H + padTop + padBot;
  const top = (u: number) =>
    Math.max(...prof.filter((p) => Math.abs(p[0] - u) < 1e-6).map((p) => p[1]));
  const pts = prof.map(([u, z]) => `${u.toFixed(1)},${(-z).toFixed(1)}`).join(" ");
  const names = sideNames(wing);
  return (
    <figure className="space-y-1">
      <svg
        viewBox={`${-padX} ${-H - padTop} ${vw} ${vh}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Section through ${wing.name}`}
      >
        {storeys
          .filter((s) => s.level > 0 && s.level < H)
          .map((s) => (
            <line
              key={s.name}
              x1={0}
              x2={W}
              y1={-s.level}
              y2={-s.level}
              stroke="#888"
              strokeDasharray={`${fs / 2} ${fs / 3}`}
              strokeWidth={fs * 0.05}
            />
          ))}
        <polygon
          points={pts}
          fill={colour}
          fillOpacity={0.15}
          stroke={colour}
          strokeWidth={fs * 0.09}
        />
        <text x={-fs * 0.3} y={-top(0) / 2} fontSize={fs * 0.7} textAnchor="end" fill="#333">
          {fmt(top(0))}
        </text>
        <text x={W + fs * 0.3} y={-top(W) / 2} fontSize={fs * 0.7} fill="#333">
          {fmt(top(W))}
        </text>
        <text x={W / 2} y={-apex - fs * 0.35} fontSize={fs * 0.7} textAnchor="middle" fill="#333">
          {fmt(apex)}
        </text>
        <text x={W / 2} y={fs * 0.95} fontSize={fs * 0.7} textAnchor="middle" fill="#333">
          {fmt(W)}
        </text>
        <text x={0} y={fs * 0.95} fontSize={fs * 0.6} fill={colour}>
          A
        </text>
        <text x={W} y={fs * 0.95} fontSize={fs * 0.6} textAnchor="end" fill={colour}>
          B
        </text>
      </svg>
      <figcaption className="text-center text-xs text-muted-foreground">
        {wing.name} — {names.a} left, {names.b} right (mm above ground floor)
      </figcaption>
    </figure>
  );
}

function EmptySketch({ text }: { text: string }) {
  return (
    <div className="flex h-32 items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground">
      {text}
    </div>
  );
}

export const wingColour = (i: number) => WING_COLOURS[i % WING_COLOURS.length] ?? "#2f6f4e";
