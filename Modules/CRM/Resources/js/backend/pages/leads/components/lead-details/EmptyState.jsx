export default function EmptyState({ message }) {
    return (
        <div className="rounded-md border border-dashed bg-slate-50 p-6 text-center text-sm text-muted-foreground">
            {message}
        </div>
    );
}
