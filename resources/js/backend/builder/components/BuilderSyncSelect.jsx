import { ChevronDown } from 'lucide-react';

import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuSeparator, DropdownMenuTrigger } from '@backend/components/ui/dropdown-menu';

const options = [
    { value: 'structure_only', title: 'Shared layout', description: 'Use the same layout and design for every language.' },
    { value: 'none', title: 'Separate layouts', description: 'Customize the layout and design for each language.' },
];

export default function BuilderSyncSelect({ value, onChange }) {
    const selected = options.find((option) => option.value === value) || options[0];

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    aria-label={`Layout across languages: ${selected.title}`}
                    title={selected.description}
                    className="flex shrink-0 cursor-pointer items-center gap-1 rounded border border-gray-700 bg-gray-700 px-2 py-1 text-white transition-colors hover:bg-gray-600 2xl:gap-2"
                >
                    <span>{selected.title}</span>
                    <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-72">
                {options.map((option) => (
                    <DropdownMenuCheckboxItem
                        key={option.value}
                        checked={selected.value === option.value}
                        textValue={option.title}
                        title={option.description}
                        className="cursor-pointer items-start py-3"
                        onSelect={() => { if (option.value !== value) onChange?.(option.value); }}
                    >
                        <span className="min-w-0">
                            <span className="block font-medium">{option.title}</span>
                            <span className="mt-1 block text-xs leading-4 text-muted-foreground">{option.description}</span>
                        </span>
                    </DropdownMenuCheckboxItem>
                ))}
                {selected.value === 'structure_only' && (
                    <>
                        <DropdownMenuSeparator />
                        <p className="px-2 py-1.5 text-xs text-muted-foreground">Text and images can be edited for each language.</p>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
