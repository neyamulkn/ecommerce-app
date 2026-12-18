import { Link } from 'react-router-dom';

import LoadingSpinnerIcon from '@/backend/assets/svgIcon/LoadingSpinnerIcon';
import ThreeDotIcon from '@/backend/assets/svgIcon/ThreeDotIcon';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/backend/lib/utils';

const positionSides = {
    bottom: 'bottom',
    left: 'left',
    right: 'right',
    top: 'top',
};

function DropdownItemContent({ item }) {
    return (
        <>
            {item.isLoading ? (
                <LoadingSpinnerIcon />
            ) : (
                <>
                    {item.icon && <img src={item.icon} alt="" className="size-5" />}
                    {item.iconComponent && (
                        <span className={cn('flex size-5 min-w-5 items-center justify-center', item.description && 'mt-0.5')}>
                            {item.iconComponent}
                        </span>
                    )}
                </>
            )}
            <span className="min-w-0">
                <span className="block whitespace-nowrap text-sm font-medium">{item.label}</span>
                {item.description ? (
                    <span className="mt-0.5 block text-xs font-normal text-slate-500 dark:text-slate-400">
                        {item.description}
                    </span>
                ) : null}
            </span>
        </>
    );
}

function CommonListDropdown({
    button,
    items = [],
    position = 'bottom',
    width = 'w-[150px]',
    target = '_blank',
    align = 'right',
}) {
    const side = positionSides[position] || 'bottom';
    const contentAlign = align === 'left' ? 'start' : 'end';

    const handleItemClick = (event, item) => {
        event.stopPropagation();
        item.onClick?.(event);
    };

    const defaultButton = (
        <button
            type="button"
            title="More actions"
            className="flex size-9 items-center justify-center rounded-full bg-cGray100 text-cGray500 transition-colors hover:bg-cPrimary700 hover:text-white dark:bg-cDarkGray dark:text-gray-300"
        >
            <ThreeDotIcon />
        </button>
    );

    return (
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
                {button ?? defaultButton}
            </DropdownMenuTrigger>
            <DropdownMenuContent side={side} align={contentAlign} className={width}>
                {items.filter(Boolean).map((item, index) => {
                    const className = cn(
                        'cursor-pointer text-cGray600 dark:text-gray-200',
                        item.description && 'items-start py-2.5',
                        item.isRed && 'text-cRed500 focus:bg-red-100 focus:text-cRed500',
                        item.isAI && 'focus:bg-brand-gradient-bg'
                    );
                    const key = item.key ?? item.href ?? `${item.label}-${index}`;

                    if (item.href) {
                        return (
                            <DropdownMenuItem key={key} asChild disabled={item.disabled} className={className}>
                                <Link
                                    to={item.href}
                                    target={item.target ?? target}
                                    onClick={(event) => handleItemClick(event, item)}
                                >
                                    <DropdownItemContent item={item} />
                                </Link>
                            </DropdownMenuItem>
                        );
                    }

                    return (
                        <DropdownMenuItem
                            key={key}
                            disabled={item.disabled}
                            className={className}
                            onClick={(event) => handleItemClick(event, item)}
                        >
                            <DropdownItemContent item={item} />
                        </DropdownMenuItem>
                    );
                })}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

export default CommonListDropdown;
