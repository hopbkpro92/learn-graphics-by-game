// Pieces several Simulations are drawn with. Sizes are in units of the 16 wide drawing that `.simulation text` expects.
import type { ReactNode } from "react";

export type Box = { text: string; note?: string; failed?: boolean };

/** Things the program creates one after another. Those after `current` are only outlined. */
export function Chain({ boxes, current, label }: { boxes: Box[]; current: number; label: string }) {
  const step = 3.4;
  return (
    <svg viewBox={`0 0 16 ${boxes.length * step - 0.8}`} role="img" aria-label={label}>
      {boxes.map(({ text, note, failed }, index) => {
        const y = index * step;
        const state = index > current ? "later" : failed ? "failed" : index === current ? "now" : "done";
        return (
          <g key={text} className={`box ${state}`}>
            {index > 0 && <path className="arrow" d={`M8 ${y - 0.7}v0.6`} />}
            <rect x="0.1" y={y} width="15.8" height="2.5" rx="0.6" />
            <text x="8" y={note ? y + 0.85 : y + 1.25}>{text}</text>
            {note && <text className="small" x="8" y={y + 1.8}>{note}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export type Bar = { from: number; to: number; text: string; failed?: boolean };

type TimelineProps = { lanes: { name: string; bars: Bar[] }[]; now: number; end: number; ticks?: number; label: string };

/** What each side does over time, from left to right. `now` is where the current step is, `ticks` a fixed rhythm to mark. */
export function Timeline({ lanes, now, end, ticks, label }: TimelineProps) {
  const x = (time: number) => (time / end) * 16;
  const lane = 4;
  return (
    <svg viewBox={`-0.2 0 16.4 ${lanes.length * lane}`} role="img" aria-label={label}>
      {ticks && Array.from({ length: Math.floor(end / ticks) + 1 }, (_, i) => <path key={i} className="grid" d={`M${x(i * ticks)} 1.1V${lanes.length * lane}`} />)}
      <path className="now" d={`M${x(now)} 1.1V${lanes.length * lane}`} />
      <path className="marker" d={`M${x(now) - 0.35} 0.8h0.7l-0.35 0.5z`} />
      {lanes.map(({ name, bars }, index) => (
        <g key={name}>
          <text className="lane" x="0" y={index * lane + 0.7}>{name}</text>
          <path className="grid" d={`M0 ${index * lane + 3.6}H16`} />
          {bars.map(({ from, to, text, failed }) => (
            <g key={text} className={`box ${from > now ? "later" : failed ? "failed" : "now"}`}>
              <rect x={x(from) + 0.05} y={index * lane + 1.4} width={x(to) - x(from) - 0.1} height="2.1" rx="0.4" />
              <text className="small" x={(x(from) + x(to)) / 2} y={index * lane + 2.45}>{text}</text>
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}

export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return <label className="check"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />{children}</label>;
}

export function Choice({ label, value, options, onChange }: { label: string; value: number; options: string[]; onChange: (value: number) => void }) {
  return (
    <label className="choice">{label}
      <select value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {options.map((option, index) => <option key={option} value={index}>{option}</option>)}
      </select>
    </label>
  );
}

type SliderProps = { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (value: number) => void };

export function Slider({ label, value, min, max, step, unit = "", onChange }: SliderProps) {
  return (
    <label className="choice">{label}: {value}{unit}
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

/** Names on the left, their values after the current step on the right. */
export function Facts({ facts }: { facts: [name: string, value: string][] }) {
  return <table><tbody>{facts.map(([name, value]) => <tr key={name}><th scope="row">{name}</th><td>{value}</td></tr>)}</tbody></table>;
}
