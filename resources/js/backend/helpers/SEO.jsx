
import { Helmet } from "react-helmet-async";
import { useLocation } from "react-router-dom";

export default function SEO({
        title = "My Website",
        description = "Welcome to my website",
        image = "/default-og.png",
        keywords = "website",
        type = "website",
    }) {
    const location = useLocation();

    const siteUrl = typeof window !== "undefined" ? window.location.origin : "";
    const fullUrl = `${siteUrl}${location.pathname}`;

    // Auto-generate title if not provided
    const autoTitle = title || (() => {
        // Split pathname and capitalize words for title
        const parts = location.pathname.split("/").filter(Boolean);
        if (!parts.length) return "Admin Panel";
        return parts.map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(" - ") + " - Admin Panel";
    })();

    // Full image URL (for OG and Twitter)
    const fullImageUrl = image.startsWith("http") || !siteUrl ? image : `${siteUrl}${image}`;


  // Force Helmet to update whenever location.pathname changes
  return (
    <Helmet key={location.pathname}>
        <title>{autoTitle}</title>
        <meta name="description" content={description} />
        <meta name="keywords" content={keywords} />
        <meta property="og:title" content={autoTitle} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={fullUrl} />
        <meta property="og:image" content={fullImageUrl} />
        <meta property="og:type" content={type} />
        <link rel="canonical" href={fullUrl} />

        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={fullImageUrl} />
    </Helmet>
  );
}
