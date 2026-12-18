import { ImageOff } from "lucide-react";

export default function BundleItemImage({ item, className = "size-12" }) {
    return (
        <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-50 ${className}`}>
            {item.thumbnail ? <img src={item.thumbnail} alt={item.title} loading="lazy" className="h-full w-full object-contain" /> : <ImageOff size={22} className="text-slate-300" />}
        </span>
    );
}
