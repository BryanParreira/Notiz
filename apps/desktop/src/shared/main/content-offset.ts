import { useLayoutEffect, useState } from "react";

// The sidebar is a panel too, so the content panel has to be asked for by name.
const CONTENT_SELECTOR = '[data-panel-id="classic-main-content"]';

/** How far the content area's center sits from the window's center, in px. */
export function useMainContentCenterOffset() {
  const [contentOffset, setContentOffset] = useState(0);

  // Measured before paint so a popup never appears in one place and then jumps.
  useLayoutEffect(() => {
    const computeOffset = () => {
      const content = document.querySelector(CONTENT_SELECTOR);
      if (!content) {
        setContentOffset(0);
        return;
      }

      const rect = content.getBoundingClientRect();
      setContentOffset(rect.left + rect.width / 2 - window.innerWidth / 2);
    };

    computeOffset();
    window.addEventListener("resize", computeOffset);

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(computeOffset)
        : null;
    const content = document.querySelector(CONTENT_SELECTOR);
    if (content) resizeObserver?.observe(content);

    return () => {
      window.removeEventListener("resize", computeOffset);
      resizeObserver?.disconnect();
    };
  }, []);

  return contentOffset;
}
