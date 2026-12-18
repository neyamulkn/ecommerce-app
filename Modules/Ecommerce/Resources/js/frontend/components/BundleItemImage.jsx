import { ImageOff } from "lucide-react";
import { responsiveImageProps } from "@/shared/responsiveImage";

export default function BundleItemImage({ item, className = "size-12" }) {
    return (
        <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-50 ${className}`}>
            {item.thumbnail ? <img alt={item.title} loading="lazy" {...responsiveImageProps(item.thumbnail, { sizes: "96px", widths: [320] })} className="h-full w-full object-contain" /> : <ImageOff size={22} className="text-slate-300" />}
        </span>
    );
}
