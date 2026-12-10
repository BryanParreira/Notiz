import type { EditorView } from "prosemirror-view";
import { useEffect, useState } from "react";

import { cn } from "@notiz/utils";

type Heading = { element: HTMLElement; text: string; level: number };

function readHeadings(root: HTMLElement): Heading[] {
  const headings: Heading[] = [];
  Array.from(root.children).forEach((child, index) => {
    // The first heading is the note's title.
    if (index === 0) return;
    const match = /^H([1-3])$/.exec(child.tagName);
    const text = child.textContent?.trim();
    if (match && text) {
      headings.push({
        element: child as HTMLElement,
        text,
        level: Number(match[1]),
      });
    }
  });
  return headings;
}

function sameHeadings(a: Heading[], b: Heading[]) {
  return (
    a.length === b.length &&
    a.every(
      (h, i) =>
        h.element === b[i].element &&
        h.text === b[i].text &&
        h.level === b[i].level,
    )
  );
}

/**
 * A slim outline in the left margin: one bar per section heading, the
 * current section highlighted. Hovering shows the headings by name.
 */
export function NoteOutline({
  view,
  scroller,
}: {
  view: EditorView | null;
  scroller: HTMLElement | null;
}) {
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!view) return;
    const root = view.dom as HTMLElement;
    let frame = 0;
    const read = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = readHeadings(root);
        setHeadings((current) =>
          sameHeadings(current, next) ? current : next,
        );
      });
    };
    const observer = new MutationObserver(read);
    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    read();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [view]);

  useEffect(() => {
    if (!scroller || headings.length === 0) return;
    const update = () => {
      const line = scroller.getBoundingClientRect().top + 96;
      let current = 0;
      headings.forEach((heading, index) => {
        if (heading.element.getBoundingClientRect().top <= line)
          current = index;
      });
      setActive(current);
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    return () => scroller.removeEventListener("scroll", update);
  }, [scroller, headings]);

  if (headings.length < 2) return null;

  const jump = (heading: Heading) => {
    heading.element.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <nav
      aria-label="Outline"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      className="absolute top-1/2 left-5 z-10 max-h-[70%] -translate-y-1/2"
    >
      <ul
        className={cn([
          "flex max-h-[60vh] flex-col overflow-y-auto transition-all",
          open
            ? "border-border bg-popover w-60 gap-0.5 rounded-xl border p-2 shadow-lg"
            : "w-6 gap-2 py-2",
        ])}
      >
        {headings.map((heading, index) => (
          <li key={index}>
            <button
              type="button"
              onClick={() => jump(heading)}
              aria-current={index === active ? "location" : undefined}
              className={cn([
                "flex w-full items-center text-left",
                open ? "hover:bg-accent rounded-md px-2 py-1 text-sm" : "h-1.5",
              ])}
              style={
                open
                  ? {
                      paddingLeft: `${8 + Math.max(0, heading.level - 2) * 12}px`,
                    }
                  : {}
              }
            >
              {open ? (
                <span
                  className={cn([
                    "truncate",
                    index === active
                      ? "text-foreground font-medium"
                      : "text-muted-foreground",
                  ])}
                >
                  {heading.text}
                </span>
              ) : (
                <span
                  aria-label={heading.text}
                  className={cn([
                    "block h-0.5 rounded-full transition-colors",
                    heading.level <= 2 ? "w-5" : "ml-1 w-3",
                    index === active
                      ? "bg-foreground"
                      : "bg-muted-foreground/40",
                  ])}
                />
              )}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
