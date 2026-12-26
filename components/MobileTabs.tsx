import React, { useEffect, useState } from "react";
import { openCommunity, isPlainLeftClick } from "../utils/communityTransition";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// Return animation. Printed into the page so it runs before the first paint.
const ARRIVE = "  // Return to JourKnows: land the rocket (from JournGo) or close the circle (from Community).\n  // Runs before the page is painted, so there is no flash first.\n  (() => {\n    const el = document.querySelector(\".m-launch\");\n    const label = el.querySelector(\"b\");\n    let done = 0;\n    const arrive = fresh => {\n      clearTimeout(done);\n      el.classList.remove(\"on\", \"land\", \"circle\");\n      label.textContent = \"Launching JournGo\";\n      let from = null;\n      try { from = sessionStorage.getItem(\"jk-away\"); sessionStorage.removeItem(\"jk-away\"); } catch {}\n      if (!from || !matchMedia(\"(max-width: 767px)\").matches || matchMedia(\"(prefers-reduced-motion: reduce)\").matches) return;\n      label.textContent = \"Back to JourKnows\";\n      el.classList.add(\"land\");\n      if (from === \"community\") el.classList.add(\"circle\");\n      done = setTimeout(() => el.classList.remove(\"land\", \"circle\"), 1150);\n    };\n    arrive(true);\n    addEventListener(\"pageshow\", e => { if (e.persisted) arrive(false); });\n  })();\n";

// Waits for the Stories launcher to hydrate, so an early tap still works.
function openStories(tries = 0) {
  const b = document.querySelector<HTMLButtonElement>(".jk-fab-main");
  if (b && !b.closest("astro-island[ssr]")) b.click();
  else if (tries < 20) window.setTimeout(() => openStories(tries + 1), 250);
}

export default function MobileTabs() {
  const [onHome, setOnHome] = useState(false);
  useEffect(() => setOnHome(!!document.querySelector(".m-home")), []);

  useEffect(() => {

  // Community: the same expanding circle the site already uses.
  document.getElementById("m-community")?.addEventListener("click", e => {
    if (!isPlainLeftClick(e as any)) return;
    e.preventDefault();
    try { sessionStorage.setItem("jk-away", "community"); } catch {}
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    openCommunity({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  });

  // JournGo: rocket launch, then open the page.
  const go = document.getElementById("m-journgo") as HTMLAnchorElement | null;
  const launch = document.querySelector<HTMLElement>(".m-launch");
  let timer = 0;
  go?.addEventListener("click", e => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!launch || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    try { sessionStorage.setItem("jk-away", "journgo"); } catch {}
    launch.classList.add("on");
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      location.assign(go.href);
      // Slow or no connection: never leave the reader stuck behind the overlay.
      timer = window.setTimeout(() => launch.classList.remove("on"), 6000);
    }, 850);
  });
  // Leaving again after Back: cancel any pending launch.
  window.addEventListener("pagehide", () => clearTimeout(timer));
  }, []);

  return (
    <>
      <nav className="m-tabs" aria-label="Main">
        <a href={`${BASE}/`} aria-current={onHome ? "page" : undefined}><svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/></svg>Home</a>
        {onHome ? (
          <button type="button" onClick={() => openStories()}><svg viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M3 6v12M21 6v12"/></svg>Stories</button>
        ) : (
          <a href={`${BASE}/?stories`}><svg viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M3 6v12M21 6v12"/></svg>Stories</a>
        )}
        <a id="m-journgo" data-astro-reload href={`${BASE}/journgo/`}><svg viewBox="0 0 24 24"><path d="M7 8h10a5 5 0 010 10l-3-3h-4l-3 3A5 5 0 017 8zM8 10v4M6 12h4"/></svg>JournGo</a>
        <a id="m-community" data-astro-reload href={`${BASE}/community/`}><svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>Community</a>
      </nav>
      <div className="m-launch" aria-hidden="true" suppressHydrationWarning>
  {Array.from({ length: 28 }, (_, i) => (
    <i key={i} style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 100}%`, animationDelay: `${(i % 7) * 60}ms` }} />
  ))}
  <svg className="m-rocket" viewBox="0 0 24 24">
    <path d="M12 2c3.5 2.5 5 6.5 4 11.5H8C7 8.5 8.5 4.5 12 2ZM8 10.5 5 14v3l3.5-1.5M16 10.5l3 3.5v3l-3.5-1.5M10 17.5 12 22l2-4.5" />
  </svg>
  <b suppressHydrationWarning>Launching JournGo</b>
</div>
      <script dangerouslySetInnerHTML={{ __html: ARRIVE }} />
    </>
  );
}
