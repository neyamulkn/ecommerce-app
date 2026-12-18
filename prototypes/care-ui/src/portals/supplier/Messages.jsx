// মেসেজ — the supplier portal's inbox is the shared one (ui/Inbox.jsx): every shop + the team, unread first.
// `?o=<outlet>` (old links from Orders, route sheet, dashboard, Find pharmacies) still opens that shop.
import Inbox from '../../ui/Inbox';

export default function Messages() {
    return <Inbox side="supplier" />;
}
