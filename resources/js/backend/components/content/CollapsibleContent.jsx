import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

import { cn } from "@backend/lib/utils";
import { sanitizeHtml } from "@backend/components/text-editor/utils/html";

const DEFAULT_TEXT_LIMIT = 420;
const DEFAULT_HTML_LIMIT = 900;
const DEFAULT_COLLAPSED_HEIGHT = 128;

export default function CollapsibleContent({
    children,
    className,
    content,
    defaultExpanded = false,
    html,
    labels,
    maxHeight,
    options = {},
}) {
    const contentRef = useRef(null);
    const {
        as: Component = "div",
        buttonClassName,
        collapsedHeightClassName,
        contentKey,
        disabled = false,
        expanded: controlledExpanded,
        fadeSize = "2.5rem",
        htmlLimit,
        maxHeight: optionMaxHeight,
        onExpandedChange,
        resetOnContentChange = true,
        rootClassName,
        showFade = true,
        showToggle = true,
        textLimit,
    } = options;
    const resolvedMaxHeight = maxHeight ?? optionMaxHeight ?? DEFAULT_COLLAPSED_HEIGHT;
    const resolvedHtmlLimit = htmlLimit ?? DEFAULT_HTML_LIMIT;
    const resolvedTextLimit = textLimit ?? DEFAULT_TEXT_LIMIT;
    const resolvedButtonClassName = buttonClassName;
    const numericCollapsedHeight = numericHeightValue(resolvedMaxHeight);
    const collapsedMaxHeight = maxHeightStyle(resolvedMaxHeight);
    const isControlled = controlledExpanded !== undefined;
    const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
    const [hasVisualOverflow, setHasVisualOverflow] = useState(false);
    const rawContent = html ?? content ?? (typeof children === "string" ? children : "");
    const sanitizedHtml = useMemo(() => html !== undefined ? sanitizeHtml(rawContent) : "", [html, rawContent]);
    const plainText = useMemo(() => plainTextFromHtml(html !== undefined ? sanitizedHtml : rawContent), [html, rawContent, sanitizedHtml]);
    const hasLengthOverflow = plainText.length > resolvedTextLimit || (html !== undefined && sanitizedHtml.length > resolvedHtmlLimit);
    const expanded = isControlled ? controlledExpanded : internalExpanded;
    const shouldCollapse = !disabled && (hasVisualOverflow || (!numericCollapsedHeight && hasLengthOverflow));
    const collapsed = shouldCollapse && !expanded;
    const resolvedContentKey = contentKey ?? (html !== undefined ? sanitizedHtml : rawContent);

    const measureOverflow = useCallback(() => {
        const node = contentRef.current;

        if (!node || !numericCollapsedHeight) {
            setHasVisualOverflow(false);
            return;
        }

        setHasVisualOverflow(node.scrollHeight > numericCollapsedHeight + 1);
    }, [numericCollapsedHeight]);

    const changeExpanded = useCallback((nextExpanded) => {
        if (!isControlled) {
            setInternalExpanded(nextExpanded);
        }

        onExpandedChange?.(nextExpanded);
    }, [isControlled, onExpandedChange]);

    useEffect(() => {
        if (resetOnContentChange && !isControlled) {
            setInternalExpanded(defaultExpanded);
        }
    }, [defaultExpanded, isControlled, resetOnContentChange, resolvedContentKey]);

    useEffect(() => {
        measureOverflow();

        const node = contentRef.current;

        if (!node || typeof ResizeObserver === "undefined") {
            return undefined;
        }

        const observer = new ResizeObserver(measureOverflow);
        observer.observe(node);

        return () => observer.disconnect();
    }, [measureOverflow, resolvedContentKey, children]);

    const contentClassName = cn(
        className,
        collapsed && "overflow-hidden",
        collapsed && !collapsedMaxHeight && collapsedHeightClassName,
    );

    const contentStyle = collapsed
        ? {
            ...(collapsedMaxHeight ? { maxHeight: collapsedMaxHeight } : {}),
            ...(showFade ? transparentFadeMask(fadeSize) : {}),
        }
        : undefined;

    return (
        <Component className={rootClassName}>
            <div className="relative">
                {html !== undefined ? (
                    <div
                        ref={contentRef}
                        className={contentClassName}
                        style={contentStyle}
                        dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
                    />
                ) : (
                    <div ref={contentRef} className={contentClassName} style={contentStyle}>
                        {children ?? content}
                    </div>
                )}
            </div>
            {showToggle && shouldCollapse ? (
                <button
                    type="button"
                    title={expanded ? "Show less content" : "Show full content"}
                    className={cn("mt-1 inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-900", resolvedButtonClassName)}
                    onClick={() => changeExpanded(!expanded)}
                >
                    {expanded ? (labels?.less || "See less") : (labels?.more || "See more")}
                    {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
            ) : null}
        </Component>
    );
}

export function plainTextFromHtml(value = "") {
    return String(value)
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function numericHeightValue(value) {
    if (typeof value === "number") {
        return value;
    }

    const height = String(value).trim();
    const match = height.match(/^(\d+(?:\.\d+)?)(px|rem)$/i);

    if (!match) {
        return 0;
    }

    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();

    return unit === "rem" ? amount * 16 : amount;
}

function maxHeightStyle(value) {
    if (typeof value === "number") {
        return `${value}px`;
    }

    return value;
}

function transparentFadeMask(fadeSize) {
    const mask = `linear-gradient(to bottom, #000 calc(100% - ${fadeSize}), transparent)`;

    return {
        maskImage: mask,
        WebkitMaskImage: mask,
    };
}
