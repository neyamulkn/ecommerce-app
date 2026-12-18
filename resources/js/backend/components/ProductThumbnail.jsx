import { Image as ImageIcon } from "lucide-react";
import { useEffect, useState } from "react";

export default function ProductThumbnail({ src, alt = "", className = "size-11" }) {
    const [failed, setFailed] = useState(false);

    useEffect(() => setFailed(false), [src]);

    return (
        <span
            className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-slate-400 ${className}`}
        >
            {src && !failed ? (
                <img
                    src={src}
                    alt={alt}
                    loading="lazy"
                    className="h-full w-full object-cover"
                    onError={() => setFailed(true)}
                />
            ) : (
                <ImageIcon className="size-5" aria-hidden="true" />
            )}
        </span>
    );
}
