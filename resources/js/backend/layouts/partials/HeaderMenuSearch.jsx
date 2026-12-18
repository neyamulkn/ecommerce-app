import { CornerDownLeft, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { readSidebarCache } from "@backend/layouts/partials/AppSidebar";

const MAX_RESULTS = 50;

/** Every page in the sidebar as one flat list: its name, its link and the menus it sits under. */
function flattenMenus(items = [], trail = []) {
    return items.flatMap((item) => {
        const children = Array.isArray(item.items) ? item.items : [];
        const title = item.title || item.label || "";
        const own =
            item.url && item.url !== "#" && title
                ? [{ title, url: item.url, external: Boolean(item.external), trail: trail.join(" › ") }]
                : [];

        return [...own, ...flattenMenus(children, title ? [...trail, title] : trail)];
    });
}

function Key({ children }) {
    return (
        <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-md border bg-card px-1.5 text-[11px] font-medium text-muted-foreground">
            {children}
        </kbd>
    );
}

/**
 * Search for an admin page by name. The top bar shows a search field; clicking it, or pressing
 * Ctrl K (⌘ K) anywhere, opens the search in the middle of the screen.
 */
export default function HeaderMenuSearch() {
    const navigate = useNavigate();
    const listRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [pages, setPages] = useState([]);
    const [highlighted, setHighlighted] = useState(0);

    const changeOpen = (next) => {
        if (next) {
            // The sidebar keeps its menu list in the browser; read the current one each time.
            setPages(flattenMenus(readSidebarCache()?.menus));
            setQuery("");
            setHighlighted(0);
        }

        setOpen(next);
    };

    useEffect(() => {
        const toggleSearch = (event) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                changeOpen(!open);
            }
        };

        window.addEventListener("keydown", toggleSearch);

        return () => window.removeEventListener("keydown", toggleSearch);
    }, [open]);

    const results = useMemo(() => {
        const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const matches = words.length
            ? pages.filter((page) => {
                  const text = `${page.title} ${page.trail}`.toLowerCase();

                  return words.every((word) => text.includes(word));
              })
            : pages;

        return matches.slice(0, MAX_RESULTS);
    }, [pages, query]);

    // Keep the highlighted page in view while moving with the arrow keys.
    useEffect(() => {
        listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    }, [highlighted, results]);

    const openPage = (page) => {
        setOpen(false);

        if (page.external) {
            window.open(page.url, "_blank", "noopener");
        } else {
            navigate(page.url);
        }
    };

    const handleKeyDown = (event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const step = event.key === "ArrowDown" ? 1 : -1;
            setHighlighted((current) => (results.length ? (current + step + results.length) % results.length : 0));
        } else if (event.key === "Enter" && results[highlighted]) {
            event.preventDefault();
            openPage(results[highlighted]);
        }
    };

    return (
        <>
            {/* Top bar: looks like a search field, opens the search window. Phones get a round button. */}
            <button
                type="button"
                title="Search pages and menus (Ctrl K)"
                aria-label="Search pages and menus"
                onClick={() => changeOpen(true)}
                className="flex size-10 shrink-0 items-center justify-center gap-2.5 rounded-full border bg-card text-sm text-muted-foreground transition-colors duration-300 hover:border-primary sm:w-auto sm:max-w-[440px] sm:min-w-0 sm:flex-1 sm:justify-start sm:bg-background sm:pr-3 sm:pl-3.5"
            >
                <Search className="size-[18px] shrink-0" strokeWidth={1.7} />
                <span className="hidden min-w-0 flex-1 truncate text-left sm:block">Search pages and menus…</span>
                <span className="hidden lg:block">
                    <Key>Ctrl K</Key>
                </span>
            </button>

            <Dialog open={open} onOpenChange={changeOpen}>
                <DialogContent
                    showCloseButton={false}
                    className="top-[14vh] w-[640px] max-w-[calc(100vw-24px)] translate-y-0 gap-0 overflow-hidden rounded-2xl p-0 shadow-[0_20px_48px_rgb(16_16_16/0.14)]"
                >
                    <DialogTitle className="sr-only">Search pages and menus</DialogTitle>
                    <DialogDescription className="sr-only">
                        Type the name of a page, then press Enter to open it.
                    </DialogDescription>

                    <label className="flex items-center gap-3 border-b px-5">
                        <Search className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.7} />
                        <input
                            type="search"
                            role="combobox"
                            aria-expanded="true"
                            aria-controls="menu-search-results"
                            autoComplete="off"
                            autoFocus
                            placeholder="Search pages and menus…"
                            value={query}
                            onChange={(event) => {
                                setQuery(event.target.value);
                                setHighlighted(0);
                            }}
                            onKeyDown={handleKeyDown}
                            className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
                        />
                        <Key>Esc</Key>
                    </label>

                    <div
                        id="menu-search-results"
                        ref={listRef}
                        role="listbox"
                        className="max-h-[min(420px,56vh)] overflow-y-auto p-2"
                    >
                        {results.length ? (
                            <>
                                <p className="px-3 pt-1.5 pb-1 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                                    {query.trim() ? "Results" : "All pages"}
                                </p>
                                {results.map((page, index) => (
                                    <button
                                        key={`${page.url}:${page.title}:${page.trail}`}
                                        type="button"
                                        role="option"
                                        aria-selected={index === highlighted}
                                        title={`Open ${page.title}`}
                                        onClick={() => openPage(page)}
                                        onMouseMove={() => setHighlighted(index)}
                                        className={`flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm transition-colors ${index === highlighted ? "bg-muted" : ""}`}
                                    >
                                        <span className="min-w-0 truncate font-medium">{page.title}</span>
                                        {page.trail ? (
                                            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                                                {page.trail}
                                            </span>
                                        ) : (
                                            <span className="flex-1" />
                                        )}
                                        {index === highlighted ? (
                                            <CornerDownLeft className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.7} />
                                        ) : null}
                                    </button>
                                ))}
                            </>
                        ) : (
                            <p className="px-3 py-10 text-center text-sm text-muted-foreground">
                                {query.trim() ? `No page matches “${query.trim()}”.` : "The menu is still loading."}
                            </p>
                        )}
                    </div>

                    <div className="flex items-center gap-4 border-t bg-background px-5 py-2.5 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                            <Key>↑</Key>
                            <Key>↓</Key> move
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <Key>Enter</Key> open
                        </span>
                        <span className="ml-auto inline-flex items-center gap-1.5">
                            <Key>Ctrl K</Key> search from anywhere
                        </span>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
