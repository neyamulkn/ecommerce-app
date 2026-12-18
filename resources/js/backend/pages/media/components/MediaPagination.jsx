import React from "react";

import { Button } from "@backend/components/ui/button";

export default function MediaPagination({
  meta,
  page,
  perPage,
  loading,
  onPerPageChange,
  onPageChange,
}) {
  return (
    <div className="mt-4 flex flex-col gap-3 border-t pt-4 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <span>Showing {meta.from || 0}-{meta.to || 0} of {meta.total} files</span>
        <select
          value={perPage}
          onChange={(event) => onPerPageChange(Number(event.target.value))}
          className="h-8 rounded-md border px-2"
        >
          <option value={12}>12 per page</option>
          <option value={24}>24 per page</option>
          <option value={48}>48 per page</option>
          <option value={96}>96 per page</option>
        </select>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" disabled={page <= 1 || loading} onClick={() => onPageChange(page - 1)}>
          Previous
        </Button>
        <span>Page {meta.currentPage} / {meta.lastPage}</span>
        <Button variant="outline" disabled={page >= meta.lastPage || loading} onClick={() => onPageChange(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}
