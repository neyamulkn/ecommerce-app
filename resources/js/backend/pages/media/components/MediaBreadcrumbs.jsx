import { Home } from "lucide-react";
import React from "react";

export default function MediaBreadcrumbs({ breadcrumbs, onReset, onOpenFolder }) {
  return (
    <div className="flex min-h-6 items-center gap-1 rounded-md bg-slate-100 text-sm">
      <button type="button" onClick={onReset} className="flex cursor-pointer items-center gap-1 text-blue-600 hover:underline">
        <Home size={14} />All Media
      </button>
      {breadcrumbs.map((item) => (
        <React.Fragment key={item.id}>
          <span className="text-slate-400">/</span>
          <button
            type="button"
            onClick={() => onOpenFolder(item.id)}
            className="cursor-pointer text-blue-600 hover:underline"
          >
            {item.name}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
}
