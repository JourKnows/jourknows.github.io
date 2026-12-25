import { useEffect, useRef, useState } from "react";
import { makeDraggable } from "../utils/draggable";

const HREF = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/journgo/`;

// One button that opens into Play JournGo, Stories for you (home page) and Community chat.
// While closed, its face cross-fades between those sections so people can see what is inside.
// The three pills stay as their own components; this stylesheet stacks and animates them.
const Y = (px: number) => `calc(${px}px + env(safe-area-inset-bottom,0px) + var(--jk-gy,0px))`;
const PILLS = "html .jgfab, html .jkfab, html .jk-fab.jk-fab";

const SECTIONS = [
  {
    id: "journgo",
    label: "Play JournGo",
    when: ".jgfab",
    bg: "#e9b020",
    fg: "#000E4B",
    icon: "M12 2c3.5 2.5 5 6.5 4 11.5H8C7 8.5 8.5 4.5 12 2ZM8 10.5 5 14v3l3.5-1.5M16 10.5l3 3.5v3l-3.5-1.5M10 17.5 12 22l2-4.5",
  },
  {
    id: "stories",
    label: "Stories for you",
    when: ".jk-fab", // home page only
    bg: "#ffffff",
    fg: "#000E4B",
    icon: "M8 3h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 7v11a3 3 0 0 0 3 3h9M10 8h6M10 12h6",
  },
  {
    id: "chat",
    label: "Community chat",
    when: ".jkfab",
    bg: "#000E4B",
    fg: "#ffffff",
    icon: "M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5ZM8.5 11.5h.01M12.5 11.5h.01M16.5 11.5h.01",
  },
];
const CYCLE_MS = 2800;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Full-screen "lift off" that grows out of the JournGo button, then loads the arcade. */
function launchJournGo(from: DOMRect) {
  const el = document.createElement("div");
  el.className = "jk-launch";
  el.setAttribute("role", "status");
  el.style.setProperty("--x", `${from.left + 26}px`);
  el.style.setProperty("--y", `${from.top + from.height / 2}px`);
  const stars = Array.from({ length: 28 }, (_, i) =>
    `<i style="left:${(i * 37) % 100}%;top:${(i * 53) % 100}%;animation-delay:${(i % 7) * 60}ms"></i>`
  ).join("");
  el.innerHTML = `${stars}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SECTIONS[0].icon}"/></svg><b>Launching JournGo</b>`;
  document.body.appendChild(el);
  // Coming back with the browser's Back button must not leave the cover on screen.
  window.addEventListener("pageshow", () => el.remove(), { once: true });
  window.setTimeout(() => window.location.assign(HREF), 850);
}

const CSS = `
.jgfab, .fabm{
  position:fixed; right:calc(16px + var(--jk-gx,0px)); z-index:150; display:flex; align-items:center;
  height:48px; border-radius:999px; box-shadow:0 8px 24px rgba(0,14,75,.3); cursor:pointer;
  -webkit-tap-highlight-color:transparent; touch-action:none; user-select:none; -webkit-user-select:none; -webkit-user-drag:none;
}
.fabm{ bottom:${Y(20)}; width:56px; height:56px; justify-content:center; background:#000E4B; color:#fff; border:2px solid #e9b020; }
.fabm{ isolation:isolate; transition:scale .2s cubic-bezier(.34,1.56,.64,1); }
.fabm:hover{ scale:1.08; }
.fabm:active{ scale:.9; }

/* Section faces, stacked on top of each other and cross-faded */
.fabm-face{ position:absolute; inset:0; display:flex; align-items:center; justify-content:center; border-radius:inherit;
  opacity:0; scale:.55; rotate:-30deg; transition:opacity .6s ease, scale .6s cubic-bezier(.34,1.56,.64,1), rotate .6s cubic-bezier(.34,1.56,.64,1); }
.fabm-face.on{ opacity:1; scale:1; rotate:0deg; }
.fabm svg{ width:26px; height:26px; fill:none; stroke:currentColor; stroke-width:1.9; stroke-linecap:round; stroke-linejoin:round; }

/* Soft pulse around the closed button, and a ripple on every tap */
.fabm-ring{ position:absolute; inset:-2px; border-radius:inherit; border:2px solid #e9b020; pointer-events:none; z-index:-1; animation:jk-ring ${CYCLE_MS}ms ease-out infinite; }
.fabm-burst{ position:absolute; inset:0; border-radius:inherit; background:rgba(233,176,32,.55); pointer-events:none; z-index:-1; animation:jk-burst .65s ease-out both; }
@keyframes jk-ring{ 0%{ opacity:.9; transform:scale(1); } 70%,100%{ opacity:0; transform:scale(1.6); } }
@keyframes jk-burst{ from{ opacity:1; transform:scale(1); } to{ opacity:0; transform:scale(3.2); } }
html.jk-menu .fabm-ring{ display:none; }

/* Dimmed, blurred page behind the open menu */
.jk-scrim{ position:fixed; inset:0; z-index:149; visibility:hidden; opacity:0;
  background:radial-gradient(circle at var(--sx,90%) var(--sy,90%), rgba(233,176,32,.35), rgba(0,14,75,.72) 55%);
  -webkit-backdrop-filter:blur(10px) saturate(130%); backdrop-filter:blur(10px) saturate(130%);
  clip-path:circle(0 at var(--sx,90%) var(--sy,90%));
  transition:clip-path .45s ease, opacity .35s ease, visibility 0s .45s; }
html.jk-menu .jk-scrim{ visibility:visible; opacity:1; clip-path:circle(150% at var(--sx,90%) var(--sy,90%)); transition:clip-path .6s cubic-bezier(.22,1,.36,1), opacity .25s ease; }

/* JournGo launch cover */
.jk-launch{ position:fixed; inset:0; z-index:9999; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:36px; overflow:hidden;
  background:radial-gradient(circle at 50% 60%, #14277a, #000E4B 65%); color:#e9b020; animation:jk-open .5s cubic-bezier(.7,0,.3,1) both; }
.jk-launch svg{ width:92px; height:92px; fill:none; stroke:currentColor; stroke-width:1.4; stroke-linecap:round; stroke-linejoin:round; animation:jk-lift .85s .1s cubic-bezier(.6,-.4,.7,1) both; }
.jk-launch b{ color:#fff; font-size:13px; letter-spacing:.18em; text-transform:uppercase; }
.jk-launch i{ position:absolute; width:2px; height:18px; border-radius:2px; background:rgba(255,255,255,.55); animation:jk-star .55s linear infinite; }
@keyframes jk-open{ from{ clip-path:circle(0 at var(--x) var(--y)); } to{ clip-path:circle(150% at var(--x) var(--y)); } }
@keyframes jk-lift{ 0%{ transform:translateY(20px) scale(.8); } 45%{ transform:translateY(16px) scale(1.05); } 100%{ transform:translateY(-70vh) scale(1.15); } }
@keyframes jk-star{ from{ transform:translateY(-40px); opacity:0; } 50%{ opacity:1; } to{ transform:translateY(120px); opacity:0; } }
.jgfab{ padding:0 18px 0 12px; background:#e9b020; border:1px solid rgba(0,14,75,.2); color:#000E4B; text-decoration:none; }
.jgfab:hover{ color:#000E4B; }
.jgfab svg{ width:28px; height:28px; flex:none; }
.jgfab-lb{ margin-left:10px; white-space:nowrap; font-weight:700; font-size:12px; line-height:1; letter-spacing:.06em; text-transform:uppercase; }
.fabm:focus-visible, .jgfab:focus-visible{ outline:3px solid #000E4B; outline-offset:2px; }
.fabm.is-drag, .jgfab.is-drag{ cursor:grabbing; }

html .jkfab{ bottom:${Y(86)}; }
html .jk-fab.jk-fab{ bottom:${Y(144)}; }
html .jgfab{ bottom:${Y(144)}; }
html:has(.jk-fab) .jgfab{ bottom:${Y(202)}; }
/* Closed: each option is tucked down into the main button. Open: they spring out one after another. */
${PILLS}{ visibility:hidden; opacity:0; pointer-events:none; scale:.3; transform-origin:right center;
  transition:opacity .2s ease, translate .25s ease, scale .25s ease, visibility 0s .25s; }
html .jkfab{ translate:0 66px; }
html .jk-fab.jk-fab{ translate:0 124px; }
html .jgfab{ translate:0 124px; }
html:has(.jk-fab) .jgfab{ translate:0 182px; }
html.jk-menu .jgfab, html.jk-menu .jkfab, html.jk-menu .jk-fab.jk-fab{ visibility:visible; opacity:1; pointer-events:auto; z-index:151; translate:0 0; scale:1;
  transition:opacity .25s ease var(--d), translate .5s cubic-bezier(.34,1.56,.64,1) var(--d), scale .5s cubic-bezier(.34,1.56,.64,1) var(--d), visibility 0s; }
html.jk-menu .jkfab{ --d:.04s; }
html.jk-menu .jk-fab.jk-fab{ --d:.11s; }
html.jk-menu .jgfab{ --d:.18s; }
html.jk-menu .fabm{ z-index:152; }
html.jk-menu .jgfab:hover, html.jk-menu .jkfab:hover, html.jk-menu .jk-fab.jk-fab:hover{ scale:1.07; --d:0s; }
html.jk-menu .jgfab:active, html.jk-menu .jkfab:active, html.jk-menu .jk-fab.jk-fab:active{ scale:.94; --d:0s; }

/* Inside the menu every option keeps its label */
html .jkfab.jkfab{ padding:0 18px 0 12px; }
html .jkfab .jkfab-lb, html .jk-fab.jk-fab .jk-fab-text{ max-width:160px; opacity:1; margin-left:10px; }
html .jk-fab.jk-fab .jk-fab-main{ padding:0 18px 0 12px; }
html .jk-fab .jk-fab-x{ display:none; }

@media (min-width:1024px){ .jgfab, .fabm, html .jkfab, html .jk-fab.jk-fab{ right:calc(24px + var(--jk-gx,0px)); } }
@media (prefers-reduced-motion:reduce){
  .fabm, .jk-scrim, ${PILLS}{ transition:none !important; }
  /* the icons still fade between sections, just without the zoom and spin */
  .fabm-face{ scale:1; rotate:0deg; transition:opacity .6s ease; }
  .fabm-ring, .fabm-burst{ display:none; }
}
@media print{ .fabm, .jgfab, .jk-scrim{ display:none !important } }
`;

export default function FabMenu() {
  const ref = useRef<HTMLAnchorElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [sections, setSections] = useState([SECTIONS[0], SECTIONS[2]]);
  const [tick, setTick] = useState(0);
  const [taps, setTaps] = useState(0);
  const current = sections[tick % sections.length];

  // Cross-fade to the next section while the menu is closed.
  useEffect(() => {
    if (open) return;
    const refresh = () => {
      const found = SECTIONS.filter(s => document.querySelector(s.when));
      setSections(prev => (found.length && found.map(s => s.id).join() !== prev.map(s => s.id).join() ? found : prev));
    };
    refresh();
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      refresh(); // "Stories for you" mounts after this button does
      setTick(t => t + 1);
    }, CYCLE_MS);
    return () => window.clearInterval(timer);
  }, [open]);

  const onToggle = () => {
    const r = toggle.current!.getBoundingClientRect();
    // The blurred backdrop grows from wherever the button currently sits.
    document.documentElement.style.setProperty("--sx", `${r.left + r.width / 2}px`);
    document.documentElement.style.setProperty("--sy", `${r.top + r.height / 2}px`);
    navigator.vibrate?.(10);
    setTaps(n => n + 1);
    setOpen(o => !o);
  };

  const onPlay = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Leave new-tab clicks and reduced-motion users with the plain link.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reducedMotion()) return;
    e.preventDefault();
    launchJournGo(e.currentTarget.getBoundingClientRect());
  };

  useEffect(() => {
    document.documentElement.classList.toggle("jk-menu", open);
    if (!open) return;
    // Pulls the menu back on screen if it was dragged near the top (after the options have landed).
    const settle = window.setTimeout(() => window.dispatchEvent(new Event("resize")), 750);
    const startY = window.scrollY;
    const onScroll = () => Math.abs(window.scrollY - startY) > 40 && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    // Runs after each option's own click handler, so that option still opens.
    const onClick = (e: MouseEvent) => !toggle.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      window.clearTimeout(settle);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
      document.documentElement.classList.remove("jk-menu");
    };
  }, [open]);

  // Drags together with the options.
  useEffect(() => {
    const a = ref.current && makeDraggable(ref.current);
    const b = toggle.current && makeDraggable(toggle.current);
    return () => {
      a?.();
      b?.();
    };
  }, []);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="jk-scrim" aria-hidden="true" />
      <a onClick={onPlay} ref={ref} href={HREF} data-astro-reload="" className="jgfab" aria-label="Play JournGo, the JourKnows news arcade">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2c3.5 2.5 5 6.5 4 11.5H8C7 8.500 8.500 4.500 12 2Z" />
          <path d="M8 10.500 5 14v3l3.500-1.500M16 10.500l3 3.500v3l-3.500-1.500M10 17.500 12 22l2-4.500" />
          <circle cx="12" cy="8.500" r="1.700" />
        </svg>
        <span className="jgfab-lb">Play JournGo</span>
      </a>
      <button
        ref={toggle}
        type="button"
        className="fabm"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={open ? "Close menu" : "Open menu: JournGo, stories and community chat"}
      >
        {sections.map(sec => (
          <span key={sec.id} className={!open && sec.id === current.id ? "fabm-face on" : "fabm-face"} style={{ background: sec.bg, color: sec.fg }}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={sec.icon} />
            </svg>
          </span>
        ))}
        <span className={open ? "fabm-face on" : "fabm-face"}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </span>
        <span className="fabm-ring" aria-hidden="true" />
        {taps > 0 && <span key={`burst-${taps}`} className="fabm-burst" aria-hidden="true" />}
      </button>
    </>
  );
}
