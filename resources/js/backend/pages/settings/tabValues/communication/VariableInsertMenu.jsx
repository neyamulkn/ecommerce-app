import { Braces, ChevronDown } from "lucide-react";

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";

import { variableMeta } from "./emailTemplateVariables";

export default function VariableInsertMenu({ variables = [], onInsert, onPrepare, disabled = false }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild disabled={disabled || variables.length === 0}>
                <button
                    type="button"
                    onPointerDown={onPrepare}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <Braces className="size-3.5" />
                    Insert variable
                    <ChevronDown className="size-3.5" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
                {variables.map((variable) => {
                    const meta = variableMeta(variable);

                    return (
                        <DropdownMenuItem
                            key={variable}
                            onSelect={() => onInsert(variable)}
                            className="items-start py-2.5"
                        >
                            <Braces className="mt-0.5 size-4 text-sky-600" />
                            <span className="min-w-0">
                                <span className="block font-mono text-xs font-semibold text-slate-900">
                                    {`{{${variable}}}`}
                                </span>
                                <span className="mt-0.5 block text-xs leading-4 text-slate-500">
                                    {meta.description} · Example: {meta.sample}
                                </span>
                            </span>
                        </DropdownMenuItem>
                    );
                })}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
