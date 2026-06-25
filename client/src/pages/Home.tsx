import { useState, useEffect, useCallback } from "react";
import * as RadixTabs from "@radix-ui/react-tabs";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  ScatterChart,
  Scatter,
  CartesianGrid,
  ComposedChart,
  Area,
  Line,
  LineChart,
} from "recharts";

// ── Types ───────────────────────────────────────────────────────────────────
interface AnalysisData {
  info: {
    total_rows: number;
    total_columns: number;
    missing_values: Record<string, number>;
  };
  head: Record<string, unknown>[];
  describe: Record<string, Record<string, number>>;
  value_counts: Record<string, Record<string, number>>;
  univariate: {
    os_bar: { name: string; count: number }[];
    os_pie: { name: string; value: number }[];
    price_histogram: { range: string; count: number }[];
    price_distplot: {
      histogram: { price: number; count: number }[];
      kde: { price: number; density: number }[];
    };
    price_skewness: number;
  };
  bivariate: {
    clock_ghz_price_scatter: { clock_ghz: number; price: number }[];
    clock_ghz_price_hue: { clock_ghz: number; price: number; rating_bucket: string }[];
    clock_ghz_price_line: { clock_ghz: number; avg_price: number }[];
    os_price_boxplot: Record<
      string,
      { min: number; q1: number; median: number; q3: number; max: number; count: number }
    >;
  };
  multivariate: {
    correlation_matrix: Record<string, Record<string, number>>;
    pairplot: Record<string, { [key: string]: number }[]>;
  };
  price_correlations: Record<string, number>;
}

// ── Palette ─────────────────────────────────────────────────────────────────
const COLORS = [
  "#4f46e5","#7c3aed","#2563eb","#0891b2","#059669",
  "#d97706","#dc2626","#be185d","#65a30d","#0284c7",
  "#7c2d12","#6b21a8","#166534","#1e3a5f","#713f12",
];

const TOOLTIP_STYLE = {
  backgroundColor: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: "8px",
  fontSize: 11,
  fontFamily: "'JetBrains Mono', monospace",
};

// ── Helpers ──────────────────────────────────────────────────────────────────
const fmt = (n: number | null | undefined, decimals = 0) => {
  if (n == null || isNaN(n)) return "—";
  return n.toLocaleString("en-IN", { maximumFractionDigits: decimals });
};

const fmtPrice = (n: number) => `₹${fmt(n)}`;

// ── Sub-components ────────────────────────────────────────────────────────────
function CardWrapper({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="chart-card">
      <div style={{ marginBottom: "0.6rem" }}>
        <h3 style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 600, fontSize: "0.95rem", color: "var(--foreground)" }}>
          {title}
        </h3>
        {sub && <p style={{ fontSize: "0.75rem", color: "var(--muted-foreground)", marginTop: "0.15rem" }}>{sub}</p>}
      </div>
      {children}
    </div>
  );
}

// ── Boxplot SVG ───────────────────────────────────────────────────────────────
function BoxplotSVG({ data }: { data: AnalysisData["bivariate"]["os_price_boxplot"] }) {
  const entries = Object.entries(data).sort((a, b) => a[1].median - b[1].median);
  const allVals = entries.flatMap(([, v]) => [v.min, v.max]);
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const range = maxVal - minVal || 1;

  const W = 700, H = 320, PAD_L = 100, PAD_R = 20, PAD_T = 20, PAD_B = 40;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const barH = Math.max(8, Math.floor(plotH / entries.length) - 6);
  const toX = (v: number) => PAD_L + ((v - minVal) / range) * plotW;
  const toY = (i: number) => PAD_T + i * (plotH / entries.length) + (plotH / entries.length - barH) / 2;

  const ticks = 5;
  const tickVals = Array.from({ length: ticks }, (_, i) => minVal + (range / (ticks - 1)) * i);

  return (
    <div style={{ overflowX: "auto" }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", minWidth: 400, fontFamily: "'Inter',sans-serif" }}>
        {/* grid lines */}
        {tickVals.map((v, i) => (
          <g key={i}>
            <line x1={toX(v)} y1={PAD_T} x2={toX(v)} y2={H - PAD_B} stroke="var(--border)" strokeWidth={1} />
            <text x={toX(v)} y={H - PAD_B + 14} textAnchor="middle" fontSize={9} fill="var(--muted-foreground)">
              {(v / 1000).toFixed(0)}k
            </text>
          </g>
        ))}
        <text x={W / 2} y={H - 4} textAnchor="middle" fontSize={10} fill="var(--muted-foreground)">
          Price (₹)
        </text>
        {entries.map(([os, v], i) => {
          const y = toY(i);
          const cy = y + barH / 2;
          return (
            <g key={os}>
              <text x={PAD_L - 6} y={cy + 4} textAnchor="end" fontSize={9} fill="var(--foreground)">
                {os.replace("Android v", "v")}
              </text>
              {/* whiskers */}
              <line x1={toX(v.min)} y1={cy} x2={toX(v.q1)} y2={cy} stroke="#94a3b8" strokeWidth={1.5} />
              <line x1={toX(v.q3)} y1={cy} x2={toX(v.max)} y2={cy} stroke="#94a3b8" strokeWidth={1.5} />
              <line x1={toX(v.min)} y1={y + barH * 0.25} x2={toX(v.min)} y2={y + barH * 0.75} stroke="#94a3b8" strokeWidth={1.5} />
              <line x1={toX(v.max)} y1={y + barH * 0.25} x2={toX(v.max)} y2={y + barH * 0.75} stroke="#94a3b8" strokeWidth={1.5} />
              {/* IQR box */}
              <rect
                x={toX(v.q1)} y={y}
                width={toX(v.q3) - toX(v.q1)} height={barH}
                fill="oklch(0.55 0.15 260 / 0.18)"
                stroke="var(--primary)"
                strokeWidth={1.5}
                rx={2}
              />
              {/* median */}
              <line x1={toX(v.median)} y1={y} x2={toX(v.median)} y2={y + barH} stroke="var(--primary)" strokeWidth={2.5} />
            </g>
          );
        })}
      </svg>
      <div style={{ overflowX: "auto", marginTop: "0.5rem" }}>
        <table className="bp-table">
          <thead>
            <tr>
              <th>OS</th><th>Min</th><th>Q1</th><th>Median</th><th>Q3</th><th>Max</th><th>n</th>
            </tr>
          </thead>
          <tbody>
            {entries.map(([os, v]) => (
              <tr key={os}>
                <td>{os}</td>
                <td>{fmtPrice(v.min)}</td>
                <td>{fmtPrice(v.q1)}</td>
                <td>{fmtPrice(v.median)}</td>
                <td>{fmtPrice(v.q3)}</td>
                <td>{fmtPrice(v.max)}</td>
                <td>{v.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Heatmap ────────────────────────────────────────────────────────────────────
function CorrelationHeatmap({ matrix }: { matrix: Record<string, Record<string, number>> }) {
  const cols = Object.keys(matrix);
  const cellColor = (v: number) => {
    const abs = Math.abs(v);
    if (v > 0) return `oklch(${0.97 - abs * 0.3} ${abs * 0.1} 260)`;
    return `oklch(${0.97 - abs * 0.3} ${abs * 0.1} 40)`;
  };
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ borderCollapse: "collapse", fontSize: "0.7rem" }}>
        <thead>
          <tr>
            <th className="heatmap-cell" style={{ background: "var(--muted)" }}></th>
            {cols.map(c => (
              <th key={c} className="heatmap-cell" style={{ background: "var(--muted)", fontFamily: "'Inter',sans-serif", fontWeight: 600 }}>
                {c.replace(/_/g, " ")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cols.map(row => (
            <tr key={row}>
              <td className="heatmap-cell" style={{ background: "var(--muted)", fontWeight: 600, fontFamily: "'Inter',sans-serif" }}>
                {row.replace(/_/g, " ")}
              </td>
              {cols.map(col => {
                const v = matrix[row][col];
                return (
                  <td key={col} className="heatmap-cell" style={{ background: cellColor(v) }}>
                    {v.toFixed(2)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Mini histogram SVG for pairplot diagonal ─────────────────────────────────
function MiniHistSVG({ values }: { values: number[] }) {
  const bins = 12;
  const min = Math.min(...values), max = Math.max(...values);
  const step = (max - min) / bins || 1;
  const counts = Array(bins).fill(0);
  values.forEach(v => {
    const i = Math.min(bins - 1, Math.floor((v - min) / step));
    counts[i]++;
  });
  const maxC = Math.max(...counts) || 1;
  const W = 100, H = 70;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "100%", display: "block" }}>
      {counts.map((c, i) => {
        const bw = W / bins;
        const bh = (c / maxC) * (H - 8);
        return (
          <rect key={i} x={i * bw + 0.5} y={H - 8 - bh} width={bw - 1} height={bh}
            fill="oklch(0.55 0.15 260 / 0.65)" />
        );
      })}
    </svg>
  );
}

// ── Pairplot Matrix ────────────────────────────────────────────────────────────
function PairplotMatrix({ pairplot }: { pairplot: Record<string, { [k: string]: number }[]> }) {
  const cols = ["price", "rating", "clock_ghz", "battery_mah", "fast_charge_w"];
  const [hovered, setHovered] = useState<{ key: string; c1: string; c2: string } | null>(null);

  // Collect values for each column from ALL pairs that contain it — deduplicate by position
  const allValues: Record<string, number[]> = {};
  cols.forEach(c => { allValues[c] = []; });
  // Use price_vs_X pairs to get price, and X_vs_price to get X — each appears in one canonical pair
  cols.forEach(c1 => {
    cols.forEach(c2 => {
      if (c1 === c2) return;
      const key = `${c1}_vs_${c2}`;
      const rows = pairplot[key];
      if (!rows) return;
      // Only collect c1 values once (when c2 is the first other col)
      if (c2 === cols.find(x => x !== c1)) {
        rows.forEach(r => { if (r[c1] != null) allValues[c1].push(r[c1]); });
      }
    });
  });
  // Fallback: if any col still empty, pull from any pair containing it
  cols.forEach(c => {
    if (allValues[c].length > 0) return;
    for (const [key, rows] of Object.entries(pairplot)) {
      if (rows.length > 0 && rows[0][c] != null) {
        rows.forEach(r => { if (r[c] != null) allValues[c].push(r[c]); });
        break;
      }
    }
  });

  return (
    <>
      <div style={{
        display: "grid",
        gridTemplateColumns: `repeat(${cols.length}, 1fr)`,
        gap: "3px",
      }}>
        {cols.map((c1, i) =>
          cols.map((c2, j) => {
            const key = `${c1}_vs_${c2}`;
            if (i === j) {
              return (
                <div key={key} style={{
                  background: "oklch(0.96 0.008 260)",
                  borderRadius: 4, overflow: "hidden",
                  aspectRatio: "1",
                  display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "4px",
                }}>
                  <div style={{ fontSize: "0.55rem", fontWeight: 700, color: "var(--primary)", marginBottom: 2, textAlign: "center", fontFamily: "'Poppins',sans-serif" }}>
                    {c1.replace(/_/g, " ")}
                  </div>
                  {allValues[c1]?.length > 0 && <MiniHistSVG values={allValues[c1]} />}
                </div>
              );
            }
            const rows = pairplot[key] || [];
            const sample = rows.length > 150 ? rows.filter((_, idx) => idx % Math.ceil(rows.length / 150) === 0) : rows;
            return (
              <div
                key={key}
                onClick={() => setHovered({ key, c1, c2 })}
                style={{
                  background: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: 4, overflow: "hidden",
                  aspectRatio: "1", cursor: "zoom-in",
                }}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
                    <XAxis dataKey={c1} type="number" hide />
                    <YAxis dataKey={c2} type="number" hide />
                    <Scatter data={sample} fill="oklch(0.35 0.15 260 / 0.5)" r={1.5} isAnimationActive={false} />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            );
          })
        )}
      </div>

      {hovered && pairplot[hovered.key] && (
        <div className="pairplot-overlay" onClick={() => setHovered(null)}>
          <div style={{
            background: "var(--card)", borderRadius: 12, padding: "1.5rem",
            width: "min(520px, 90vw)", boxShadow: "0 30px 80px -10px rgba(0,0,0,0.3)"
          }}
            onClick={e => e.stopPropagation()}
          >
            <h4 style={{ fontFamily: "'Poppins',sans-serif", marginBottom: "0.75rem", fontSize: "0.95rem" }}>
              {hovered.c1.replace(/_/g," ")} vs {hovered.c2.replace(/_/g," ")}
            </h4>
            <ResponsiveContainer width="100%" height={280}>
              <ScatterChart margin={{ top: 10, right: 20, bottom: 30, left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey={hovered.c1} type="number" name={hovered.c1} tick={{ fontSize: 10 }}
                  label={{ value: hovered.c1.replace(/_/g," "), position: "insideBottom", offset: -15, fontSize: 10 }} />
                <YAxis dataKey={hovered.c2} type="number" name={hovered.c2} tick={{ fontSize: 10 }}
                  label={{ value: hovered.c2.replace(/_/g," "), angle: -90, position: "insideLeft", fontSize: 10 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Scatter data={pairplot[hovered.key]} fill="oklch(0.35 0.15 260 / 0.55)" r={2} isAnimationActive={false} />
              </ScatterChart>
            </ResponsiveContainer>
            <p style={{ fontSize: "0.75rem", color: "var(--muted-foreground)", marginTop: "0.5rem", textAlign: "center" }}>
              Click outside to close
            </p>
          </div>
        </div>
      )}
    </>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function Home() {
  const [data, setData] = useState<AnalysisData | null>(null);
  const [showTop12, setShowTop12] = useState(true);

  useEffect(() => {
    fetch("/analysis-data.json").then(r => r.json()).then(setData);
  }, []);

  const filterOs = useCallback((arr: { name: string; count?: number; value?: number }[]) => {
    if (!showTop12) return arr;
    return [...arr].sort((a, b) => (b.count ?? b.value ?? 0) - (a.count ?? a.value ?? 0)).slice(0, 12);
  }, [showTop12]);

  if (!data) {
    return (
      <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontFamily: "'Poppins',sans-serif", fontSize: "1.2rem", color: "var(--primary)" }}>
            Loading analysis…
          </div>
        </div>
      </div>
    );
  }

  const totalMissing = Object.values(data.info.missing_values).reduce((a, b) => a + b, 0);
  const medianPrice = data.describe["price"]?.["50%"] ?? 0;
  const topCorr = Object.entries(data.price_correlations)
    .filter(([, v]) => !isNaN(v))
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];

  // distplot: merge histogram + kde
  const distplotData = data.univariate.price_distplot.histogram.map(h => {
    const closest = data.univariate.price_distplot.kde.reduce((prev, curr) =>
      Math.abs(curr.price - h.price) < Math.abs(prev.price - h.price) ? curr : prev
    );
    return { price: h.price, count: h.count, density: closest.density };
  });

  // Hue scatter: group by rating_bucket string
  const HUE_COLORS: Record<string, string> = {
    "Low (≤70)": "#ef4444",
    "Mid (71-80)": "#eab308",
    "High (>80)": "#22c55e",
  };
  const hueGrouped = Object.entries(
    data.bivariate.clock_ghz_price_hue.reduce((acc, r) => {
      const key = r.rating_bucket;
      if (!acc[key]) acc[key] = [];
      acc[key].push(r);
      return acc;
    }, {} as Record<string, typeof data.bivariate.clock_ghz_price_hue>)
  );

  return (
    <div style={{ minHeight: "100vh", background: "var(--background)" }}>
      {/* ── Hero ──────────────────────────────────────────────────────── */}
      <div className="hero-bg" style={{ padding: "2.5rem 2rem 2rem" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem", marginBottom: "1.5rem" }}>
            <div>
              <div style={{ fontSize: "0.72rem", fontWeight: 600, color: "var(--accent)", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "0.3rem" }}>
                Exploratory Data Analysis
              </div>
              <h1 style={{ fontFamily: "'Poppins',sans-serif", fontSize: "2rem", fontWeight: 700, color: "var(--primary)", lineHeight: 1.15 }}>
                Indian Smartphone Market
              </h1>
              <p style={{ color: "var(--muted-foreground)", fontSize: "0.9rem", marginTop: "0.3rem" }}>
                {fmt(data.info.total_rows)} devices · {data.info.total_columns} features · cleaned &amp; analysed
              </p>
            </div>
            <div style={{ display: "flex", gap: "0.4rem" }}>
              <button className={`toggle-btn ${showTop12 ? "active" : ""}`} onClick={() => setShowTop12(true)}>
                Top 12
              </button>
              <button className={`toggle-btn ${!showTop12 ? "active" : ""}`} onClick={() => setShowTop12(false)}>
                All Values
              </button>
            </div>
          </div>

          <div className="grid-4" style={{ gap: "0.75rem" }}>
            <div className="kpi-card">
              <div className="kpi-value">{fmt(data.info.total_rows)}</div>
              <div className="kpi-label">Total Devices</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-value">{fmtPrice(medianPrice)}</div>
              <div className="kpi-label">Median Price</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-value">{data.univariate.price_skewness.toFixed(2)}</div>
              <div className="kpi-label">Price Skewness</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-value">{topCorr ? `${(topCorr[1] * 100).toFixed(0)}%` : "—"}</div>
              <div className="kpi-label">Top Price Predictor ({topCorr?.[0].replace(/_/g, " ")})</div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Tabs ──────────────────────────────────────────────────────── */}
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "1.5rem 2rem 4rem" }}>
        <RadixTabs.Root defaultValue="overview">
          <RadixTabs.List className="tab-list" style={{ marginBottom: "1.5rem" }}>
            {["overview","univariate","bivariate","multivariate","conclusion"].map(t => (
              <RadixTabs.Trigger key={t} value={t} className="tab-trigger">
                {t === "overview" ? "Data Overview"
                  : t === "univariate" ? "Univariate"
                  : t === "bivariate" ? "Bivariate"
                  : t === "multivariate" ? "Multivariate"
                  : "Conclusion"}
              </RadixTabs.Trigger>
            ))}
          </RadixTabs.List>

          {/* ═══ TAB 1: DATA OVERVIEW ════════════════════════════════════ */}
          <RadixTabs.Content value="overview">
            {/* head() */}
            <div style={{ marginBottom: "2rem" }}>
              <div className="section-heading">head() — Dataset Preview</div>
              <div className="table-scroll" style={{ borderRadius: 8, border: "1px solid var(--border)" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      {Object.keys(data.head[0]).map(c => <th key={c}>{c}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {data.head.map((row, i) => (
                      <tr key={i}>
                        {Object.keys(data.head[0]).map(c => (
                          <td key={c}>{row[c] == null ? "—" : String(row[c])}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="insight-box">
                <strong>What we learned:</strong> The dataset has {data.info.total_columns} columns covering hardware specs, pricing, OS, and connectivity. Models range from budget to flagship, with prices from ₹{fmt(data.describe.price?.min)} to ₹{fmt(data.describe.price?.max)}.
              </div>
            </div>

            {/* info() */}
            <div style={{ marginBottom: "2rem" }}>
              <div className="section-heading">info() — Structure Analysis</div>
              <div className="grid-2">
                <div className="chart-card" style={{ transform: "none" }}>
                  <h4 style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 600, fontSize: "0.85rem", marginBottom: "0.75rem" }}>Dataset Overview</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                    {[
                      ["Rows", fmt(data.info.total_rows)],
                      ["Columns", fmt(data.info.total_columns)],
                      ["Total missing", fmt(totalMissing)],
                    ].map(([label, val]) => (
                      <div key={label} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                        <span style={{ color: "var(--muted-foreground)" }}>{label}</span>
                        <span className="mono" style={{ fontWeight: 600 }}>{val}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="chart-card" style={{ transform: "none" }}>
                  <h4 style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 600, fontSize: "0.85rem", marginBottom: "0.75rem" }}>Missing Values per Column</h4>
                  <div className="scroll-body">
                    {Object.entries(data.info.missing_values).map(([col, cnt]) => (
                      <div key={col} style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.25rem", fontSize: "0.78rem" }}>
                        <span style={{ width: 140, flexShrink: 0, color: "var(--muted-foreground)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{col}</span>
                        <div style={{ flex: 1, height: 8, background: "var(--muted)", borderRadius: 4, overflow: "hidden" }}>
                          <div style={{
                            height: "100%",
                            width: `${Math.min(100, (cnt / data.info.total_rows) * 100)}%`,
                            background: cnt === 0 ? "#22c55e" : "var(--accent)",
                            borderRadius: 4,
                          }} />
                        </div>
                        <span className="mono" style={{ width: 28, textAlign: "right", flexShrink: 0 }}>{cnt}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="insight-box">
                <strong>What we learned:</strong> Most columns are complete. Columns like fast_charge_w ({data.info.missing_values["fast_charge_w"] ?? 0} missing), battery_mah ({data.info.missing_values["battery_mah"] ?? 0} missing), and memory card specs have the highest gaps, likely from budget devices that omit these features.
              </div>
            </div>

            {/* describe() */}
            <div style={{ marginBottom: "2rem" }}>
              <div className="section-heading">describe() — Statistical Analysis</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "0.75rem" }}>
                {Object.entries(data.describe).map(([col, stats]) => (
                  <div key={col} className="chart-card" style={{ transform: "none", fontSize: "0.78rem" }}>
                    <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 600, fontSize: "0.8rem", color: "var(--primary)", marginBottom: "0.5rem" }}>{col}</div>
                    {(["count","mean","std","min","25%","50%","75%","max"] as const).map(k => (
                      <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", padding: "0.1rem 0" }}>
                        <span style={{ color: "var(--muted-foreground)" }}>{k}</span>
                        <span className="mono">{stats[k] != null ? stats[k].toFixed(1) : "—"}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              <div className="insight-box">
                <strong>What we learned:</strong> Price has a mean of ₹{fmt(data.describe.price?.mean, 0)} but a median of ₹{fmt(data.describe.price?.["50%"], 0)}, indicating strong right skew from flagships. RAM peaks at {data.describe.ram_gb?.max}GB while most devices cluster around {data.describe.ram_gb?.["50%"]}GB.
              </div>
            </div>

            {/* value_counts() */}
            <div>
              <div className="section-heading">value_counts() — Frequency Analysis</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "0.75rem" }}>
                {Object.entries(data.value_counts).map(([col, counts]) => {
                  const total = Object.values(counts).reduce((a, b) => a + b, 0);
                  const entries = Object.entries(counts);
                  return (
                    <div key={col} className="chart-card" style={{ transform: "none" }}>
                      <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 600, fontSize: "0.8rem", color: "var(--primary)", marginBottom: "0.5rem" }}>
                        {col} <span className="stat-badge">{entries.length} values</span>
                      </div>
                      <div className="scroll-body">
                        {entries.map(([val, cnt]) => (
                          <div key={val} style={{ display: "flex", alignItems: "center", gap: "0.4rem", marginBottom: "0.2rem" }}>
                            <span style={{ fontSize: "0.75rem", width: 110, flexShrink: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{val}</span>
                            <div style={{ flex: 1, height: 7, background: "var(--muted)", borderRadius: 3, overflow: "hidden" }}>
                              <div style={{ height: "100%", width: `${(cnt / total) * 100}%`, background: "var(--primary)", borderRadius: 3 }} />
                            </div>
                            <span className="mono" style={{ fontSize: "0.72rem", width: 32, textAlign: "right" }}>{cnt}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="insight-box">
                <strong>What we learned:</strong> Android dominates the OS landscape. Most devices support dual SIM and 4G/5G networks. AMOLED displays are increasingly common in mid-range segments.
              </div>
            </div>
          </RadixTabs.Content>

          {/* ═══ TAB 2: UNIVARIATE ════════════════════════════════════════ */}
          <RadixTabs.Content value="univariate">
            <div className="grid-2">
              {/* Bar chart */}
              <CardWrapper title="OS Distribution — Bar Chart" sub="Count of devices per Android version">
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={filterOs(data.univariate.os_bar)} margin={{ top: 5, right: 10, bottom: 60, left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-35} textAnchor="end" interval={0} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
                <div className="insight-box">
                  <strong>What we learned:</strong> Android v{filterOs(data.univariate.os_bar)[0]?.name.replace(/Android v/,"")} leads with {filterOs(data.univariate.os_bar)[0]?.count} devices. Newer Android versions are gaining ground, reflecting the market's upgrade cycle.
                </div>
              </CardWrapper>

              {/* Pie chart */}
              <CardWrapper title="OS Distribution — Pie Chart" sub="Market share by Android version">
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={filterOs(data.univariate.os_pie)}
                      dataKey="value"
                      nameKey="name"
                      cx="50%" cy="50%"
                      outerRadius={110}
                      label={({ name, percent }) => `${name.replace("Android v","v")} ${(percent * 100).toFixed(0)}%`}
                      labelLine={true}
                    >
                      {filterOs(data.univariate.os_pie).map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="insight-box">
                  <strong>What we learned:</strong> The OS market is fragmented across versions, with recent Android releases commanding the majority share among listed devices.
                </div>
              </CardWrapper>

              {/* Histogram */}
              <CardWrapper title="Price Distribution — Histogram" sub={`Skewness: ${data.univariate.price_skewness.toFixed(2)} (strong right-skew)`}>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={data.univariate.price_histogram} margin={{ top: 5, right: 10, bottom: 20, left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="range" tick={{ fontSize: 9 }} angle={-30} textAnchor="end" interval={0} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" fill="oklch(0.65 0.18 40)" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
                <div className="insight-box">
                  <strong>What we learned:</strong> Skewness of {data.univariate.price_skewness.toFixed(2)} confirms a heavy right tail — most phones are budget-friendly (₹{fmt(data.describe.price?.["25%"], 0)}–₹{fmt(data.describe.price?.["50%"], 0)}) with a long premium tail reaching ₹{fmt(data.describe.price?.max)}.
                </div>
              </CardWrapper>

              {/* Distplot */}
              <CardWrapper title="Price Distribution Plot" sub="Histogram + KDE overlay">
                <ResponsiveContainer width="100%" height={300}>
                  <ComposedChart data={distplotData} margin={{ top: 5, right: 10, bottom: 20, left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="price" tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v: number) => v.toFixed(1)} />
                    <Bar dataKey="count" fill="oklch(0.35 0.15 260 / 0.4)" radius={[2, 2, 0, 0]} />
                    <Line type="monotone" dataKey="density" stroke="var(--accent)" strokeWidth={2.5} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
                <div className="insight-box">
                  <strong>What we learned:</strong> The KDE curve confirms a unimodal distribution peaking in the ₹10k–₹20k range. The long right tail represents premium flagship devices pulling the mean above the median.
                </div>
              </CardWrapper>
            </div>
          </RadixTabs.Content>

          {/* ═══ TAB 3: BIVARIATE ═════════════════════════════════════════ */}
          <RadixTabs.Content value="bivariate">
            <div className="grid-2">
              {/* Scatter: clock_ghz vs price */}
              <CardWrapper title="Clock Speed vs Price — Scatter Plot" sub={`${data.bivariate.clock_ghz_price_scatter.length} devices · continuous vs continuous`}>
                <ResponsiveContainer width="100%" height={300}>
                  <ScatterChart margin={{ top: 5, right: 20, bottom: 30, left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="clock_ghz" name="Clock (GHz)" type="number" domain={['dataMin - 0.1', 'dataMax + 0.1']} tick={{ fontSize: 11 }} label={{ value: "Clock Speed (GHz)", position: "insideBottom", offset: -15, fontSize: 11 }} />
                    <YAxis dataKey="price" name="Price" type="number" tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v: number, name: string) => [name === "price" ? fmtPrice(v) : `${v} GHz`, name]} />
                    <Scatter data={data.bivariate.clock_ghz_price_scatter} fill="oklch(0.35 0.15 260 / 0.45)" r={3} />
                  </ScatterChart>
                </ResponsiveContainer>
                <div className="insight-box">
                  <strong>What we learned:</strong> Clock speed is the strongest price predictor (r = {data.price_correlations["clock_ghz"]?.toFixed(3)}). A clear upward trend is visible — faster chips command significantly higher prices, especially above 2.5 GHz.
                </div>
              </CardWrapper>

              {/* Scatter + hue by rating bucket */}
              <CardWrapper title="Clock Speed vs Price — Coloured by Rating" sub="Rating buckets: Low ≤70 · Mid 71–80 · High >80">
                <div style={{ display: "flex", gap: "0.75rem", marginBottom: "0.4rem", flexWrap: "wrap" }}>
                  {Object.entries(HUE_COLORS).map(([label, color]) => (
                    <div key={label} style={{ display: "flex", alignItems: "center", gap: "0.3rem", fontSize: "0.75rem" }}>
                      <div style={{ width: 10, height: 10, borderRadius: "50%", background: color }} />
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
                <ResponsiveContainer width="100%" height={280}>
                  <ScatterChart margin={{ top: 5, right: 20, bottom: 30, left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="clock_ghz" name="Clock (GHz)" type="number" domain={['dataMin - 0.1', 'dataMax + 0.1']} tick={{ fontSize: 11 }} label={{ value: "Clock Speed (GHz)", position: "insideBottom", offset: -15, fontSize: 11 }} />
                    <YAxis dataKey="price" name="Price" type="number" tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v: number, name: string) => [name === "price" ? fmtPrice(v) : `${v} GHz`, name]} />
                    {hueGrouped.map(([bucket, pts]) => (
                      <Scatter key={bucket} name={bucket} data={pts} fill={HUE_COLORS[bucket] || "#94a3b8"} r={2.5} opacity={0.6} />
                    ))}
                  </ScatterChart>
                </ResponsiveContainer>
                <div className="insight-box">
                  <strong>What we learned:</strong> High-rated devices (green) are spread across all clock speeds and prices — good ratings aren't exclusive to flagships. Low-rated devices cluster at lower price points.
                </div>
              </CardWrapper>

              {/* Line: avg price per clock_ghz bin */}
              <CardWrapper title="Average Price by Clock Speed — Line Graph" sub="Mean price per 0.1 GHz bin">
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={data.bivariate.clock_ghz_price_line} margin={{ top: 5, right: 20, bottom: 30, left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="clock_ghz" tick={{ fontSize: 10 }} label={{ value: "Clock Speed (GHz)", position: "insideBottom", offset: -15, fontSize: 11 }} />
                    <YAxis tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v: number) => fmtPrice(v)} />
                    <Line type="monotone" dataKey="avg_price" stroke="var(--primary)" strokeWidth={2.5} dot={{ r: 3, fill: "var(--primary)" }} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
                <div className="insight-box">
                  <strong>What we learned:</strong> The trend is clearly positive — average price rises consistently with clock speed. The steepest jump occurs above 2.8 GHz, where flagship chipsets dominate.
                </div>
              </CardWrapper>

              {/* Boxplot */}
              <CardWrapper title="Price by OS — Box Plot" sub="IQR, median and whiskers per Android version">
                <BoxplotSVG data={data.bivariate.os_price_boxplot} />
                <div className="insight-box">
                  <strong>What we learned:</strong> Newer Android versions ship on higher-priced hardware on average. All versions show wide IQRs, confirming OEMs release across the full price spectrum within each OS generation.
                </div>
              </CardWrapper>
            </div>
          </RadixTabs.Content>

          {/* ═══ TAB 4: MULTIVARIATE ══════════════════════════════════════ */}
          <RadixTabs.Content value="multivariate">
            <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              <CardWrapper title="Correlation Heatmap" sub="Pearson r between all numeric features. Blue = positive, amber = negative">
                <CorrelationHeatmap matrix={data.multivariate.correlation_matrix} />
                <div className="insight-box">
                  <strong>What we learned:</strong> Clock speed (r = {data.price_correlations["clock_ghz"]?.toFixed(3)}) is the strongest single predictor of price — far above RAM (r = {data.price_correlations["ram_gb"]?.toFixed(3)}). Refresh rate (r = {data.price_correlations["refresh_rate_hz"]?.toFixed(3)}) and fast-charge wattage (r = {data.price_correlations["fast_charge_w"]?.toFixed(3)}) are also meaningful. Battery capacity weakly negatively correlates with price, as large batteries appear in budget phones too.
                </div>
              </CardWrapper>

              <CardWrapper title="Pairplot Matrix" sub="Click any cell to zoom. Diagonal = histogram. price · rating · clock_ghz · battery_mah · fast_charge_w">
                <PairplotMatrix pairplot={data.multivariate.pairplot} />
                <div className="insight-box">
                  <strong>What we learned:</strong> Clock speed and price show the clearest positive diagonal clustering. Battery capacity is broadly independent of price. Fast-charge wattage clusters at specific tiers (18W, 33W, 67W), reflecting manufacturer presets.
                </div>
              </CardWrapper>
            </div>
          </RadixTabs.Content>

          {/* ═══ TAB 5: CONCLUSION ════════════════════════════════════════ */}
          <RadixTabs.Content value="conclusion">
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {/* Summary */}
              <div className="chart-card" style={{ transform: "none" }}>
                <h3 style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: "1.1rem", color: "var(--primary)", marginBottom: "0.75rem" }}>
                  Summary
                </h3>
                <p style={{ fontSize: "0.9rem", lineHeight: 1.7, color: "var(--foreground)", marginBottom: "0.75rem" }}>
                  This analysis covered <strong>{fmt(data.info.total_rows)}</strong> Indian smartphone listings across <strong>{data.info.total_columns}</strong> features. Prices range from ₹{fmt(data.describe.price?.min)} to ₹{fmt(data.describe.price?.max)}, with a median of ₹{fmt(data.describe.price?.["50%"], 0)} — well below the mean of ₹{fmt(data.describe.price?.mean, 0)}, reflecting a market heavily populated by budget and mid-range devices.
                </p>
                <p style={{ fontSize: "0.9rem", lineHeight: 1.7, color: "var(--foreground)", marginBottom: "0.75rem" }}>
                  Univariate analysis confirmed a price skewness of <strong>{data.univariate.price_skewness.toFixed(2)}</strong> — a strong right tail caused by flagship outliers. The OS breakdown shows Android fragmented across multiple versions, with newer releases associated with higher-tier hardware.
                </p>
                <p style={{ fontSize: "0.9rem", lineHeight: 1.7, color: "var(--foreground)" }}>
                  Correlation analysis revealed that <strong>clock speed</strong> (r = {data.price_correlations["clock_ghz"]?.toFixed(3)}) is by far the strongest predictor of price, while RAM (r = {data.price_correlations["ram_gb"]?.toFixed(3)}) has almost no linear relationship — a counterintuitive finding that challenges common marketing assumptions.
                </p>
              </div>

              <div className="grid-2">
                {/* What drives price */}
                <div className="chart-card" style={{ transform: "none", borderLeft: "3px solid var(--primary)" }}>
                  <h4 style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: "0.95rem", color: "var(--primary)", marginBottom: "0.75rem" }}>
                    What Drives Price
                  </h4>
                  {Object.entries(data.price_correlations)
                    .filter(([, v]) => !isNaN(v))
                    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
                    .slice(0, 6)
                    .map(([col, r]) => (
                      <div key={col} style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "0.45rem" }}>
                        <span style={{ fontSize: "0.82rem", width: 140, flexShrink: 0 }}>{col.replace(/_/g, " ")}</span>
                        <div style={{ flex: 1, height: 10, background: "var(--muted)", borderRadius: 4, overflow: "hidden" }}>
                          <div style={{
                            height: "100%", borderRadius: 4,
                            width: `${Math.abs(r) * 100}%`,
                            background: r > 0 ? "var(--primary)" : "var(--accent)"
                          }} />
                        </div>
                        <span className="mono" style={{ fontSize: "0.75rem", width: 42, textAlign: "right", color: r > 0 ? "var(--primary)" : "var(--accent)" }}>
                          {r > 0 ? "+" : ""}{r.toFixed(3)}
                        </span>
                      </div>
                    ))}
                </div>

                {/* Market shape */}
                <div className="chart-card" style={{ transform: "none", borderLeft: "3px solid var(--accent)" }}>
                  <h4 style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: "0.95rem", color: "var(--accent)", marginBottom: "0.75rem" }}>
                    Market Shape
                  </h4>
                  {[
                    ["Devices analysed", fmt(data.info.total_rows)],
                    ["Price range", `₹${fmt(data.describe.price?.min)} – ₹${fmt(data.describe.price?.max)}`],
                    ["25th percentile", `₹${fmt(data.describe.price?.["25%"], 0)}`],
                    ["Median price", `₹${fmt(data.describe.price?.["50%"], 0)}`],
                    ["75th percentile", `₹${fmt(data.describe.price?.["75%"], 0)}`],
                    ["Median RAM", `${data.describe.ram_gb?.["50%"]} GB`],
                    ["Median storage", `${data.describe.storage_gb?.["50%"]} GB`],
                    ["Price skewness", data.univariate.price_skewness.toFixed(2)],
                  ].map(([label, val]) => (
                    <div key={label} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.83rem", padding: "0.2rem 0", borderBottom: "1px solid var(--border)" }}>
                      <span style={{ color: "var(--muted-foreground)" }}>{label}</span>
                      <span className="mono" style={{ fontWeight: 600 }}>{val}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Limitations */}
              <div className="chart-card" style={{ transform: "none", background: "oklch(0.98 0.005 40)" }}>
                <h4 style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: "0.95rem", color: "var(--accent)", marginBottom: "0.6rem" }}>
                  Limitations &amp; Next Steps
                </h4>
                <ul style={{ fontSize: "0.85rem", lineHeight: 1.75, color: "var(--foreground)", paddingLeft: "1.2rem" }}>
                  <li>Dataset contains {fmt(data.info.total_rows)} listings — wider scraping could surface more niche devices.</li>
                  <li>Missing values in fast_charge_w ({data.info.missing_values["fast_charge_w"] ?? 0}) and battery_mah ({data.info.missing_values["battery_mah"] ?? 0}) may bias correlation estimates.</li>
                  <li>Boolean and categorical features (VoLTE, NFC, display type) were not included in the correlation matrix — ANOVA or chi-squared tests could reveal their price impact.</li>
                  <li>A regression or gradient-boosted model using clock_ghz, refresh_rate_hz, and fast_charge_w as predictors could yield strong price predictions.</li>
                  <li>Temporal data (launch date, price-over-time) would reveal depreciation curves and market trends.</li>
                </ul>
              </div>
            </div>
          </RadixTabs.Content>
        </RadixTabs.Root>
      </div>
    </div>
  );
}
