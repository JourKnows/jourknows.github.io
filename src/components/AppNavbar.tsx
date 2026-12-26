import React, { useState, useEffect } from "react";
import useBreakpoint from "../utils/useBreakpoint";
import CommunityFab, { CommunityArriveGuard } from "./CommunityFab";
import FabMenu from "./FabMenu";
import MobileTabs from "./MobileTabs";
import { COMMUNITY_HREF as COMMUNITY_PATH, isPlainLeftClick, openCommunity } from "../utils/communityTransition";

// Desk banner (phones): printed into the page so it applies before the banner is first drawn.
const DESK_BANNER = "(() => {\n  // Runs while the page is still loading, so the desk banner is never painted big first.\n  const run = () => {\n    const label = Array.from(document.querySelectorAll(\"body div, body p, body span\")).find(\n      el => !el.children.length && /^\\s*jourknows desk\\b/i.test(el.textContent || \"\") && !el.closest(\".jk-rail, .jk-menu\")\n    );\n    let box = label && label.parentElement;\n    while (box && box !== document.body && !box.querySelector(\"h1\")) box = box.parentElement;\n    if (!box || box === document.body) return false;\n    box.classList.add(\"jk-desk-compact\");\n    const all = Array.from(box.querySelectorAll(\"a, button\")).find(a => /^\\s*all desks\\s*$/i.test(a.textContent || \"\"));\n    if (all && all.parentElement !== box) all.parentElement.classList.add(\"jk-m-hide\");\n    box.style.removeProperty(\"margin-left\");\n    if (matchMedia(\"(max-width: 767px)\").matches) {\n      const r = box.getBoundingClientRect();\n      const off = (document.documentElement.clientWidth - r.width) / 2 - r.left + parseFloat(getComputedStyle(box).marginLeft);\n      box.style.setProperty(\"margin-left\", off + \"px\", \"important\");\n    }\n    return true;\n  };\n  const watch = new MutationObserver(() => run() && watch.disconnect());\n  watch.observe(document.documentElement, { childList: true, subtree: true });\n  addEventListener(\"load\", () => { run(); watch.disconnect(); });\n  addEventListener(\"resize\", run);\n})();\n";

const DESK_ROW = "(() => {\n  // Before first paint: highlight the current desk and keep the row where the reader left it.\n  const rail = document.querySelector(\".jk-rail\");\n  if (!rail || !matchMedia(\"(max-width: 767px)\").matches) return;\n  const clean = p => p.replace(/\\/$/, \"\");\n  const here = clean(location.pathname);\n  const links = Array.from(rail.querySelectorAll(\"a\"));\n  const on = links.find(a => clean(a.pathname) === here && a.getAttribute(\"href\") !== \"#saved\");\n  if (on) on.setAttribute(\"aria-current\", \"page\");\n  try { rail.scrollLeft = +sessionStorage.getItem(\"jk-rail\") || 0; } catch {}\n  if (on && (on.offsetLeft < rail.scrollLeft || on.offsetLeft + on.offsetWidth > rail.scrollLeft + rail.clientWidth))\n    rail.scrollLeft = on.offsetLeft - 14;\n  addEventListener(\"pagehide\", () => { try { sessionStorage.setItem(\"jk-rail\", rail.scrollLeft); } catch {} });\n})();\n";

export default function AppNavbar({
  activeHref,
  navLinks = [{ label: "HOME", href: "/" }],
}: {
  activeHref?: string;
  navLinks?: { label: string; href: string }[];
}) {
  const { isMobile, isTablet } = useBreakpoint();
  const compact = isMobile || isTablet;

  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Menu / desks sheet: lock the page behind it, close on Escape or when returning with Back.
  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", key);
    window.addEventListener("pagehide", close);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", key);
      window.removeEventListener("pagehide", close);
    };
  }, [menuOpen]);

  // "Elsewhere in the newsroom" is tagged here and hidden by CSS on phones only.
  useEffect(() => {
    const tag = () =>
      document.querySelectorAll("h2, h3").forEach(h => {
        if (!/elsewhere in the newsroom/i.test(h.textContent || "")) return;
        (h.closest("section, aside") || h.parentElement)?.classList.add("jk-m-hide");
      });
    tag();
    window.addEventListener("load", tag);
    return () => window.removeEventListener("load", tag);
  }, []);

  // Phone desk row. On the home page it filters the stories in place; elsewhere it opens the page.
  const railRef = React.useRef<HTMLElement>(null);
  const [onHome, setOnHome] = useState(false);
  const [desk, setDesk] = useState("all");
  const [path, setPath] = useState("");
  useEffect(() => {
    setOnHome(!!document.querySelector(".m-home"));
    setPath(window.location.pathname.replace(/\/$/, ""));
  }, []);
  useEffect(() => {
    const rail = railRef.current;
    const on = rail?.querySelector<HTMLElement>('[aria-current="page"]');
    // Only the row moves, never the page.
    if (rail && on && (on.offsetLeft < rail.scrollLeft || on.offsetLeft + on.offsetWidth > rail.scrollLeft + rail.clientWidth))
      rail.scrollLeft = on.offsetLeft - (rail.clientWidth - on.offsetWidth) / 2;
  }, [path, desk, onHome]);
  const pickDesk = (e: React.MouseEvent<HTMLAnchorElement>, key: string, href: string) => {
    const filter = document.querySelector<HTMLButtonElement>(`.m-home .m-pills button[data-desk="${key}"]`);
    if (!filter || (key !== "all" && key !== "saved") || !isPlainLeftClick(e)) return handleNavClick(e, href);
    e.preventDefault();
    filter.click();
    setDesk(key);
    window.scrollTo(0, 0);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length > 0) {
      window.location.href = `/search?q=${encodeURIComponent(searchQuery)}`;
    }
  };

  const isActive = (href: string) => {
    if (!activeHref) return false;
    if (href === "/") return activeHref === "/" || activeHref === "/search";
    return activeHref.startsWith(href);
  };

  const NAVBAR_ORDER = [
    "HOME",
    "VIDEOS",
    "NEWS",
    "SPORTS",
    "OPINION",
    "FEATURE",
    "SCI-TECH",
    "EXPLAINER",
    "LITERARY",
    "CARTOON",
    "CARTOONING",
    "BROADCAST",
    "COMMUNITY",
  ];

  // The community chat is a standalone page in /public/community, not an Astro route,
  // so it is added here (every page gets it) and opened with a full page load.
  const COMMUNITY_HREF = COMMUNITY_PATH;

  // Opening the chat from a nav link plays the same expanding-circle transition as the floating button.
  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (href !== COMMUNITY_HREF || !isPlainLeftClick(e)) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    setMenuOpen(false);
    openCommunity({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  };
  const allLinks = navLinks.some(l => l.href === COMMUNITY_HREF)
    ? navLinks
    : [...navLinks, { label: "COMMUNITY", href: COMMUNITY_HREF }];

  const sortedNavLinks = [...allLinks].sort((a, b) => {
    const aIdx = NAVBAR_ORDER.indexOf(a.label.toUpperCase());
    const bIdx = NAVBAR_ORDER.indexOf(b.label.toUpperCase());
    if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
    if (aIdx !== -1) return -1;
    if (bIdx !== -1) return 1;
    return a.label.localeCompare(b.label);
  });

  return (
    <>
      <CommunityArriveGuard />
      {/* Site Banner (MUST STAY INTACT AND UNMODIFIED ABOVE HEADER) */}
      <a
        href="/"
        className="hidden sm:block cursor-pointer group"
        style={{
          width: "100%",
          aspectRatio: "1024 / 85",
          overflow: "hidden",
          position: "relative",
        }}
      >
        <img
          src="/assets/site-banner.jpeg"
          alt="Site banner"
          className="transition-transform duration-[800ms] group-hover:scale-[1.02]"
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: "block",
          }}
        />
        <img
          src="/assets/site-logo.png"
          alt="Site logo"
          className="transition-opacity duration-[800ms] group-hover:opacity-80"
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            height: "90%",
            aspectRatio: "311 / 224",
            objectFit: "contain",
          }}
        />
      </a>

      {/* 
        The Apple Liquid Glass Architecture Wrapper
        pointer-events-none lets users click articles under the pill's negative space.
      */}
      <header
        className="jk-header sticky top-0 w-full z-[200] flex justify-center pointer-events-none"
      >
        <div
          className={`pointer-events-auto flex items-center justify-between relative transition-[box-shadow,border-color] duration-300 ${
            compact
              ? // Mobile: one solid navy bar. Same height and colour at every scroll position, so the
                // ticker and content below never shift and no second backdrop layer shows through.
                `jk-nav-m ${isScrolled ? "is-scrolled" : "is-top"} w-full border-b ${
                  isScrolled
                    ? "border-black/10 shadow-[0_8px_20px_rgba(0,4,109,0.12)]"
                    : "border-black/5"
                }`
              : // Desktop: fixed, full-width solid bar (flush with the page, no floating pill)
                `w-full rounded-none bg-white border-b border-black/5 ${
                  isScrolled
                    ? "shadow-[0_6px_18px_rgba(0,0,0,0.12)]"
                    : "shadow-[0_2px_16px_rgba(0,0,0,0.03)]"
                }`
          }`}
          style={{
            padding: compact ? "0 14px" : "0 32px",
            height: compact ? 54 : 60,
            maxWidth: "100%",
            ...(compact
              ? {}
              : {
                  display: "grid",
                  gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)",
                  columnGap: 16,
                }),
          }}
        >
          {/* Left side / Search */}
          <div className="flex items-center">
            {compact ? (
              <button
                onClick={() => setSearchOpen(s => !s)}
                className="jk-btn bg-transparent border-none cursor-pointer p-1.5 shrink-0 outline-none hover:bg-white/10 rounded-full transition-colors"
                aria-label="Search"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="rgba(255,255,255,0.85)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="11" cy="11" r="8"></circle>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                </svg>
              </button>
            ) : (
              <form onSubmit={handleSearch} className="flex items-center gap-2">
                <div className="relative flex items-center group">
                  <button
                    type="submit"
                    className="absolute left-3 opacity-60 bg-transparent border-none outline-none cursor-pointer"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#000060"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="11" cy="11" r="8"></circle>
                      <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                    </svg>
                  </button>
                  <input
                    type="text"
                    placeholder="Search..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="bg-black/5 rounded-full h-[32px] pl-10 pr-4 w-full max-w-[210px] outline-none text-[#000060] font-sans text-[13px] border border-black/5 focus:border-white/80 focus:bg-white/80 transition-all duration-300 shadow-[inset_0_2px_4px_rgba(0,0,0,0.06)] placeholder:text-[#000060]/50 hover:bg-black/10"
                  />
                </div>
              </form>
            )}
          </div>

          {/* Logo (Centered Absolute, Mobile Baseline ONLY) */}
          {compact && (
            <a
              href="/"
              className="absolute left-[50%] top-[50%] translate-x-[-50%] translate-y-[-50%] flex items-center justify-center cursor-pointer outline-none no-underline z-10 hover:opacity-80 transition-opacity"
            >
              <img
                src={compact ? "/assets/logo-navy.png" : "/assets/site-logo.png"}
                alt="JourKnows"
                className="object-contain shrink-0"
                style={{ height: 30, width: "auto" }}
              />
            </a>
          )}

          {/* Desktop nav links */}
          {!compact && (
            <nav className="flex items-center justify-center z-10 h-full">
              <div className="flex items-center justify-center gap-0.5 lg:gap-1 h-full">
                {sortedNavLinks.map(link => {
                  const active = isActive(link.href);
                  return (
                    <a
                      key={link.label}
                      href={link.href}
                      data-astro-reload={link.href === COMMUNITY_HREF ? "" : undefined}
                      onClick={e => handleNavClick(e, link.href)}
                      className={`relative font-display flex items-center justify-center h-full text-[12px] lg:text-[13px] tracking-[0.5px] uppercase no-underline whitespace-nowrap transition-all duration-300 px-2.5 lg:px-3 ${
                        active
                          ? "font-extrabold text-[#000060]"
                          : "font-semibold text-[#555555] hover:text-[#000060] hover:bg-white/40 rounded-md my-2"
                      }`}
                      style={{ height: "calc(100% - 16px)" }}
                    >
                      {link.label}
                      {/* Active indicator bar */}
                      {active && (
                        <span className="absolute bottom-[-8px] left-0 w-full h-[3px] bg-[#000060] rounded-t-sm" />
                      )}
                    </a>
                  );
                })}
              </div>
            </nav>
          )}

          {/* Hamburger (Mobile Right) */}
          {compact && (
            <button
              onClick={() => setMenuOpen(s => !s)}
              className="jk-burger jk-btn bg-transparent border-none cursor-pointer p-1.5 shrink-0 outline-none hover:bg-white/10 rounded-full transition-colors"
              aria-label="Menu"
            >
              <div className="flex flex-col gap-[5px] w-6">
                {[0, 1, 2].map(i => (
                  <span
                    key={i}
                    className="block h-[2.5px] rounded-sm bg-white origin-center transition-all duration-300"
                    style={{
                      transform: menuOpen
                        ? i === 1
                          ? "scaleX(0)"
                          : i === 0
                            ? "translateY(7.5px) rotate(45deg)"
                            : "translateY(-7.5px) rotate(-45deg)"
                        : "none",
                    }}
                  />
                ))}
              </div>
            </button>
          )}
        </div>

        {/* Mobile Search Input Overlay (Apple Liquid Glass) */}
        {compact && searchOpen && (
          <div className="absolute top-[100%] left-0 right-0 w-full pointer-events-auto bg-[#000020]/50 backdrop-blur-xl backdrop-saturate-[200%] border-b border-white/10 py-3 px-4 shadow-[0_20px_50px_rgba(0,0,0,0.3)] transform-gpu will-change-transform transition-all animate-[jkFadeUp_0.25s_cubic-bezier(0.16,1,0.3,1)_both]">
            <form onSubmit={handleSearch}>
              <div className="relative">
                <div className="absolute left-4 top-[50%] translate-y-[-50%] opacity-70">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="11" cy="11" r="8"></circle>
                    <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                  </svg>
                </div>
                <input
                  autoFocus
                  placeholder="Search articles…"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full bg-white/10 border border-white/20 rounded-[16px] py-3 pl-12 pr-4 text-white font-display text-[16px] outline-none placeholder:text-white/60 focus:border-white/50 focus:bg-white/20 transition-all shadow-[inset_0_2px_8px_rgba(0,0,0,0.15)]"
                />
              </div>
            </form>
          </div>
        )}
      </header>

      {/* Mobile Modal Menu (Centered Apple Liquid Glass) */}
      {compact && menuOpen && (
        <div
          onClick={() => setMenuOpen(false)}
          className="jk-menu fixed inset-0 z-[199] bg-black/50 backdrop-blur-md transition-opacity duration-300 flex items-center justify-center p-5 transform-gpu will-change-transform"
        >
          <nav
            onClick={e => e.stopPropagation()}
            className="w-[min(400px,100%)] max-h-[90vh] flex flex-col bg-[#000020]/60 backdrop-blur-xl backdrop-saturate-[200%] shadow-[0_30px_60px_rgba(0,0,0,0.6)] rounded-[32px] pt-6 pb-6 sm:pb-8 transform-gpu will-change-transform animate-[jkPopIn_0.35s_cubic-bezier(0.16,1,0.3,1)_both] border border-white/20 transition-all duration-300"
          >
            <div className="px-7 py-2 font-display font-black text-[12px] text-white/50 tracking-[2px] mb-3 uppercase text-center shrink-0">
              Menu
            </div>

            {/* Scrollable Links Container */}
            <div
              className="mx-5 bg-white/10 rounded-[24px] overflow-y-auto shadow-[inset_0_1px_1px_rgba(255,255,255,0.15),0_8px_20px_rgba(0,0,0,0.2)] border border-white/10 shrink"
              style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
            >
              <style
                dangerouslySetInnerHTML={{
                  __html: `
                .overflow-y-auto::-webkit-scrollbar { display: none; }
              `,
                }}
              />
              {sortedNavLinks.map((link, idx, arr) => (
                <a
                  key={link.label}
                  href={link.href}
                  data-desk={link.label.toLowerCase()}
                  aria-current={isActive(link.href) ? "page" : undefined}
                  data-astro-reload={link.href === COMMUNITY_HREF ? "" : undefined}
                  onClick={e => handleNavClick(e, link.href)}
                  className={`block w-full text-center border-none cursor-pointer font-display text-[16px] text-white py-4 px-6 tracking-[1px] outline-none no-underline transition-all duration-300 active:bg-white/20 active:scale-[0.98] ${
                    isActive(link.href)
                      ? "font-extrabold bg-white/20"
                      : "font-medium hover:bg-white/10"
                  } ${idx !== arr.length - 1 ? "border-b border-white/10" : ""}`}
                >
                  {link.label}
                </a>
              ))}
            </div>

            <div className="mt-8 flex justify-center">
              <button
                onClick={() => setMenuOpen(false)}
                className="bg-white/10 hover:bg-white/20 active:bg-white/30 active:scale-95 transition-all duration-300 text-white font-display font-bold text-[14px] tracking-[1px] px-8 py-3 rounded-full border border-white/20 shadow-[0_8px_16px_rgba(0,0,0,0.2)]"
              >
                CLOSE
              </button>
            </div>
          </nav>
        </div>
      )}

      {/* Phones only: the menu's links, as one swipeable row under the top bar */}
      <nav className="jk-rail" aria-label="Desks" ref={railRef}>
        {sortedNavLinks
          .filter(link => link.href !== COMMUNITY_HREF)
          .map(link => {
            const home = link.label.toUpperCase() === "HOME";
            const key = home ? "all" : link.label.toLowerCase().replace(/ /g, "-");
            const active = onHome ? desk === key : path === link.href.replace(/\/$/, "");
            return (
              <a
                key={link.label}
                href={link.href}
                aria-current={active ? "page" : undefined}
                data-astro-reload={link.href === COMMUNITY_HREF ? "" : undefined}
                onClick={e => pickDesk(e, key, link.href)}
              >
                {home ? "Headlines" : link.label}
              </a>
            );
          })}
        {onHome && (
          <a href="#saved" aria-current={desk === "saved" ? "page" : undefined} onClick={e => pickDesk(e, "saved", "#saved")}>
            Saved
          </a>
        )}
      </nav>
      <script dangerouslySetInnerHTML={{ __html: DESK_ROW }} />

      <script dangerouslySetInnerHTML={{ __html: DESK_BANNER }} />

      {/* Phones only: holds the place of the fixed top bar */}
      <div className="jk-nav-space" aria-hidden="true" />

      {/* Floating community chat button (every page, thumb-reachable on mobile) */}
      <CommunityFab />
      <FabMenu />

      {/* Phones only: bottom bar, on every page */}
      <MobileTabs />
    </>
  );
}
