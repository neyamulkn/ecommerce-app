// Same as the core project's resources/js/backend/components/auth/Can.jsx.
//   <Can permission="pharmacy-expenses-create"> … </Can>
import useCan from '../lib/useCan';

export default function Can({ permission, children, fallback = null }) {
    const can = useCan();

    return can(permission) ? children : fallback;
}
