import { Sparkles } from "lucide-react";

export default function ComingSoon({ title, description }) {
    return (
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-slate-200 bg-white py-24 text-center dark:border-slate-700 dark:bg-cDarkView">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-cPrimary50 text-cPrimary600 dark:bg-cPrimary900/30">
                <Sparkles size={20} />
            </div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
            <p className="max-w-sm text-sm text-slate-500">{description}</p>
        </div>
    );
}
