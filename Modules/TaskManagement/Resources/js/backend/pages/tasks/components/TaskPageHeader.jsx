import { Plus } from "lucide-react";

import { Button } from "@backend/components/ui/button";

export default function TaskPageHeader({ canCreate, onCreate }) {
    return (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
                <h1 className="text-2xl font-semibold text-foreground">Tasks</h1>
                <p className="mt-1 text-sm text-muted-foreground">Manage tasks, deadlines, reminders, and assignments.</p>
            </div>
            <div className="flex flex-wrap gap-2">
                {canCreate ? <Button type="button" title="Add Task" onClick={onCreate}><Plus />Add Task</Button> : null}
            </div>
        </div>
    );
}
