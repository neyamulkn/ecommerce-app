import { Avatar, AvatarFallback, AvatarImage } from "@backend/components/ui/avatar";
import {
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSkeleton,
} from "@backend/components/ui/sidebar";

function userInitials(name = "") {
    const initials = name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase();

    return initials || "U";
}

export function NavUser({ user }) {
    if (!user) {
        return (
            <SidebarMenu>
                <SidebarMenuSkeleton showIcon />
            </SidebarMenu>
        );
    }

    const avatar = user.avatar || user.photo_url;

    return (
        <SidebarMenu>
            <SidebarMenuItem>
                <SidebarMenuButton asChild size="lg">
                    <div className="cursor-default">
                        <Avatar className="h-8 w-8 rounded-lg">
                            <AvatarImage src={avatar} alt={user.name} />
                            <AvatarFallback className="rounded-lg">
                                {userInitials(user.name)}
                            </AvatarFallback>
                        </Avatar>
                        <div className="grid flex-1 text-left text-sm leading-tight">
                            <span className="truncate font-medium">{user.name}</span>
                            <span className="truncate text-xs">{user.email}</span>
                        </div>
                    </div>
                </SidebarMenuButton>
            </SidebarMenuItem>
        </SidebarMenu>
    );
}
