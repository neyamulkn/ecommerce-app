export default function TypographyControl({ value = {}, device, onChange }) {
  const current = value[device] || {};

  const update = (key, val) => {
    onChange({
      ...value,
      [device]: { ...current, [key]: val },
    });
  };

  return (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold">Typography</h4>

      <input
        type="number"
        placeholder="Font Size"
        value={current.fontSize || ""}
        onChange={(e) => update("fontSize", e.target.value)}
        className="w-full border rounded px-2 py-1"
      />

      <input
        type="number"
        step="0.1"
        placeholder="Line Height"
        value={current.lineHeight || ""}
        onChange={(e) => update("lineHeight", e.target.value)}
        className="w-full border rounded px-2 py-1"
      />

      <select
        value={current.fontWeight || 400}
        onChange={(e) => update("fontWeight", e.target.value)}
        className="w-full border rounded px-2 py-1"
      >
        <option value="300">Light</option>
        <option value="400">Regular</option>
        <option value="600">Semi Bold</option>
        <option value="700">Bold</option>
      </select>
    </div>
  );
}
