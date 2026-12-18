import { UserCheck } from "lucide-react";
import SupportTicketList from "./SupportTicketList";

/*
 * My Tickets reuses the same SupportTicketList component but scoped to the
 * authenticated user. The service passes scope=my in the query string so the
 * backend filters by assigned_to = auth()->id().
 */
export default function SupportTicketMyTickets() {
    return (
        <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 dark:border-blue-900/30 dark:bg-blue-950/20">
                <UserCheck size={16} className="shrink-0 text-blue-600" />
                <p className="text-sm font-medium text-blue-800 dark:text-blue-300">
                    Showing only tickets assigned to you. Use <strong>All Tickets</strong> to see the full queue.
                </p>
            </div>
            {/* Renders the full list with scope=my pre-applied */}
            <SupportTicketList scope="my" />
        </div>
    );
}
