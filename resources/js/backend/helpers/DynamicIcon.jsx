import { resolveIconComponent } from "@backend/helpers/iconRegistry";

export default function DynamicIcon({
  name,
  size = 20,
  color = "currentColor",
  strokeWidth = 1.5,
  className = "",
}) {
  const IconComponent = resolveIconComponent(name);

  return (
    <IconComponent
      size={size}
      color={color}
      strokeWidth={strokeWidth}
      className={className}
    />
  );
}
