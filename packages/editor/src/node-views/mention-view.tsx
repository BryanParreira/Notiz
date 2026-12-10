import { type NodeViewComponentProps } from "@handlewithcare/react-prosemirror";
import { Facehash, stringHash } from "facehash";
import {
  Building2Icon,
  CalendarClockIcon,
  CalendarIcon,
  SquareCheckIcon,
  StickyNoteIcon,
  UserIcon,
} from "lucide-react";
import type { NodeSpec } from "prosemirror-model";
import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { cn } from "@notiz/utils";

import {
  type MentionPreview,
  useMentionPreviewResolver,
} from "../mention-preview";

export const mentionNodeSpec: NodeSpec = {
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  attrs: {
    id: { default: null },
    type: { default: null },
    label: { default: null },
  },
  parseDOM: [
    {
      tag: 'span.mention[data-mention="true"]',
      getAttrs(dom) {
        const el = dom as HTMLElement;
        return {
          id: el.getAttribute("data-id"),
          type: el.getAttribute("data-type"),
          label: el.getAttribute("data-label"),
        };
      },
    },
  ],
  toDOM(node) {
    return [
      "span",
      {
        class: "mention",
        "data-mention": "true",
        "data-id": node.attrs.id,
        "data-type": node.attrs.type,
        "data-label": node.attrs.label,
      },
      node.attrs.label || "",
    ];
  },
};

const GLOBAL_NAVIGATE_FUNCTION = "__NOTIZ_NAVIGATE__";
const MENTION_PREVIEW_DELAY_MS = 350;

function MentionPreviewCard({
  preview,
  left,
  top,
}: {
  preview: MentionPreview;
  left: number;
  top: number;
}) {
  return (
    <div
      role="tooltip"
      data-mention-preview
      style={{ left, top }}
      className={cn([
        "pointer-events-none fixed z-50 w-72 rounded-xl border p-3",
        "border-border bg-popover text-popover-foreground shadow-lg",
      ])}
    >
      <div className="truncate text-sm font-medium">{preview.title}</div>
      {preview.subtitle ? (
        <div className="text-muted-foreground mt-0.5 truncate text-xs">
          {preview.subtitle}
        </div>
      ) : null}
      {preview.body ? (
        <p className="text-muted-foreground mt-2 line-clamp-4 text-xs leading-relaxed">
          {preview.body}
        </p>
      ) : null}
    </div>
  );
}

const FACEHASH_BG_CLASSES = [
  "bg-amber-50 dark:bg-amber-950",
  "bg-rose-50 dark:bg-rose-950",
  "bg-violet-50 dark:bg-violet-950",
  "bg-blue-50 dark:bg-blue-950",
  "bg-teal-50 dark:bg-teal-950",
  "bg-green-50 dark:bg-green-950",
  "bg-cyan-50 dark:bg-cyan-950",
  "bg-fuchsia-50 dark:bg-fuchsia-950",
  "bg-indigo-50 dark:bg-indigo-950",
  "bg-yellow-50 dark:bg-yellow-950",
];

function getMentionFacehashBgClass(name: string) {
  const hash = stringHash(name);
  return FACEHASH_BG_CLASSES[hash % FACEHASH_BG_CLASSES.length];
}

function MentionAvatar({
  id,
  type,
  label,
}: {
  id: string;
  type: string;
  label: string;
}) {
  if (type === "human") {
    const facehashName = label || id || "?";
    const bgClass = getMentionFacehashBgClass(facehashName);
    return (
      <span className={cn(["mention-avatar", bgClass])}>
        <Facehash
          name={facehashName}
          size={16}
          showInitial={true}
          interactive={false}
          className="text-stone-950"
          colorClasses={[bgClass]}
        />
      </span>
    );
  }

  const Icon =
    type === "session"
      ? StickyNoteIcon
      : type === "organization"
        ? Building2Icon
        : type === "task"
          ? SquareCheckIcon
          : type === "event"
            ? CalendarClockIcon
            : type === "date"
              ? CalendarIcon
              : UserIcon;

  return (
    <span className="mention-avatar mention-avatar-icon">
      <Icon className="mention-inline-icon" />
    </span>
  );
}

export const MentionNodeView = forwardRef<HTMLElement, NodeViewComponentProps>(
  function MentionNodeView({ nodeProps, ...htmlAttrs }, ref) {
    const { node } = nodeProps;
    const { id, type, label } = node.attrs;
    const mentionId = String(id ?? "");
    const mentionType = String(type ?? "");
    const mentionLabel = String(label ?? "");
    const MAX_MENTION_LENGTH = 20;
    const displayLabel =
      mentionLabel.length > MAX_MENTION_LENGTH
        ? mentionLabel.slice(0, MAX_MENTION_LENGTH) + "\u2026"
        : mentionLabel;
    const path = `/app/${mentionType}/${mentionId}`;

    const handleClick = useCallback(
      (e: React.MouseEvent) => {
        e.preventDefault();
        setHover(null);
        const navigate = (window as any)[GLOBAL_NAVIGATE_FUNCTION];
        if (navigate) navigate(path);
      },
      [path],
    );

    const resolvePreview = useMentionPreviewResolver();
    const [hover, setHover] = useState<{
      preview: MentionPreview;
      left: number;
      top: number;
    } | null>(null);
    const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearHoverTimer = () => {
      if (hoverTimer.current) {
        clearTimeout(hoverTimer.current);
        hoverTimer.current = null;
      }
    };

    useEffect(() => clearHoverTimer, []);

    const handleMouseEnter = useCallback(
      (e: React.MouseEvent<HTMLAnchorElement>) => {
        if (!resolvePreview) return;
        const target = e.currentTarget;
        clearHoverTimer();
        hoverTimer.current = setTimeout(() => {
          const preview = resolvePreview(mentionType, mentionId);
          if (!preview) return;
          const rect = target.getBoundingClientRect();
          setHover({
            preview,
            left: Math.max(8, Math.min(rect.left, window.innerWidth - 296)),
            top: rect.bottom + 6,
          });
        }, MENTION_PREVIEW_DELAY_MS);
      },
      [resolvePreview, mentionType, mentionId],
    );

    const handleMouseLeave = useCallback(() => {
      clearHoverTimer();
      setHover(null);
    }, []);

    return (
      <span ref={ref} {...htmlAttrs}>
        <a
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          className="mention"
          data-mention="true"
          data-id={mentionId}
          data-type={mentionType}
          data-label={mentionLabel}
          href="javascript:void(0)"
          onClick={handleClick}
        >
          <MentionAvatar
            id={mentionId}
            type={mentionType}
            label={mentionLabel}
          />
          <span className="mention-text">{displayLabel}</span>
        </a>
        {hover
          ? createPortal(
              <MentionPreviewCard
                preview={hover.preview}
                left={hover.left}
                top={hover.top}
              />,
              document.body,
            )
          : null}
      </span>
    );
  },
);
