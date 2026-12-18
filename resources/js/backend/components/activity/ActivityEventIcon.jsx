import DynamicIcon from "@backend/helpers/DynamicIcon";
import { cn } from "@backend/lib/utils";

import { activityPresentation } from "./activityPresentation";

export default function ActivityEventIcon({ item, mode = "timeline", size = 16, className }) {
    const presentation = activityPresentation(item, mode);

    return (
        <span className={cn("inline-flex shrink-0 items-center justify-center rounded-md border", presentation.tone, className)}>
            <DynamicIcon name={presentation.icon} size={size} />
        </span>
    );
}
