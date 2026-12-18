import { Monitor, Tablet, Smartphone } from "lucide-react";

export default function DeviceSwitcher({ device, setDevice }) {
  const items = [
    { key: "desktop", icon: Monitor },
    { key: "tablet", icon: Tablet },
    { key: "mobile", icon: Smartphone },
  ];

  return (
    <div className="flex justify-end gap-2 mb-4">
      {items.map(({ key, icon: Icon }) => (
        <button
          key={key}
          onClick={() => setDevice(key)}
          className={`p-2 rounded border ${
            device === key
              ? "bg-blue-600 text-white"
              : "bg-white text-gray-600"
          }`}
        >
          <Icon size={14} />
        </button>
      ))}
    </div>
  );
}
