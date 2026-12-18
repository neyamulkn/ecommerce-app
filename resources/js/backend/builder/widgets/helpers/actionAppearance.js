export function resolveActionAppearance(design = {}, hovered = false) {
    const variant = design.variant || 'text';
    const color = design.color || '#2563eb';
    const textColor = design.textColor || (variant === 'filled' ? '#ffffff' : color);
    return {
        backgroundColor: hovered
            ? design.hoverBackground || (variant === 'filled' ? color : 'transparent')
            : variant === 'filled' ? color : 'transparent',
        color: hovered ? design.hoverText || textColor : textColor,
        borderStyle: variant === 'text' ? 'none' : 'solid',
        borderWidth: variant === 'text' ? 0 : design.borderWidth ?? 1.5,
        borderColor: hovered ? design.hoverBorder || design.hoverBackground || color : color,
    };
}
