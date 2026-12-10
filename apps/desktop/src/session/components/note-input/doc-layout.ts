import type { EditorView } from "prosemirror-view";
import { useEffect, useState } from "react";

const META_GAP_ABOVE = 16;
const META_GAP_BELOW = 44;

/**
 * Keeps the date and author chips just under the title. The title is the
 * editor's first heading, so the chips sit in its bottom margin, which is
 * sized to fit them.
 */
export function useMetaUnderTitle(
  view: EditorView | null,
  wrapper: HTMLElement | null,
  meta: HTMLElement | null,
): number | null {
  const [top, setTop] = useState<number | null>(null);

  useEffect(() => {
    if (!view || !wrapper || !meta) return;
    const root = view.dom as HTMLElement;
    let frame = 0;

    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        root.style.setProperty(
          "--note-title-gap",
          `${meta.offsetHeight + META_GAP_ABOVE + META_GAP_BELOW}px`,
        );
        const title = root.firstElementChild as HTMLElement | null;
        if (!title) return setTop(null);
        const bottom =
          title.getBoundingClientRect().bottom -
          wrapper.getBoundingClientRect().top;
        setTop(Math.round(bottom + META_GAP_ABOVE));
      });
    };

    const resize = new ResizeObserver(measure);
    resize.observe(root);
    resize.observe(meta);
    const mutations = new MutationObserver(measure);
    mutations.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    measure();

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutations.disconnect();
      root.style.removeProperty("--note-title-gap");
    };
  }, [view, wrapper, meta]);

  return top;
}
