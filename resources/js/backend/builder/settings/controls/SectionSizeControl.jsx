import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from "lucide-react";

import { useBuilderDevice } from "@backend/contexts/BuilderContext";

const SectionSizeControl = ({ value = {}, onChange }) => {
    const { deviceType } = useBuilderDevice(); // desktop | tablet | mobile

    const current = value[deviceType] || {};

    const update = (key, val) => {
        onChange({
        ...value,
        [deviceType]: {
            ...current,
            [key]: val,
        },
        });
    };

    const deviceIcons = {
        desktop: <Monitor className="w-3.5 h-3.5 text-blue-400" />,
        tablet: <TabletSmartphoneIcon className="w-3.5 h-3.5 text-blue-400" />,
        mobile: <MonitorSmartphone className="w-3.5 h-3.5 text-blue-400" />,
    };

    const getUnitMax = (unit) => {
      if (unit === 'px') return 2000;
      if (unit === '%' || unit === 'vh' || unit === 'vw') return 100;
      return 100;
    };

  return (
    <div className="space-y-4">

      {/* ================= WIDTH CONTROL ================= */}
      <div className="space-y-2">
        <label className="flex gap-1 text-xs  text-gray-500">
          Width {deviceIcons[deviceType]}
        </label>

        <select
          value={current.width || "full"}
          onChange={(e) => update("width", e.target.value)}
          className="border rounded px-2 w-full text-gray-500 text-sm py-2.5"
        >
          <option value="full">Full width</option>
          <option value="boxed">Boxed</option>
        </select>

        {current.width === "boxed" && (
          <div className="space-y-2">
            <input
              type="range"
              min={0}
              max={getUnitMax(current.widthUnit || 'px')}
              step={(current.widthUnit || 'px') === 'px' ? 1 : 0.1}
              value={Number(current.containerWidth || 1200)}
              onChange={(e) => update("containerWidth", parseFloat(e.target.value))}
              className="w-full"
            />

            <div className="flex gap-2">
              <input
                type="number" placeholder=" Container Width"
                min={0}
                max={getUnitMax(current.widthUnit || 'px')}
                step={(current.widthUnit || 'px') === 'px' ? 1 : 0.1}
                value={current.containerWidth || 1200}
                onChange={(e) =>
                  update("containerWidth", parseFloat(e.target.value || 0))
                }
                className="border rounded px-2 py-2 w-full"
              />

              <select
                value={current.widthUnit || "px"}
                onChange={(e) => update("widthUnit", e.target.value)}
                className="border rounded w-20 text-center text-gray-500 text-xs px-2 py-2.5"
              >
                <option value="px">PX</option>
                <option value="%">%</option>
                <option value="vw">VW</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* ================= HEIGHT CONTROL ================= */}
      <div className="space-y-2">
        <label className="flex gap-1 text-xs  text-gray-500">
          Section Height {deviceIcons[deviceType]}
        </label>

        <select
          value={current.heightType || "auto"}
          onChange={(e) => update("heightType", e.target.value)}
          className="border rounded px-2 w-full text-gray-500 text-sm py-2.5"
        >
          <option value="auto">Auto</option>
          <option value="min">Min Height</option>
          <option value="custom">Custom Height</option>
          <option value="fit">Fit Content</option>
          <option value="screen">Full Screen (100vh)</option>
        </select>

        {(current.heightType === "min" ||
          current.heightType === "custom") && (
          <div className="space-y-2">
            <input
              type="range"
              min={0}
              max={getUnitMax(current.heightUnit || 'px')}
              step={(current.heightUnit || 'px') === 'px' ? 1 : 0.1}
              value={Number(current.heightValue || 0)}
              onChange={(e) => update("heightValue", parseFloat(e.target.value))}
              className="w-full"
            />

            <div className="flex gap-2">
            <input
              type="number" placeholder="Enter height"
              min={0}
              max={getUnitMax(current.heightUnit || 'px')}
              step={(current.heightUnit || 'px') === 'px' ? 1 : 0.1}
              value={current.heightValue || 0}
              onChange={(e) =>
                update("heightValue", parseFloat(e.target.value || 0))
              }
              className="border rounded px-2 py-2 w-full"
            />

            <select
              value={current.heightUnit || "px"}
              onChange={(e) => update("heightUnit", e.target.value)}
              className="border rounded w-20 text-center text-gray-500 text-xs px-2 py-2.5"
            >
              <option value="px">PX</option>
              <option value="%">%</option>
              <option value="vh">VH</option>
              <option value="vw">VW</option>
            </select>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SectionSizeControl;
