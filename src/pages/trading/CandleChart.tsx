import { useEffect, useRef, useState, type PointerEvent } from "react";
import { TF_LABEL, type Tf } from "../../content/indicators";
import { candlePct, DIMMED, enterDelay, fmtPct } from "../../lib/chartMotion";
import { l, useI18n } from "../../lib/i18n";
import { LOAD_FAILED, Loading, fmtPx, useApi } from "./bits";

export type Bar = [number, number, number, number, number];
type Levels = { entry: number; stop: number; target: number };
type Props = { id: string; tf: Tf; levels?: Levels | null };

const UP = "#3ed2a3";
const DOWN = "#ed7987";
const H = 220;
const AXIS = 64;
const when = (ms: number) => new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

/** Real candles of one market and timeframe, with the levels of an open opportunity. */
export function CandleChart(props: Props) {
  // another market or timeframe is another chart: never show the old candles under the new name
  return <Chart key={`${props.id}-${props.tf}`} {...props} />;
}

function Chart({ id, tf, levels }: Props) {
  const { t } = useI18n();
  const { data, failed } = useApi<{ candles: Bar[] }>(`/api/board/candles/${id}?tf=${tf}`, 300_000);
  return <Candles rows={data?.candles.slice(-48) ?? null} failed={failed} name={tf} label={`${tf} · ${t(TF_LABEL[tf])} · UTC`} levels={levels} />;
}

/** The drawing itself. `rows` is null while they load. */
export function Candles({ rows: loaded, failed, name, label, levels }: { rows: Bar[] | null; failed: boolean; name: string; label: string; levels?: Levels | null }) {
  const { t, dir } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  // drawn 1:1 in pixels, so the prices stay readable on a phone
  const [W, setW] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const size = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    size.observe(box.current!);
    return () => size.disconnect();
  }, []);

  const rows = loaded ?? [];
  const note = !loaded
    ? failed ? t(LOAD_FAILED) : null
    : rows.length < 5 ? t(l("No chart yet: the prices load with the next update.", "ما في شارت لسا: الأسعار بتنزل مع التحديث الجاي.")) : null;

  const draw = () => {
    const lv = levels ? [levels.entry, levels.stop, levels.target] : [];
    const lo = Math.min(...rows.map((r) => r[3]), ...lv), hi = Math.max(...rows.map((r) => r[2]), ...lv);
    const pad = (hi - lo) * 0.06 || hi * 0.001;
    const min = lo - pad, max = hi + pad;
    const plot = W - AXIS, step = plot / rows.length;
    const y = (v: number) => 12 + ((max - v) / (max - min)) * (H - 24);
    const x = (i: number) => i * step + step / 2;
    const at = hover == null ? null : Math.min(hover, rows.length - 1);
    const item = at == null ? null : rows[at];
    const color = (r: Bar) => (r[4] >= r[1] ? UP : DOWN);
    const pick = (e: PointerEvent<SVGSVGElement>) => {
      const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
      setHover(px > plot ? null : Math.max(0, Math.min(rows.length - 1, Math.floor(px / step))));
    };
    return (
      <>
        <svg
          width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block cursor-crosshair touch-pan-y" role="img" aria-label={t(l(`${name} candles`, `شموع ${name}`))}
          onPointerDown={pick} onPointerMove={pick}
          // a tapped candle stays picked after the finger lifts
          onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
        >
          {[0, 1, 2, 3, 4].map((i) => {
            const v = max - ((max - min) * i) / 4;
            return (
              <g key={i}>
                <line x1="0" x2={plot} y1={y(v)} y2={y(v)} stroke="#1b3046" strokeDasharray="3 5" />
                {/* makes room for the picked price */}
                {!(item && Math.abs(y(v) - y(item[4])) < 15) && <text x={plot + 6} y={y(v) + 3} fill="#72889e" fontSize="10">{fmtPx(v)}</text>}
              </g>
            );
          })}
          {rows.map((r, i) => (
            <g key={r[0]} style={{ opacity: at == null || at === i ? 1 : DIMMED, transition: "opacity 160ms ease-out" }}>
              <g className="candle-in" style={{ animationDelay: `${enterDelay(i, rows.length)}ms` }}>
                <line x1={x(i)} x2={x(i)} y1={y(r[2])} y2={y(r[3])} stroke={color(r)} strokeWidth="1.1" />
                <rect x={x(i) - step * 0.3} width={step * 0.6} rx="1" y={Math.min(y(r[1]), y(r[4]))} height={Math.max(1.5, Math.abs(y(r[1]) - y(r[4])))} fill={color(r)} />
              </g>
            </g>
          ))}
          {levels &&
            ([[levels.entry, t(l("Entry", "الدخول")), "#4bbcf0"], [levels.target, t(l("Target", "الهدف")), UP], [levels.stop, t(l("Stop", "الوقف")), DOWN]] as const).map(([p, name, c]) => (
              <g key={name} className="level-in">
                <line x1="0" x2={plot} y1={y(p)} y2={y(p)} stroke={c} opacity=".75" strokeDasharray="5 5" />
                <rect x="2" y={y(p) - 9} width="54" height="18" rx="4" fill="#102a3c" />
                <text x="29" y={y(p) + 3.5} fill={c} fontSize="9.5" textAnchor="middle">{name}</text>
              </g>
            ))}
          {/* the crosshair sticks to the candle's close and reads it on the price axis */}
          {item && at != null && (
            <g pointerEvents="none">
              <line x1={x(at)} x2={x(at)} y1="0" y2={H} stroke="rgba(200,240,255,0.3)" />
              <line x1="0" x2={plot} y1={y(item[4])} y2={y(item[4])} stroke="rgba(200,240,255,0.3)" strokeDasharray="3 3" />
              <circle cx={x(at)} cy={y(item[4])} r="3.5" fill={color(item)} stroke="#081f3b" strokeWidth="1.5" />
              <rect x={plot + 1} y={y(item[4]) - 9} width={AXIS - 2} height="18" rx="4" fill="#081f3b" stroke={color(item)} strokeOpacity=".7" />
              <text x={plot + 6} y={y(item[4]) + 3.5} fill={color(item)} fontSize="10" fontWeight="600">{fmtPx(item[4])}</text>
            </g>
          )}
        </svg>
        {item && at != null && (
          <div
            dir={dir}
            className="pointer-events-none absolute top-1 z-10 min-w-[136px] rounded-lg border border-ink-line bg-ink/95 px-3 py-2 text-[11px] shadow-xl"
            style={{ left: x(at), transform: at > rows.length / 2 ? "translateX(calc(-100% - 12px))" : "translateX(12px)" }}
          >
            <p dir="ltr" className="num mb-1 text-[10px] text-mute rtl:text-right">{when(item[0])}</p>
            {([[l("Open", "الافتتاح"), item[1]], [l("High", "الأعلى"), item[2]], [l("Low", "الأدنى"), item[3]], [l("Close", "الإغلاق"), item[4]]] as const).map(([k, v]) => (
              <p key={k.en} className="flex justify-between gap-4 leading-[1.6]"><span className="text-mute">{t(k)}</span><bdi dir="ltr" className="num">{fmtPx(v)}</bdi></p>
            ))}
            <p className="flex justify-between gap-4 leading-[1.6]"><span className="text-mute">{t(l("Change", "التغيّر"))}</span><bdi dir="ltr" className="num" style={{ color: color(item) }}>{fmtPct(candlePct(item[1], item[4]))}</bdi></p>
          </div>
        )}
      </>
    );
  };

  return (
    <div dir="ltr">
      <p className="mb-1 min-h-[20px] text-[11px] text-mute">{label}</p>
      <div ref={box} className="relative" style={{ height: H }}>
        {note ? <p dir="auto" className="grid h-full place-items-center text-center text-sm text-mute">{note}</p> : !loaded ? <div className="grid h-full place-items-center"><Loading /></div> : W > AXIS && draw()}
      </div>
    </div>
  );
}
