import { avatarInitials } from "../../../utils/taskPageHelpers";

export default function CommentAvatar({ author = {} }) {
    const name = author.name || author.email || "Staff";

    if (author.avatar) {
        return (
            <img
                src={author.avatar}
                alt={name}
                className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-100"
                loading="lazy"
            />
        );
    }

    return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold uppercase text-slate-600 ring-1 ring-slate-200">
            {avatarInitials(name)}
        </span>
    );
}
