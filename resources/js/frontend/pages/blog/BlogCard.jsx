import { ArrowRight, Clock3, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { formatDate } from "@frontend/utils/frontendDateTimeFormat";
import { responsiveImageProps } from "@/shared/responsiveImage";

export const formatBlogDate = (value) => {
    if (!value) return "";
    return formatDate(value);
};

export const blogSettingEnabled = (value) => ![false, 0, "0", "false"].includes(value);

export default function BlogCard({ post, compact = false, settings = {} }) {
    return (
        <article className={`group flex h-full flex-col overflow-hidden rounded-2xl border border-[#0A1E45]/10 bg-white transition duration-300 hover:-translate-y-1 hover:border-[#007BFF]/30 hover:shadow-[0_24px_55px_-34px_rgba(0,87,180,.38)] ${post.featured_image_url ? "" : "border-t-4 border-t-[#007BFF]"}`}>
            {post.featured_image_url ? <Link to={`/blog/${post.slug}`} className={`relative block overflow-hidden ${compact ? "aspect-[16/9]" : "aspect-[16/10]"}`}><img {...responsiveImageProps(post.featured_image_url, { sizes: "(max-width: 767px) 100vw, (max-width: 1279px) 50vw, 400px", widths: [640, 960] })} alt={post.featured_image_alt || post.title || ""} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /></Link> : null}
            <div className="flex flex-1 flex-col p-5 sm:p-6">
                {post.category ? <Link to={`/blog?category=${post.category.slug}`} className="mb-3 w-fit text-xs font-extrabold uppercase tracking-[.12em] text-[#007BFF]">{post.category.name}</Link> : null}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-[#5C6B86]">
                    <span>{formatBlogDate(post.published_at)}</span>
                    {blogSettingEnabled(settings.show_reading_time) ? <span className="inline-flex items-center gap-1"><Clock3 size={13} />{post.reading_time || 1} min read</span> : null}
                    <span className="inline-flex items-center gap-1"><MessageCircle size={13} />{post.comments_count || 0}</span>
                </div>
                <h2 className="mt-3 text-xl font-extrabold leading-snug text-[#0A1E45]">
                    <Link to={`/blog/${post.slug}`} className="transition hover:text-[#007BFF]">{post.title}</Link>
                </h2>
                {post.excerpt ? <p className="mt-3 line-clamp-3 flex-1 text-sm leading-7 text-[#5C6B86]">{post.excerpt}</p> : <div className="flex-1" />}
                <Link to={`/blog/${post.slug}`} className="mt-5 inline-flex items-center gap-2 border-t border-[#0A1E45]/8 pt-4 text-sm font-bold text-[#007BFF]">Read article <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" /></Link>
            </div>
        </article>
    );
}
