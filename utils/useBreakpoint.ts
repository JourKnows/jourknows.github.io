import { useState, useEffect } from "react";

export default function useBreakpoint() {
  const getW = () => (typeof window !== "undefined" ? window.innerWidth : 1200);
  // Start from the server value so hydration matches; measure right after mounting.
  const [w, setW] = useState(1200);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const h = () => setW(window.innerWidth);
    h();
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);

  return {
    isMobile: w < 640,
    isTablet: w >= 640 && w < 1024,
    isDesktop: w >= 1024,
    w,
  };
}
