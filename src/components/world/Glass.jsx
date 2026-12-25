// @ts-nocheck
/**
 * @file The magnifying glass, as far as it is words: its rim and handle,
 * the numbers that float over a place with a line down to it, what each
 * column of light stands for, and the label under it with the ways in. The
 * enlarged land inside it is drawn by engine/scene.js; everything here is
 * put over that, frame by frame (`follow`).
 */
import { forwardRef, useImperativeHandle, useRef } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

/** How many names of what is passing under it are shown at once. */
const NAMES = 4;
const put = (el, x, y, on = true) => {
  if (!el) return;
  el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
  el.style.opacity = on ? "1" : "0";
};

const Glass = forwardRef(function Glass({ glance, place, lantern, phone, climb, onOpen, onStand, onTick, onClose }, ref) {
  const root = useRef(null);
  const caption = useRef(null);
  const facts = useRef([]);
  const lines = useRef([]);
  const values = useRef([]);
  const days = useRef([]);
  const slips = useRef([]);
  const names = useRef([]);

  useImperativeHandle(ref, () => ({
    follow(s, now) {
      const { x, y, r } = s.lens;
      const el = root.current;
      if (!el) return;
      el.toggleAttribute("data-on", r > 8);
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.setProperty("--r", `${r.toFixed(1)}px`);
      const mark = place && s.marks.find((m) => m.id === place.id);
      const full = Boolean(glance) && r > s.lens.wantR * 0.8;
      el.toggleAttribute("data-full", full);

      if (mark) {
        const at = s.inGlass(mark.base);
        const [ax, ay] = [at.x - x, at.y - y];
        const n = facts.current.filter(Boolean).length;
        facts.current.forEach((fact, i) => {
          if (!fact) return;
          const a = (i - (n - 1) / 2) * (n > 2 ? 0.92 : 0.98);
          const [fx, fy] = [Math.sin(a) * r * 0.63, -Math.cos(a) * r * 0.66];
          put(fact, fx, fy);
          const line = lines.current[i];
          line?.setAttribute("d", `M${fx.toFixed(1)} ${(fy + 20).toFixed(1)} L${(ax + (fx - ax) * 0.16).toFixed(1)} ${(ay + (fy - ay) * 0.2).toFixed(1)}`);
        });
        (s.tops || []).forEach((top, i) => {
          const [t, f] = [s.inGlass(top.top), s.inGlass(top.foot)];
          put(values.current[i], t.x - x, t.y - y - 11, s.grown > 0.8);
          put(days.current[i], f.x - x, f.y - y + 12, s.grown > 0.3);
        });
        slips.current.forEach((slip, i) => { if (slip) { slip.style.transform = `translate(${((i - 1) * r * 0.1).toFixed(1)}px, ${(r * (0.1 + i * 0.2)).toFixed(1)}px) translate(-50%, -50%) rotate(${[-4, 3, -2][i]}deg)`; } });
      }

      // In the hand: the names of whatever is passing under it.
      let used = 0;
      if (!now.focus && r > 30 && !now.stood) {
        const seen = [];
        for (const l of s.lanterns || []) {
          const p = s.inGlass(l.at);
          const d = Math.hypot(p.x - x, p.y - y);
          if (!p.behind && d < r * 0.8) seen.push({ text: l.title, x: p.x - x, y: p.y - y - 18, d, tone: l.done ? "done" : l.late ? "late" : "", at: l.at });
        }
        seen.sort((a, b) => a.d - b.d);
        const taken = [];
        for (const it of seen) {
          if (used >= NAMES) break;
          if (taken.some((ty) => Math.abs(ty - it.y) < 17) || s.hidden(it.at)) continue;
          taken.push(it.y);
          const name = names.current[used];
          if (name.textContent !== it.text) name.textContent = it.text;
          name.dataset.tone = it.tone;
          put(name, Math.max(-r * 0.3, Math.min(r * 0.3, it.x)), it.y);
          used += 1;
        }
      }
      for (let i = used; i < NAMES; i += 1) if (names.current[i]) names.current[i].style.opacity = "0";

      const card = caption.current;
      if (card && !phone) {
        const [w, h] = [card.offsetWidth, card.offsetHeight];
        const below = y + s.lens.wantR + 10 + h < s.height - 80;
        const left = below ? x - w / 2 - 34 : x + s.lens.wantR + 90 + w < s.width ? x + s.lens.wantR + 10 : x - s.lens.wantR - w - 10;
        card.style.transform = `translate(${Math.max(12, Math.min(s.width - w - 88, left)).toFixed(1)}px, ${(below ? y + s.lens.wantR + 10 : Math.min(s.height - h - 16, y - h / 2)).toFixed(1)}px)`;
      }
    },
  }), [glance, place, phone]);

  facts.current.length = glance?.facts.length || 0;
  values.current.length = glance?.columns?.length || 0;
  slips.current.length = glance?.slips?.length || 0;

  return (
    <>
      <div ref={root} data-glass="" className="world-glass" aria-hidden="true">
        <svg className="glass-frame" viewBox="-100 -100 200 200">
          <g transform="rotate(45)">
            <rect x="99" y="-7" width="13" height="14" rx="3" fill="#8d6a2c" />
            <rect x="110" y="-10" width="66" height="20" rx="10" fill="#7a4a26" />
            <rect x="113" y="-7" width="58" height="5" rx="2.5" fill="#fff" opacity=".22" />
          </g>
          <circle r="101" fill="none" stroke="#6d4d1b" strokeWidth="5.4" opacity=".55" />
          <circle r="100.4" fill="none" stroke="#e8b84a" strokeWidth="3.6" />
          <path d="M-86-51A100 100 0 0 1-10-99.7" fill="none" stroke="#fff6d8" strokeWidth="2" strokeLinecap="round" opacity=".9" />
        </svg>
        <div className="glass-inside">
          {place && glance && (
            <>
              <svg className="glass-lines">{glance.facts.map((fact, i) => <path key={fact.label} ref={(el) => { lines.current[i] = el; }} data-tone={fact.tone} />)}</svg>
              {glance.columns?.map((column, i) => (
                <span key={`${place.id}-${column.label}-${i}`}>
                  <b ref={(el) => { values.current[i] = el; }} className="glass-value">{column.value || ""}</b>
                  <i ref={(el) => { days.current[i] = el; }} className="glass-day">{column.label === "Today" ? "Today" : column.label.slice(0, 2)}</i>
                </span>
              ))}
              {glance.slips?.map((slip, i) => <span key={`${slip}-${i}`} ref={(el) => { slips.current[i] = el; }} className="glass-slip by-hand">{slip}</span>)}
              {glance.facts.map((fact, i) => <span key={fact.label} ref={(el) => { facts.current[i] = el; }} className="glass-fact" data-tone={fact.tone}><b>{fact.n}</b>{fact.label}</span>)}
            </>
          )}
          {Array.from({ length: NAMES }, (_, i) => <span key={i} ref={(el) => { names.current[i] = el; }} className="glass-name" />)}
        </div>
      </div>

      {glance && (
        <section ref={caption} data-hud data-caption="" data-testid="glance" aria-label={glance.title} className={cn("world-caption dark", phone && "is-phone")}>
          <div className="flex items-start gap-2.5">
            {lantern && <Checkbox size="task" className="mt-0.5" checked={lantern.done} onCheckedChange={onTick} aria-label={lantern.done ? `Reopen ${lantern.title}` : `Finish ${lantern.title}`} tone="border-white/70" />}
            <div className="min-w-0 flex-1">
              <h2 className="line-clamp-2 text-[17px] font-semibold leading-snug">{glance.title}</h2>
              <p aria-live="polite" className="line-clamp-2 text-sm leading-snug opacity-85">{glance.line}</p>
              {/* The numbers in the glass, for someone who can't see into it. */}
              <p className="sr-only">{[...glance.facts.map((f) => `${f.n} ${f.label}`), ...(glance.columns || []).map((c) => `${c.label} ${c.value}`)].join(", ")}</p>
            </div>
            {phone && <button type="button" onClick={onClose} aria-label="Put the glass down" className="-mr-2 -mt-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-full"><X className="h-4 w-4" /></button>}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {climb && <Button asChild className="h-9 px-4 max-sm:h-11 max-sm:flex-1"><Link to={climb}>Climb it</Link></Button>}
            <Button type="button" variant={climb ? "outline" : "default"} className="h-9 px-4 max-sm:h-11 max-sm:flex-1" onClick={onOpen}>{climb ? "Open" : glance.open}</Button>
            {onStand && <Button type="button" variant="ghost" className="h-9 px-3.5 text-ink-50 max-sm:h-11" onClick={onStand}>Stand here</Button>}
          </div>
        </section>
      )}
    </>
  );
});
export default Glass;
