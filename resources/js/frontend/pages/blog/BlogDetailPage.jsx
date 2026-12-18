import { ArrowLeft, Clock3, Copy, Eye, MessageCircle, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "react-toastify";

import { publicBlogService, unwrapBlogResponse } from "@frontend/services/blogService";

import BlogCard, { blogSettingEnabled, formatBlogDate } from "./BlogCard";
import BlogComments from "./BlogComments";
import { responsiveImageProps } from "@/shared/responsiveImage";

function setMeta(name, content, property = false) {
    if (!content) return;
    const selector = property ? `meta[property="${name}"]` : `meta[name="${name}"]`;
    let element = document.head.querySelector(selector);
    if (!element) {
        element = document.createElement("meta");
        element.setAttribute(property ? "property" : "name", name);
        document.head.appendChild(element);
    }
    element.dataset.blogMeta = "true";
    element.setAttribute("content", content);
}

function applySeo(post) {
    const title = post.seo_title || post.title;
    const description = post.seo_description || post.excerpt || "";
    const image = post.seo_image_url || post.featured_image_url || "";
    const url = post.canonical_url || `${window.location.origin}/blog/${encodeURIComponent(post.slug)}`;
    document.title = title;
    setMeta("description", description);
    setMeta("og:type", "article", true);
    setMeta("og:title", title, true);
    setMeta("og:description", description, true);
    setMeta("og:url", url, true);
    setMeta("og:image", image, true);
    setMeta("twitter:card", image ? "summary_large_image" : "summary");
    setMeta("twitter:title", title);
    setMeta("twitter:description", description);
    setMeta("twitter:image", image);

    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) {
        canonical = document.createElement("link");
        canonical.rel = "canonical";
        document.head.appendChild(canonical);
    }
    canonical.dataset.blogMeta = "true";
    canonical.href = url;
}

export default function BlogDetailPage() {
    const { slug } = useParams();
    const [post, setPost] = useState(null);
    const [related, setRelated] = useState([]);
    const [comments, setComments] = useState([]);
    const [settings, setSettings] = useState({});
    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setNotFound(false);
        setPost(null);
        window.scrollTo({ top: 0, behavior: "smooth" });

        publicBlogService.post(slug).then(async (response) => {
            if (!active) return;
            const nextPost = unwrapBlogResponse(response);
            setPost(nextPost);
            applySeo(nextPost);
            const [relatedResult, commentsResult, metaResult] = await Promise.allSettled([
                publicBlogService.related(slug),
                publicBlogService.comments(slug),
                publicBlogService.meta(),
            ]);
            if (!active) return;
            if (relatedResult.status === "fulfilled") setRelated(unwrapBlogResponse(relatedResult.value) || []);
            if (commentsResult.status === "fulfilled") setComments(unwrapBlogResponse(commentsResult.value).items || []);
            if (metaResult.status === "fulfilled") setSettings(unwrapBlogResponse(metaResult.value).settings || {});
        }).catch((error) => {
            if (active) setNotFound(error.response?.status === 404);
        }).finally(() => { if (active) setLoading(false); });

        return () => {
            active = false;
            document.head.querySelectorAll('[data-blog-meta="true"]').forEach((element) => element.remove());
        };
    }, [slug]);

    const share = async () => {
        const data = { title: post.title, text: post.excerpt || post.title, url: window.location.href };
        try {
            if (navigator.share) await navigator.share(data);
            else {
                await navigator.clipboard.writeText(data.url);
                toast.success("Article link copied.");
            }
        } catch (error) {
            if (error.name !== "AbortError") toast.error("Unable to share this article.");
        }
    };

    if (loading) return <div className="flex min-h-screen items-center justify-center bg-[#F7FBFF]" role="status"><div className="h-10 w-10 animate-spin rounded-full border-4 border-[#D7EAFD] border-t-[#007BFF]" /><span className="sr-only">Loading article</span></div>;

    if (notFound || !post) return <div className="min-h-screen bg-[#F7FBFF] px-5 pb-20 pt-36"><div className="mx-auto max-w-2xl rounded-3xl bg-white p-10 text-center shadow-sm"><h1 className="text-3xl font-extrabold text-[#0A1E45]">Article not found</h1><p className="mt-3 text-[#6B7890]">This article may have moved or is no longer available.</p><Link to="/blog" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#007BFF] px-5 py-3 text-sm font-bold text-white"><ArrowLeft size={16} />Back to blog</Link></div></div>;

    return (
        <div className="min-h-screen bg-white pb-20 pt-28 sm:pt-32">
            <article>
                <header className="border-b border-[#0A1E45]/8 px-5 pb-10 sm:px-8 sm:pb-12">
                    <div className="mx-auto max-w-6xl">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                            <Link to="/blog" className="inline-flex items-center gap-2 text-[#60718A] transition hover:text-[#007BFF]"><ArrowLeft size={15} />Blog</Link>
                            {post.category ? <><span className="text-[#B3BFCC]">/</span><Link to={`/blog?category=${post.category.slug}`} className="text-[#007BFF]">{post.category.name}</Link></> : null}
                        </div>

                        <div className="mt-7 max-w-4xl">
                            <h1 className="text-4xl font-extrabold leading-[1.12] tracking-[-.025em] text-[#0A1E45] sm:text-5xl lg:text-[58px]">{post.title}</h1>
                            {post.excerpt ? <p className="mt-5 max-w-3xl text-lg leading-8 text-[#566982] sm:text-xl">{post.excerpt}</p> : null}
                        </div>

                        <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-4 border-t border-[#0A1E45]/8 pt-6 text-sm text-[#60718A]">
                            {blogSettingEnabled(settings.show_author) && post.author ? <div className="flex items-center gap-2.5">{post.author.photo_url ? <img src={post.author.photo_url} alt={post.author.name} loading="lazy" decoding="async" className="h-9 w-9 rounded-full object-cover" /> : <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EAF4FF] text-xs font-extrabold text-[#075AB5]">{post.author.name?.slice(0, 1)}</span>}<span className="font-bold text-[#18365D]">{post.author.name}</span></div> : null}
                            <time>{formatBlogDate(post.published_at)}</time>
                            {blogSettingEnabled(settings.show_reading_time) ? <span className="inline-flex items-center gap-1.5"><Clock3 size={15} />{post.reading_time || 1} min read</span> : null}
                            <span className="inline-flex items-center gap-1.5"><Eye size={15} />{Number(post.view_count || 0).toLocaleString()} views</span>
                            <a href="#comments" className="inline-flex items-center gap-1.5 transition hover:text-[#007BFF]"><MessageCircle size={15} />{post.comments_count || comments.length} comments</a>
                            <div className="flex items-center gap-2 sm:ml-auto">
                                <button type="button" onClick={share} className="inline-flex h-10 items-center gap-2 rounded-full bg-[#0A1E45] px-4 text-sm font-bold text-white transition hover:bg-[#007BFF]"><Share2 size={15} />Share</button>
                                <button type="button" title="Copy article link" onClick={async () => { await navigator.clipboard.writeText(window.location.href); toast.success("Article link copied."); }} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#0A1E45]/12 text-[#526985] transition hover:border-[#007BFF] hover:text-[#007BFF]"><Copy size={15} /></button>
                            </div>
                        </div>
                    </div>
                </header>

                {post.featured_image_url ? <div className="mx-auto mt-10 max-w-6xl px-5 sm:px-8"><img {...responsiveImageProps(post.featured_image_url, { sizes: "(max-width: 1152px) 100vw, 1152px", widths: [640, 960, 1280, 1920] })} alt={post.featured_image_alt || post.title || ""} loading="eager" fetchPriority="high" decoding="async" className="max-h-[640px] w-full rounded-3xl object-cover shadow-[0_24px_60px_-38px_rgba(6,27,79,.45)]" /></div> : null}

                <div className={`${post.featured_image_url ? "mt-12" : "mt-10"} mx-auto max-w-4xl px-5 sm:px-8`}>
                    <div className="min-w-0">
                        <div className="blog-article-content max-w-none text-[17px] leading-8 text-[#354966] [&_a]:font-semibold [&_a]:text-[#007BFF] [&_blockquote]:my-8 [&_blockquote]:rounded-r-2xl [&_blockquote]:border-l-4 [&_blockquote]:border-[#24A9F2] [&_blockquote]:bg-[#F3F9FF] [&_blockquote]:px-6 [&_blockquote]:py-4 [&_code]:rounded [&_code]:bg-[#EEF4FA] [&_code]:px-1.5 [&_h2]:mb-4 [&_h2]:mt-11 [&_h2]:text-3xl [&_h2]:font-extrabold [&_h2]:leading-tight [&_h2]:text-[#0A1E45] [&_h3]:mb-3 [&_h3]:mt-9 [&_h3]:text-2xl [&_h3]:font-bold [&_h3]:text-[#0A1E45] [&_iframe]:my-8 [&_iframe]:aspect-video [&_iframe]:w-full [&_iframe]:rounded-2xl [&_img]:my-8 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-2xl [&_li]:my-2 [&_ol]:my-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-5 [&_pre]:my-7 [&_pre]:overflow-x-auto [&_pre]:rounded-2xl [&_pre]:bg-[#071F4D] [&_pre]:p-5 [&_pre]:text-white [&_table]:my-8 [&_table]:block [&_table]:w-full [&_table]:overflow-x-auto [&_table]:border-collapse [&_td]:border [&_td]:border-[#D9E3EE] [&_td]:p-3 [&_th]:border [&_th]:border-[#D9E3EE] [&_th]:bg-[#F2F7FB] [&_th]:p-3 [&_th]:text-left [&_ul]:my-6 [&_ul]:list-disc [&_ul]:pl-6" dangerouslySetInnerHTML={{ __html: post.content || "" }} />
                        {post.tags?.length ? <div className="mt-12 flex flex-wrap gap-2 border-t border-[#0A1E45]/8 pt-6">{post.tags.map((tag) => <Link key={tag.id} to={`/blog?tag=${tag.slug}`} className="rounded-full bg-[#F0F6FC] px-3 py-1.5 text-xs font-bold text-[#46607F] transition hover:bg-[#E2F2FF] hover:text-[#007BFF]">#{tag.name}</Link>)}</div> : null}
                        <BlogComments allowComments={post.allow_comments} comments={comments} onCommentsChange={setComments} settings={settings} slug={slug} />
                    </div>

                </div>
            </article>

            {related.length ? <section className="mt-20 border-t border-[#0A1E45]/8 bg-[#F7FAFD] px-5 py-14 sm:px-8"><div className="mx-auto max-w-6xl"><p className="text-sm font-bold text-[#007BFF]">Continue reading</p><div className="mt-1 flex items-end justify-between gap-3"><h2 className="text-3xl font-extrabold text-[#0A1E45]">Related articles</h2><Link to="/blog" className="text-sm font-bold text-[#007BFF]">View all</Link></div><div className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{related.map((item) => <BlogCard key={item.id} post={item} settings={settings} compact />)}</div></div></section> : null}
        </div>
    );
}
