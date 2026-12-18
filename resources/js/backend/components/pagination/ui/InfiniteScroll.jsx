import { useEffect, useRef } from "react";

export default function InfiniteScroll({ loading, hasMore, loadMore, threshold = 0.8 }) {
    const ref = useRef(null);
    useEffect(() => {
       if (!ref.current || loading || !hasMore) return;
        const observer = new IntersectionObserver(
        ([entry]) => entry.isIntersecting && loadMore(),
        { threshold }
        );

        observer.observe(ref.current);
        return () => observer.disconnect();
    }, [hasMore, loading, loadMore, threshold]);

    return (
        <div ref={ref} className="h-10 flex justify-center items-center">
        {loading && <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-300 border-t-blue-600" />}
        </div>
    );
}
