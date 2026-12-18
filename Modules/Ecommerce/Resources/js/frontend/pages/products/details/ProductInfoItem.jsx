export default function ProductInfoItem({ icon: Icon, title, text }) {
    return (
        <div className="rounded-xl border border-slate-100 p-3">
            <Icon size={18} className="text-blue-600" />
            <p className="mt-2 text-xs font-bold text-slate-800">{title}</p>
            <p className="mt-1 text-xs leading-4 text-slate-500">{text}</p>
        </div>
    );
}
