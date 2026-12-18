import { Button } from "@backend/components/ui/button";
import { isCompleted } from "../../../../utils/taskPageHelpers";

export default function TaskProgressSummary({ canEdit = false, onMarkComplete, progress, task }) {
    if (!progress.total) {
        return null;
    }

    const shouldSuggestCompletion = canEdit && progress.completed === progress.total && !isCompleted(task);
    const progressParts = [
        progress.checklistTotal > 0 ? `Checklist ${progress.checklistCompleted}/${progress.checklistTotal}` : "",
        progress.subtasksTotal > 0 ? `Subtasks ${progress.subtasksCompleted}/${progress.subtasksTotal}` : "",
    ].filter(Boolean);

    return (
        <section className="border-t pt-4">
            <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-slate-700">Task Progress</h3>
                <span className="shrink-0 text-xs font-medium text-slate-500">
                    {progress.completed}/{progress.total} done
                    <span className="mx-1 text-slate-300">,</span>
                    {progress.percent}%
                </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                <div
                    className={progress.percent >= 100 ? "h-full rounded-full bg-emerald-500 transition-all duration-300" : "h-full rounded-full bg-sky-500 transition-all duration-300"}
                    style={{ width: `${progress.percent}%` }}
                />
            </div>
            {progressParts.length > 0 ? (
                <p className="mt-2 text-xs text-slate-500">{progressParts.join(", ")}</p>
            ) : null}
            {shouldSuggestCompletion ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-emerald-100 bg-emerald-50 px-3 py-2">
                    <p className="text-sm font-medium text-emerald-800">All checklist items and subtasks are done.</p>
                    <Button type="button" title="Mark parent task complete" className="h-8 bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700" onClick={() => onMarkComplete?.(task)}>
                        Mark parent complete
                    </Button>
                </div>
            ) : null}
        </section>
    );
}

export function taskCompletionProgress(checklist = [], subtasks = []) {
    const checklistTotal = checklist.length;
    const checklistCompleted = checklist.filter((item) => item.completed).length;
    const subtasksTotal = subtasks.length;
    const subtasksCompleted = subtasks.filter((item) => String(item.status || "").toLowerCase() === "completed").length;
    const total = checklistTotal + subtasksTotal;
    const completed = checklistCompleted + subtasksCompleted;

    return {
        checklistCompleted,
        checklistTotal,
        completed,
        percent: total ? Math.round((completed / total) * 100) : 0,
        subtasksCompleted,
        subtasksTotal,
        total,
    };
}
