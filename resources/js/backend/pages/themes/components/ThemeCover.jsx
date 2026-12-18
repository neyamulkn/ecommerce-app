import { Images } from "lucide-react";

/** A theme card's cover: its first page screenshot (opens the page gallery), or its initial when it has none. */
export default function ThemeCover({ name, image, pages = 0, onOpen, children }) {
    return (
        <div className="relative aspect-[4/3] bg-cGray100">
            {image ? (
                <button type="button" onClick={onOpen} title={`See the pages of ${name}`} className="group block h-full w-full">
                    <img src={image} alt={name} className="h-full w-full object-cover object-top" loading="lazy" />
                    <span className="absolute inset-0 flex items-end justify-end bg-black/0 p-3 transition group-hover:bg-black/25">
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white">
                            <Images className="h-3.5 w-3.5" />
                            {pages > 1 ? `${pages} pages` : "View"}
                        </span>
                    </span>
                </button>
            ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-5xl font-bold text-slate-400">
                    {name.charAt(0)}
                </div>
            )}
            {children}
        </div>
    );
}
