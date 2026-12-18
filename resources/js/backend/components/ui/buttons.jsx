import { Plus, Edit, Save, Trash2, Download, Eye, MoreVerticalIcon } from "lucide-react";
import { cloneElement, isValidElement } from "react";

import { cn } from "@backend/lib/utils";

import { Button } from "./button";

const tableActionColorClasses = {
    blue: "border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100 hover:text-blue-700",
    red: "border-red-200 bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700",
    green: "border-green-200 bg-green-50 text-green-600 hover:bg-green-100 hover:text-green-700",
    teal: "border-teal-200 bg-teal-50 text-teal-600 hover:bg-teal-100 hover:text-teal-700",
    indigo: "border-indigo-200 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 hover:text-indigo-700",
    amber: "border-amber-200 bg-amber-50 text-amber-600 hover:bg-amber-100 hover:text-amber-700",
    slate: "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-700",
};

const resolveTableActionIcon = (icon) => {
    if (!icon) return null;
    if (isValidElement(icon)) return icon;

    const Icon = icon;
    return <Icon size={14} />;
};

const renderTableActionContent = (children, icon) => {
    if (isValidElement(children)) {
        return cloneElement(children, {
            children: (
                <>
                    {icon}
                    {children.props.children}
                </>
            ),
        });
    }

    return (
        <>
            {icon} {children}
        </>
    );
};

export function AddButton({ children, className, asChild = false, ...props }) {
    const icon = <Plus size={16} />;

    return (
        <Button asChild={asChild} className={cn("gap-2", className)} {...props}>
            {asChild ? (
                renderTableActionContent(children, icon)
            ) : (
                <>
                    {icon}
                    {children}
                </>
            )}
        </Button>
    );
}

export function EditButton({ children, ...props }) {
    return (
        <>
            <Button
                className="bg-blue-500 hover:bg-blue-600 text-white cursor-pointer flex items-center gap-2"
                {...props}
            >
                <Edit size={16} /> {children}
            </Button>
        </>
    );
}

export function DeleteButton({ children, ...props }) {
    return (
        <>
            <Button
                className="bg-red-500 hover:bg-red-600 text-white cursor-pointer flex items-center gap-2"
                {...props}
            >
                <Trash2 size={16} /> {children}
            </Button>
        </>
    );
}

export function TableActionButton({
    children,
    className = "cursor-pointer",
    color = "slate",
    icon,
    ...props
}) {
    return (
        <Button
            type="button"
            size="sm"
            variant="outline"
            className={cn(
                tableActionColorClasses[color] || tableActionColorClasses.slate,
                className
            )}
            {...props}
        >
            {renderTableActionContent(children, resolveTableActionIcon(icon))}
        </Button>
    );
}

export function TableEditButton({ children, ...props }) {
    return (
        <TableActionButton color="blue" icon={Edit} {...props}>
            {children}
        </TableActionButton>
    );
}

export function TableDeleteButton({ children, ...props }) {
    return (
        <TableActionButton color="red" icon={Trash2} {...props}>
            {children}
        </TableActionButton>
    );
}

export function TableViewButton({ children, ...props }) {
    return (
        <TableActionButton color="teal" icon={Eye} {...props}>
            {children}
        </TableActionButton>
    );
}

export function TableDownloadButton({ children, ...props }) {
    return (
        <TableActionButton color="green" icon={Download} {...props}>
            {children}
        </TableActionButton>
    );
}
export function TableMoreButton({ children, ...props }) {
    return (
        <TableActionButton
            color="slate"
            className="hover:bg-gray-200 hover:text-blue-800"
            icon={MoreVerticalIcon}
            {...props}
        >
            {children}
        </TableActionButton>
    );
}

export function SaveButton({ children, ...props }) {
    return (
        <>
            <Button
                className="bg-green-500 hover:bg-green-600 text-white cursor-pointer flex items-center gap-2"
                {...props}
            >
                <Save size={16} /> {children}
            </Button>
        </>
    );
}

export function CancelButton({ children, ...props }) {
    return (
        <>
            <Button
                className="bg-gray-500 hover:bg-gray-600 text-white cursor-pointer flex items-center gap-2"
                {...props}
            >
                {children}
            </Button>
        </>
    );
}

export function DownloadButton({ children, ...props }) {
    return (
        <>
            <Button
                className="bg-green-600 hover:bg-green-800 text-white cursor-pointer flex items-center gap-2"
                {...props}
            >
                <Download size={16} /> {children}
            </Button>
        </>
    );
}
