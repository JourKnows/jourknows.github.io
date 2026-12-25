import { useEffect, useRef, useState } from "react";
import { makeDraggable } from "../utils/draggable";

const HREF = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/journgo/`;

// One button that opens into Play JournGo, Stories for you (home page) and Community chat.
// The three pills stay as their own components; this stylesheet stacks and shows or hides them.
const Y = (px: number) => `calc(${px}px + env(safe-area-inset-bottom,0px) + var(--jk-gy,0px))`;
const PILLS = "html .jgfab, html .jkfab, html .jk-fab.jk-fab";

const CSS = `
.jgfab, .fabm{
  position:fixed; right:calc(16px + var(--jk-gx,0px)); z-index:150; display:flex; align-items:center;
  height:48px; border-radius:999px; box-shadow:0 8px 24px rgba(0,14,75,.3); cursor:pointer;
  -webkit-tap-highlight-color:transparent; touch-action:none; user-select:none; -webkit-user-select:none; -webkit-user-drag:none;
}
.fabm{ bottom:${Y(20)}; width:56px; height:56px; justify-content:center; background:#000E4B; color:#fff; border:2px solid #e9b020; }
.fabm svg{ width:26px; height:26px; transition:transform .25s ease; }
html.jk-menu .fabm svg{ transform:rotate(45deg); }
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
${PILLS}{ visibility:hidden; opacity:0; pointer-events:none; }
html.jk-menu .jgfab, html.jk-menu .jkfab, html.jk-menu .jk-fab.jk-fab{ visibility:visible; opacity:1; pointer-events:auto; }

/* Inside the menu every option keeps its label */
html .jkfab.jkfab{ padding:0 18px 0 12px; }
html .jkfab .jkfab-lb, html .jk-fab.jk-fab .jk-fab-text{ max-width:160px; opacity:1; margin-left:10px; }
html .jk-fab.jk-fab .jk-fab-main{ padding:0 18px 0 12px; }
html .jk-fab .jk-fab-x{ display:none; }

@media (min-width:1024px){ .jgfab, .fabm, html .jkfab, html .jk-fab.jk-fab{ right:calc(24px + var(--jk-gx,0px)); } }
@media (prefers-reduced-motion:reduce){ .fabm svg{ transition:none; } }
@media print{ .fabm, .jgfab{ display:none } }
`;

export default function FabMenu() {
  const ref = useRef<HTMLAnchorElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("jk-menu", open);
    if (!open) return;
    window.dispatchEvent(new Event("resize")); // pulls the menu back on screen if it was dragged near the top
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
      <a ref={ref} href={HREF} data-astro-reload="" className="jgfab" aria-label="Play JournGo, the JourKnows news arcade">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2c3.5 2.5 5 6.5 4 11.5H8C7 8.500 8.500 4.500 12 2Z" />
          <path d="M8 10.500 5 14v3l3.500-1.500M16 10.500l3 3.500v3l-3.500-1.500M10 17.500 12 22l2-4.500" />
          <circle cx="12" cy="8.500" r="1.700" />
        </svg>
        <span className="jgfab-lb">Play JournGo</span>
      </a>
      <button ref={toggle} type="button" className="fabm" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu: JournGo, stories and community chat"}>
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
    </>
  );
}
