import { BookOpen, ChevronLeft, ChevronRight, Filter, Rss, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";

import { publicBlogService, unwrapBlogResponse } from "@frontend/services/blogService";

import BlogCard from "./BlogCard";

import SiteSelect from '@/shared/ui/SiteSelect';

const boolValue = (value) => value === true || value === 1 || value === "1" || value === "true";
const paginationPages = (current, last) => [...new Set([1, current - 1, current, current + 1, last])]
    .filter((page) => page >= 1 && page <= last)
    .sort((first, second) => first - second);
const mobileGridClasses = { 1: "grid-cols-1", 2: "grid-cols-2" };
const tabletGridClasses = { 1: "sm:grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3" };
const desktopGridClasses = { 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4" };

export default function BlogListPage({ data = {}, settings = {}, embedded = false }) {
    const location = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();
    const [query, setQuery] = useState(searchParams.get("search") || "");
    const [posts, setPosts] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [blogMeta, setBlogMeta] = useState({ categories: [], tags: [], settings: {} });
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const paramsKey = searchParams.toString();
    const configuredCategory = embedded ? String(data.category || "").trim() : "";
    const configuredFeatured = embedded && boolValue(data.featuredOnly);
    const showFilters = !embedded || data.showFilters !== false;
    const isBlogArchiveRoute = location.pathname.replace(/\/+$/, "") === "/blog";
    const widgetStyle = settings.blogArchive || {};
    const headingAlign = ["left", "center", "right"].includes(widgetStyle.headingAlign) ? widgetStyle.headingAlign : "center";
    const subtitleMargins = headingAlign === "center"
        ? { marginLeft: "auto", marginRight: "auto" }
        : headingAlign === "right"
            ? { marginLeft: "auto", marginRight: 0 }
            : { marginLeft: 0, marginRight: "auto" };
    const gridClass = [
        mobileGridClasses[Number(widgetStyle.columnsMobile ?? data.columnsMobile)] || "grid-cols-1",
        tabletGridClasses[Number(widgetStyle.columnsTablet ?? data.columnsTablet)] || "sm:grid-cols-2",
        desktopGridClasses[Number(widgetStyle.columnsDesktop ?? data.columnsDesktop)] || "lg:grid-cols-3",
    ].join(" ");
    const buttonAlignmentClass = {
        left: "justify-start",
        center: "justify-center",
        right: "justify-end",
    }[widgetStyle.buttonAlignment] || "justify-center";

    const activeFilterItems = useMemo(() => {
        const params = new URLSearchParams(paramsKey);
        const items = [];
        const search = params.get("search");
        const category = configuredCategory ? null : (blogMeta.categories || []).find((item) => item.slug === params.get("category"));
        const tag = (blogMeta.tags || []).find((item) => item.slug === params.get("tag"));
        if (search) items.push({ key: "search", label: `Search: “${search}”` });
        if (category) items.push({ key: "category", label: category.name });
        if (tag) items.push({ key: "tag", label: `#${tag.name}` });
        if (boolValue(params.get("featured"))) items.push({ key: "featured", label: "Featured" });
        if (params.get("sort") === "popular") items.push({ key: "sort", label: "Most read" });
        return items;
    }, [blogMeta.categories, blogMeta.tags, configuredCategory, paramsKey]);

    useEffect(() => {
        let active = true;
        publicBlogService.meta().then((response) => {
            if (active) setBlogMeta(unwrapBlogResponse(response));
        }).catch(() => {});
        return () => { active = false; };
    }, []);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        const urlParams = new URLSearchParams(paramsKey);
        const params = showFilters
            ? Object.fromEntries(urlParams.entries())
            : isBlogArchiveRoute ? { page: urlParams.get("page") || undefined } : {};
        publicBlogService.list({
            ...params,
            ...(configuredFeatured ? { featured: 1 } : {}),
            ...(configuredCategory ? { category: configuredCategory } : {}),
            per_page: Math.min(24, Math.max(3, Number(data.postsPerPage || 9))),
        }).then((response) => {
            if (!active) return;
            const result = unwrapBlogResponse(response);
            setPosts(result.items || []);
            setMeta(result.meta || {});
        }).catch((requestError) => {
            if (active) setError(requestError.response?.data?.message || "Unable to load articles right now.");
        }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [configuredCategory, configuredFeatured, data.postsPerPage, paramsKey, showFilters, isBlogArchiveRoute]);

    useEffect(() => {
        setQuery(new URLSearchParams(paramsKey).get("search") || "");
        if (!embedded || isBlogArchiveRoute) window.scrollTo({ top: 0, behavior: "smooth" });
    }, [paramsKey, embedded, isBlogArchiveRoute]);

    useEffect(() => {
        if (!embedded) {
            document.title = "Blog";
        }
    }, [embedded]);

    const updateFilter = (name, value) => {
        const next = new URLSearchParams(searchParams);
        if (value) next.set(name, value);
        else next.delete(name);
        next.delete("page");
        setSearchParams(next);
    };

    const updateOrdering = (value) => {
        const next = new URLSearchParams(searchParams);
        next.delete("sort");
        next.delete("featured");

        if (value === "popular") next.set("sort", "popular");
        if (value === "featured") next.set("featured", "1");

        next.delete("page");
        setSearchParams(next);
    };

    const removeFilter = (name) => {
        if (name === "search") setQuery("");
        updateFilter(name, "");
    };

    const submitSearch = (event) => {
        event.preventDefault();
        updateFilter("search", query.trim());
    };

    const clearFilters = () => {
        setQuery("");
        setSearchParams({});
    };

    const goToPage = (page) => {
        const next = new URLSearchParams(searchParams);
        if (page > 1) next.set("page", String(page));
        else next.delete("page");
        setSearchParams(next);
    };

    const pages = paginationPages(Number(meta.current_page || 1), Number(meta.last_page || 1));
    const viewAllButton = embedded && !isBlogArchiveRoute && data.buttonLabel ? <a
        href={data.buttonLink || "/blog"}
        className="inline-flex h-11 shrink-0 items-center justify-center px-5 font-bold transition"
        style={{
            backgroundColor: widgetStyle.buttonBgColor || "#007BFF",
            borderRadius: `${Number(widgetStyle.buttonRadius ?? 12)}px`,
            color: widgetStyle.buttonTextColor || "#ffffff",
            fontSize: `${Number(widgetStyle.buttonFontSize ?? 14)}px`,
        }}
        onMouseEnter={(event) => { event.currentTarget.style.backgroundColor = widgetStyle.buttonHoverBgColor || "#0067D6"; }}
        onMouseLeave={(event) => { event.currentTarget.style.backgroundColor = widgetStyle.buttonBgColor || "#007BFF"; }}
    >{data.buttonLabel}</a> : null;

    return (
        <div className={embedded ? "bg-transparent" : "min-h-screen bg-[#F8FAFC] pb-20 pt-28 sm:pt-32"}>
            {!embedded ? <header className="border-b border-[#0A1E45]/8 bg-white px-5 py-12 sm:px-8 sm:py-16">
                <div className="mx-auto max-w-6xl">
                    <div className="grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(380px,520px)]">
                        <div>
                            <p className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[.2em] text-[#007BFF]"><BookOpen size={15} />Insights & guides</p>
                            <h1 className="mt-4 max-w-2xl text-4xl font-extrabold leading-tight tracking-[-.025em] text-[#0A1E45] sm:text-5xl">Our Blog</h1>
                            <p className="mt-4 max-w-2xl text-base leading-7 text-[#60718A] sm:text-lg">Buying guides, product tips, store news, and practical how-tos.</p>
                        </div>
                        <form onSubmit={submitSearch} className="flex gap-2 rounded-2xl border border-[#0A1E45]/10 bg-[#F7FAFD] p-2 focus-within:border-[#007BFF]/50 focus-within:bg-white">
                            <label className="relative min-w-0 flex-1"><span className="sr-only">Search articles</span><Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#71809A]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search articles..." className="h-11 w-full bg-transparent pl-10 pr-3 text-sm text-[#0A1E45] outline-none placeholder:text-[#8A98AC]" /></label>
                            <button className="h-11 rounded-xl bg-[#007BFF] px-5 text-sm font-bold text-white transition hover:bg-[#0067D6]">Search</button>
                        </form>
                    </div>
                </div>
            </header> : null}

            <main className={embedded ? "px-0" : "px-5 pt-8 sm:px-8"}>
                <div className="mx-auto max-w-6xl">
                    {embedded && (data.title || data.subtitle) ? <header className="mb-8 sm:mb-10" style={{ textAlign: headingAlign }}>
                        {data.title ? <h2 className="font-extrabold tracking-tight" style={{ color: widgetStyle.titleColor || "#0A1E45", fontSize: `${Number(widgetStyle.titleSize ?? 36)}px` }}>{data.title}</h2> : null}
                        {data.subtitle ? <p className="mt-3 max-w-3xl leading-7" style={{ ...subtitleMargins, color: widgetStyle.subtitleColor || "#60718A", fontSize: `${Number(widgetStyle.subtitleSize ?? 16)}px` }}>{data.subtitle}</p> : null}
                    </header> : null}

                    {embedded && showFilters ? <div className="mb-8 flex flex-wrap items-center gap-3" aria-label="Blog filters">
                        {!configuredCategory ? <SiteSelect value={searchParams.get("category") || ""} onChange={(event) => updateFilter("category", event.target.value)} className="h-11 min-w-40 rounded-xl border border-[#0A1E45]/10 bg-white px-3 text-sm font-semibold text-[#263D62] outline-none focus:border-[#007BFF]"><option value="">All categories</option>{(blogMeta.categories || []).map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}</SiteSelect> : null}
                        <form onSubmit={submitSearch} className="flex h-11 w-full max-w-sm overflow-hidden rounded-xl border border-[#0A1E45]/10 bg-white focus-within:border-[#007BFF] sm:min-w-64">
                            <label className="relative min-w-0 flex-1"><span className="sr-only">Search articles</span><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#71809A]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search articles..." className="h-full w-full bg-transparent pl-9 pr-2 text-sm text-[#263D62] outline-none" /></label>
                            <button type="submit" title="Search articles" className="px-3 text-sm font-bold text-[#007BFF]">Search</button>
                        </form>
                        <SiteSelect value={searchParams.get("tag") || ""} onChange={(event) => updateFilter("tag", event.target.value)} className="h-11 min-w-36 rounded-xl border border-[#0A1E45]/10 bg-white px-3 text-sm font-semibold text-[#263D62] outline-none focus:border-[#007BFF]"><option value="">All topics</option>{(blogMeta.tags || []).map((tag) => <option key={tag.id} value={tag.slug}>{tag.name}</option>)}</SiteSelect>
                        <SiteSelect value={boolValue(searchParams.get("featured")) ? "featured" : (searchParams.get("sort") || "latest")} onChange={(event) => updateOrdering(event.target.value)} className="h-11 min-w-32 rounded-xl border border-[#0A1E45]/10 bg-white px-3 text-sm font-semibold text-[#263D62] outline-none focus:border-[#007BFF]"><option value="latest">Latest</option><option value="popular">Most read</option><option value="featured">Featured</option></SiteSelect>
                        {activeFilterItems.length ? <button type="button" title="Clear Blog filters" onClick={clearFilters} className="inline-flex h-11 items-center gap-1 rounded-xl px-2 text-sm font-bold text-[#D34848]"><X size={14} />Clear</button> : null}
                    </div> : null}

                    {showFilters && !embedded ? <section aria-label="Blog filters" className="rounded-2xl border border-[#0A1E45]/8 bg-white p-4 shadow-[0_16px_45px_-38px_rgba(6,27,79,.45)] sm:p-5">
                        <div className={`flex items-center gap-4 ${configuredCategory ? "justify-end" : "justify-between"}`}>
                            {!configuredCategory ? <div><p className="text-sm font-extrabold text-[#18365D]">Browse by category</p><p className="mt-0.5 text-xs text-[#7A899D]">Choose a category or refine the results</p></div> : null}
                            <button type="button" onClick={() => setFiltersOpen((current) => !current)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#0A1E45]/10 px-3 text-sm font-bold text-[#345071] md:hidden"><Filter size={15} />Filters{activeFilterItems.length ? <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#007BFF] px-1 text-[10px] text-white">{activeFilterItems.length}</span> : null}</button>
                        </div>

                        {!configuredCategory ? <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
                            <button type="button" onClick={() => updateFilter("category", "")} className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${!searchParams.get("category") ? "bg-[#0A1E45] text-white" : "bg-[#F0F5FA] text-[#526985] hover:bg-[#E4EDF6]"}`}>All</button>
                            {(blogMeta.categories || []).map((category) => <button key={category.id} type="button" onClick={() => updateFilter("category", category.slug)} className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${searchParams.get("category") === category.slug ? "bg-[#0A1E45] text-white" : "bg-[#F0F5FA] text-[#526985] hover:bg-[#E4EDF6]"}`}>{category.name}<span className="ml-1.5 opacity-60">{category.posts_count || 0}</span></button>)}
                        </div> : null}

                        <div className={`${filtersOpen ? "grid" : "hidden"} mt-4 gap-3 border-t border-[#0A1E45]/8 pt-4 md:grid md:grid-cols-[minmax(200px,280px)_minmax(150px,190px)_1fr_auto] md:items-center`}>
                            <label className="relative"><span className="sr-only">Filter by topic</span><SiteSelect value={searchParams.get("tag") || ""} onChange={(event) => updateFilter("tag", event.target.value)} className="h-11 w-full appearance-none rounded-xl border border-[#0A1E45]/10 bg-[#F8FAFC] px-4 text-sm font-semibold text-[#263D62] outline-none focus:border-[#007BFF]"><option value="">All topics</option>{(blogMeta.tags || []).map((tag) => <option key={tag.id} value={tag.slug}>{tag.name}</option>)}</SiteSelect></label>
                            <label><span className="sr-only">Order articles</span><SiteSelect value={boolValue(searchParams.get("featured")) ? "featured" : (searchParams.get("sort") || "latest")} onChange={(event) => updateOrdering(event.target.value)} className="h-11 w-full appearance-none rounded-xl border border-[#0A1E45]/10 bg-[#F8FAFC] px-4 text-sm font-semibold text-[#263D62] outline-none focus:border-[#007BFF]"><option value="latest">Latest first</option><option value="popular">Most read</option><option value="featured">Featured</option></SiteSelect></label>
                            <div />
                            {boolValue(blogMeta.settings?.rss_enabled) ? <a href="/api/v1/blog/feed" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold text-[#60718A] hover:bg-[#F0F5FA] hover:text-[#007BFF]"><Rss size={15} />RSS</a> : null}
                        </div>

                        {activeFilterItems.length ? <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#0A1E45]/8 pt-4"><span className="mr-1 text-xs font-bold uppercase tracking-[.12em] text-[#8A98AC]">Active</span>{activeFilterItems.map((item) => <button key={item.key} type="button" onClick={() => removeFilter(item.key)} className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF4FF] px-3 py-1.5 text-xs font-bold text-[#075AB5] transition hover:bg-[#D9ECFD]">{item.label}<X size={12} /></button>)}<button type="button" onClick={clearFilters} className="ml-auto text-xs font-bold text-[#D34848] hover:underline">Clear all</button></div> : null}
                    </section> : null}

                    {!embedded ? <div className="mb-6 mt-10 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-bold text-[#007BFF]">Articles</p><h2 className="mt-1 text-2xl font-extrabold text-[#0A1E45]">{meta.total || 0} {Number(meta.total) === 1 ? "story" : "stories"}</h2></div>{meta.from ? <p className="text-sm text-[#71809A]">Showing {meta.from}-{meta.to} of {meta.total}</p> : null}</div> : null}

                    {loading ? <div className={`grid ${gridClass}`} style={{ gap: `${Number(widgetStyle.cardGap ?? 24)}px` }}>{Array.from({ length: Math.min(6, Number(data.postsPerPage || 6)) }).map((_, index) => <div key={index} className="h-[430px] animate-pulse rounded-2xl border border-[#0A1E45]/6 bg-white"><div className="h-52 rounded-t-2xl bg-[#E5EFF9]" /><div className="space-y-4 p-6"><div className="h-3 w-1/3 rounded bg-[#E5EFF9]" /><div className="h-6 rounded bg-[#E5EFF9]" /><div className="h-16 rounded bg-[#EEF4FA]" /></div></div>)}</div> : null}
                    {!loading && error ? <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center text-red-700">{error}</div> : null}
                    {!loading && !error && posts.length ? <div className={`grid items-stretch ${gridClass}`} style={{ gap: `${Number(widgetStyle.cardGap ?? 24)}px` }}>{posts.map((post) => <BlogCard key={post.id} post={post} settings={blogMeta.settings} />)}</div> : null}
                    {!loading && !error && posts.length && viewAllButton ? <div className={`mt-10 flex ${buttonAlignmentClass}`}>{viewAllButton}</div> : null}
                    {!loading && !error && !posts.length ? <div className="rounded-2xl border border-dashed border-[#0A1E45]/15 bg-white p-12 text-center"><Search size={28} className="mx-auto text-[#8BA0BC]" /><h2 className="mt-4 text-xl font-extrabold text-[#0A1E45]">No articles found</h2><p className="mt-2 text-sm text-[#71809A]">Try another search term or remove the current filters.</p><button type="button" onClick={clearFilters} className="mt-5 rounded-xl bg-[#007BFF] px-5 py-2.5 text-sm font-bold text-white">Clear filters</button></div> : null}

                    {(isBlogArchiveRoute || !embedded) && !loading && meta.last_page > 1 ? <nav aria-label="Blog pagination" className="mt-12 flex flex-wrap items-center justify-center gap-2"><button type="button" disabled={meta.current_page <= 1} onClick={() => goToPage(meta.current_page - 1)} className="inline-flex h-10 items-center gap-1 rounded-xl border border-[#0A1E45]/10 bg-white px-3 text-sm font-bold text-[#263D62] disabled:opacity-40"><ChevronLeft size={15} />Previous</button>{pages.map((page, index) => <span key={page} className="contents">{index > 0 && page - pages[index - 1] > 1 ? <span className="px-1 text-[#71809A]">...</span> : null}<button type="button" aria-current={page === meta.current_page ? "page" : undefined} onClick={() => goToPage(page)} className={`h-10 min-w-10 rounded-xl px-3 text-sm font-bold ${page === meta.current_page ? "bg-[#007BFF] text-white" : "border border-[#0A1E45]/10 bg-white text-[#263D62]"}`}>{page}</button></span>)}<button type="button" disabled={meta.current_page >= meta.last_page} onClick={() => goToPage(meta.current_page + 1)} className="inline-flex h-10 items-center gap-1 rounded-xl border border-[#0A1E45]/10 bg-white px-3 text-sm font-bold text-[#263D62] disabled:opacity-40">Next<ChevronRight size={15} /></button></nav> : null}
                </div>
            </main>
        </div>
    );
}
