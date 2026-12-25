import { useEffect, useRef, useState } from "react";
import { makeDraggable } from "../utils/draggable";
import { COMMUNITY_HREF, isPlainLeftClick, openCommunity } from "../utils/communityTransition";

const HREF = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/journgo/`;

// One button that stretches into a pill holding Play JournGo, Stories for you (home page)
// and Community chat. While closed, it takes turns showing an animated drawing of each.
const Y = (px: number) => `calc(${px}px + env(safe-area-inset-bottom,0px) + var(--jk-gy,0px))`;
const CYCLE_MS = 3200;
type Face = "spark" | "journgo" | "stories" | "chat";
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const ICONS = {
  journgo:
    "M12 2c3.5 2.5 5 6.5 4 11.5H8C7 8.5 8.5 4.5 12 2ZM8 10.5 5 14v3l3.5-1.5M16 10.5l3 3.5v3l-3.5-1.5M10 17.5 12 22l2-4.5",
  stories: "M8 3h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 7v11a3 3 0 0 0 3 3h9M10 8h6M10 12h6",
  chat: "M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5ZM8.5 11.5h.01M12.5 11.5h.01M16.5 11.5h.01",
};

/** The vector animations shown on the closed button. */
function IdleArt({ face }: { face: Face }) {
  if (face === "spark")
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="art-spark">
        <path className="s1" d="M14 6c.8 4.600 2.400 6.200 7 7-4.600.8-6.200 2.400-7 7-.8-4.600-2.400-6.200-7-7 4.600-.8 6.200-2.400 7-7Z" />
        <path className="s2" d="M6 2.500c.4 2.100 1.400 3.100 3.500 3.500C7.400 6.400 6.400 7.400 6 9.500 5.600 7.400 4.600 6.400 2.500 6 4.600 5.600 5.600 4.600 6 2.500Z" />
        <path className="s3" d="M5 14.500c.25 1.300.9 1.950 2.200 2.200-1.300.25-1.950.9-2.200 2.200-.25-1.300-.9-1.950-2.200-2.200 1.300-.25 1.950-.9 2.200-2.200Z" />
      </svg>
    );
  if (face === "journgo")
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="art-rocket">
        <path className="speed v1" d="M4 3v3" />
        <path className="speed v2" d="M20 5v3" />
        <g className="ship">
          <path d="M12 2c3 2.200 4.300 5.600 3.500 9.800h-7C7.700 7.600 9 4.200 12 2ZM8.500 9.200 6 12v2.800l2.900-1.3M15.500 9.200 18 12v2.800l-2.900-1.3" />
          <circle cx="12" cy="7.500" r="1.400" />
          <path className="flame" d="M10 14.500c0 2.500 1 4.200 2 5.700 1-1.500 2-3.200 2-5.700" />
        </g>
      </svg>
    );
  if (face === "stories")
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="art-story">
        <path className="back" d="M3 7v11a3 3 0 0 0 3 3h9" />
        <g className="page">
          <rect x="6" y="3" width="14" height="15" rx="2" />
          <path className="ln l1" pathLength="1" d="M9.500 7.500h7" />
          <path className="ln l2" pathLength="1" d="M9.500 10.800h7" />
          <path className="ln l3" pathLength="1" d="M9.500 14.100h4" />
        </g>
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="art-chat">
      <g className="bubble">
        <path d="M21 11.500a8.400 8.400 0 0 1-12.400 7.400L3 21l2.100-5.600A8.400 8.400 0 1 1 21 11.500Z" />
        <circle className="dot d1" cx="8.700" cy="11.500" r="1.200" />
        <circle className="dot d2" cx="12.600" cy="11.500" r="1.200" />
        <circle className="dot d3" cx="16.500" cy="11.500" r="1.200" />
      </g>
    </svg>
  );
}

/** Full-screen "lift off" that grows out of the JournGo button, then loads the arcade. */
function launchJournGo(from: DOMRect) {
  const el = document.createElement("div");
  el.className = "jk-launch";
  el.setAttribute("role", "status");
  el.style.setProperty("--x", `${from.left + from.width / 2}px`);
  el.style.setProperty("--y", `${from.top + from.height / 2}px`);
  const stars = Array.from({ length: 28 }, (_, i) =>
    `<i style="left:${(i * 37) % 100}%;top:${(i * 53) % 100}%;animation-delay:${(i % 7) * 60}ms"></i>`
  ).join("");
  el.innerHTML = `${stars}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.journgo}"/></svg><b>Launching JournGo</b>`;
  document.body.appendChild(el);
  // Coming back with the browser's Back button must not leave the cover on screen.
  window.addEventListener("pageshow", () => el.remove(), { once: true });
  window.setTimeout(() => window.location.assign(HREF), 850);
}

const CSS = `
.fabm-dock{
  position:fixed; right:calc(16px + var(--jk-gx,0px)); bottom:${Y(20)}; z-index:152; width:56px; height:56px;
  filter:drop-shadow(0 6px 14px rgba(0,14,75,.28));
  -webkit-tap-highlight-color:transparent; touch-action:none; user-select:none; -webkit-user-select:none; -webkit-user-drag:none;
}
.fabm{ position:absolute; inset:0; width:56px; height:56px; padding:0; border:0; border-radius:50%; background:#e8efff; color:#000E4B; cursor:pointer; transition:scale .2s ease; }
.fabm:active{ scale:.92; }
.fabm svg, .fabm-item svg{ fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }

/* One face at a time: the old one leaves before the next arrives, so they never overlap */
.fabm-face{ position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
  opacity:0; transform:scale(.6); transition:opacity .18s ease, transform .18s ease; }
.fabm-face.on{ opacity:1; transform:scale(1); transition:opacity .25s ease .18s, transform .35s cubic-bezier(.34,1.56,.64,1) .18s; }
.fabm-face svg{ width:30px; height:30px; overflow:visible; }

/* The pill and the little neck that joins it to the button */
.fabm-pill{ position:absolute; left:0; bottom:62px; width:56px; padding:4px 0; border-radius:28px; background:#e8efff;
  display:flex; flex-direction:column; align-items:center; transform-origin:50% 100%;
  visibility:hidden; opacity:0; transform:translateY(20px) scale(.6,.2);
  transition:transform .28s ease, opacity .2s ease, visibility 0s .28s; }
.fabm-neck{ position:absolute; left:16px; bottom:52px; width:24px; height:14px; fill:#e8efff; pointer-events:none;
  transform-origin:50% 100%; transform:scaleY(0); opacity:0; transition:transform .15s ease, opacity .15s ease; }
html.jk-menu .fabm-pill{ visibility:visible; opacity:1; transform:none;
  transition:transform .42s cubic-bezier(.34,1.4,.64,1), opacity .15s ease, visibility 0s; }
html.jk-menu .fabm-neck{ transform:none; opacity:1; transition:transform .25s ease .1s, opacity .1s ease .1s; }

.fabm-item{ position:relative; width:48px; height:48px; padding:0; border:0; border-radius:50%; background:transparent; color:#000E4B;
  display:flex; align-items:center; justify-content:center; cursor:pointer; text-decoration:none; }
.fabm-item:hover{ color:#000E4B; background:rgba(0,14,75,.08); }
.fabm-item:active{ background:rgba(0,14,75,.16); }
.fabm-item svg{ width:23px; height:23px; }
.fabm-item b{ position:absolute; right:calc(100% + 12px); top:50%; translate:0 -50%; padding:6px 10px; border-radius:999px; background:#e8efff;
  font-size:12px; line-height:1; white-space:nowrap; pointer-events:none; opacity:0; transition:opacity .15s ease; }
.fabm-item:focus-visible b{ opacity:1; }
@media (hover:hover){ .fabm-item:hover b{ opacity:1; } }
.fabm:focus-visible, .fabm-item:focus-visible{ outline:3px solid #000E4B; outline-offset:-3px; }
.is-drag, .is-drag .fabm{ cursor:grabbing; }

/* Idle vector animations */
.art-spark path{ fill:currentColor; stroke:none; transform-box:fill-box; transform-origin:center; animation:jk-twinkle 1.6s ease-in-out infinite; }
.art-spark .s2{ animation-delay:-.5s; } .art-spark .s3{ animation-delay:-1.1s; }
@keyframes jk-twinkle{ 50%{ transform:scale(.65) rotate(20deg); } }
.art-rocket .ship{ animation:jk-hover 1.4s ease-in-out infinite; }
.art-rocket .flame{ stroke:#e9a100; transform-box:fill-box; transform-origin:50% 0; animation:jk-flame .28s ease-in-out infinite alternate; }
.art-rocket .speed{ animation:jk-speed .8s linear infinite; } .art-rocket .v2{ animation-delay:-.4s; }
@keyframes jk-hover{ 50%{ transform:translateY(-2px); } }
@keyframes jk-flame{ from{ transform:scaleY(.55); } to{ transform:scaleY(1.1); } }
@keyframes jk-speed{ from{ transform:translateY(-2px); opacity:0; } 40%{ opacity:.7; } to{ transform:translateY(12px); opacity:0; } }
.art-story .page{ transform-origin:6px 18px; animation:jk-page 1.6s ease-in-out infinite; }
.art-story .ln{ stroke-dasharray:1 1; animation:jk-write 2.4s ease-in-out infinite; }
.art-story .l2{ animation-delay:.18s; } .art-story .l3{ animation-delay:.36s; }
@keyframes jk-page{ 50%{ transform:rotate(5deg); } }
@keyframes jk-write{ 0%{ stroke-dashoffset:1; opacity:0; } 8%{ opacity:1; } 40%,85%{ stroke-dashoffset:0; opacity:1; } 100%{ stroke-dashoffset:0; opacity:0; } }
.art-chat .bubble{ transform-origin:3px 21px; animation:jk-talk 1.8s ease-in-out infinite; }
.art-chat .dot{ fill:currentColor; stroke:none; animation:jk-type 1.1s ease-in-out infinite; }
.art-chat .d2{ animation-delay:.15s; } .art-chat .d3{ animation-delay:.3s; }
@keyframes jk-talk{ 50%{ transform:scale(1.06) rotate(-4deg); } }
@keyframes jk-type{ 0%,60%,100%{ transform:translateY(0); opacity:.45; } 30%{ transform:translateY(-2.5px); opacity:1; } }

/* The original Community chat and Stories buttons stay mounted but unseen; the pill replaces them */
html .jkfab.jkfab, html .jkfab.jkfab *, html .jk-fab.jk-fab, html .jk-fab.jk-fab .jk-fab-main, html .jk-fab.jk-fab .jk-fab-x{
  visibility:hidden !important; pointer-events:none !important; box-shadow:none !important; animation:none !important; }

/* JournGo launch cover */
.jk-launch{ position:fixed; inset:0; z-index:9999; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:36px; overflow:hidden;
  background:radial-gradient(circle at 50% 60%, #14277a, #000E4B 65%); color:#e9b020; animation:jk-open .5s cubic-bezier(.7,0,.3,1) both; }
.jk-launch svg{ width:92px; height:92px; fill:none; stroke:currentColor; stroke-width:1.4; stroke-linecap:round; stroke-linejoin:round; animation:jk-lift .85s .1s cubic-bezier(.6,-.4,.7,1) both; }
.jk-launch b{ color:#fff; font-size:13px; letter-spacing:.18em; text-transform:uppercase; }
.jk-launch i{ position:absolute; width:2px; height:18px; border-radius:2px; background:rgba(255,255,255,.55); animation:jk-star .55s linear infinite; }
@keyframes jk-open{ from{ clip-path:circle(0 at var(--x) var(--y)); } to{ clip-path:circle(150% at var(--x) var(--y)); } }
@keyframes jk-lift{ 0%{ transform:translateY(20px) scale(.8); } 45%{ transform:translateY(16px) scale(1.05); } 100%{ transform:translateY(-70vh) scale(1.15); } }
@keyframes jk-star{ from{ transform:translateY(-40px); opacity:0; } 50%{ opacity:1; } to{ transform:translateY(120px); opacity:0; } }
@media (min-width:1024px){ .fabm-dock{ right:calc(24px + var(--jk-gx,0px)); } }
@media (prefers-reduced-motion:reduce){
  .fabm, .fabm-pill, .fabm-neck{ transition:none !important; }
  .fabm-face, .fabm-face.on{ transform:none; }
  .fabm-face svg *{ animation:none !important; }
}
@media print{ .fabm-dock{ display:none !important } }
`;

export default function FabMenu() {
  const dock = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [hasStories, setHasStories] = useState(false);
  const [face, setFace] = useState<Face>("spark");

  // "Stories for you" only exists on the home page, and mounts after this button does.
  const findStories = () => setHasStories(!!document.querySelector(".jk-fab"));

  // Take turns while the menu is closed. Open always shows the sparkle.
  useEffect(() => {
    findStories();
    if (open) return setFace("spark");
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      findStories();
      const order: Face[] = document.querySelector(".jk-fab")
        ? ["spark", "journgo", "stories", "chat"]
        : ["spark", "journgo", "chat"];
      setFace(f => order[(order.indexOf(f) + 1) % order.length]);
    }, CYCLE_MS);
    return () => window.clearInterval(timer);
  }, [open]);

  const onToggle = () => {
    navigator.vibrate?.(10);
    findStories();
    setOpen(o => !o);
  };

  const onPlay = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Leave new-tab clicks and reduced-motion users with the plain link.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reducedMotion()) return;
    e.preventDefault();
    launchJournGo(e.currentTarget.getBoundingClientRect());
  };

  const onStories = () => {
    const el = document.querySelector<HTMLElement>(".jk-fab .jk-fab-main") ?? document.querySelector<HTMLElement>(".jk-fab");
    // Next tick, so this click has finished before the stories panel starts listening for outside clicks.
    window.setTimeout(() => el?.click(), 0);
  };

  const onChat = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainLeftClick(e)) return;
    e.preventDefault();
    // Measured now, before the pill folds away, so the circle grows from the icon that was tapped.
    const r = e.currentTarget.getBoundingClientRect();
    openCommunity({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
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

  // The button and the open pill drag as one piece.
  useEffect(() => {
    const a = dock.current && makeDraggable(dock.current, { ignore: ".fabm-pill" });
    const b = pill.current && makeDraggable(pill.current);
    return () => {
      a?.();
      b?.();
    };
  }, []);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div ref={dock} className="fabm-dock">
        <button
          ref={toggle}
          type="button"
          className="fabm"
          onClick={onToggle}
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu: JournGo, stories and community chat"}
        >
          {(["spark", "journgo", "stories", "chat"] as Face[]).map(f => (
            <span key={f} className={f === (open ? "spark" : face) ? "fabm-face on" : "fabm-face"}>
              <IdleArt face={f} />
            </span>
          ))}
        </button>
        <svg className="fabm-neck" viewBox="0 0 24 14" aria-hidden="true">
          <path d="M0 0C9 4 9 10 0 14H24C15 10 15 4 24 0Z" />
        </svg>
        <div ref={pill} className="fabm-pill">
          <a className="fabm-item" href={HREF} onClick={onPlay} data-astro-reload="" aria-label="Play JournGo, the JourKnows news arcade">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={ICONS.journgo} />
            </svg>
            <b>Play JournGo</b>
          </a>
          {hasStories && (
            <button type="button" className="fabm-item" onClick={onStories} aria-label="Stories for you">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={ICONS.stories} />
              </svg>
              <b>Stories for you</b>
            </button>
          )}
          <a className="fabm-item" href={COMMUNITY_HREF} onClick={onChat} data-astro-reload="" aria-label="Community chat">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={ICONS.chat} />
            </svg>
            <b>Community chat</b>
          </a>
        </div>
      </div>
    </>
  );
}
