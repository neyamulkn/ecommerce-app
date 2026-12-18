export default function TablePicker({ tablePicker, tablePickerRef, setTablePicker, insertTable }) {
    if (!tablePicker?.open) return null;

    return (
        <div
            ref={tablePickerRef}
            className="fixed z-1200 rounded border border-gray-300 bg-white p-2 shadow-lg"
            style={{ top: tablePicker.top, left: tablePicker.left }}
        >
            <div className="mb-2 text-xs font-medium text-gray-700">
                {tablePicker.rows > 0 && tablePicker.cols > 0
                    ? `${tablePicker.rows} x ${tablePicker.cols}`
                    : 'Select table size'}
            </div>
            <div
                className="grid gap-1"
                style={{ gridTemplateColumns: 'repeat(10, 1rem)', gridTemplateRows: 'repeat(10, 1rem)' }}
            >
                {Array.from({ length: 100 }).map((_, index) => {
                    const row = Math.floor(index / 10) + 1;
                    const col = (index % 10) + 1;
                    const active = row <= tablePicker.rows && col <= tablePicker.cols;

                    return (
                        <button
                            key={`table-cell-${row}-${col}`}
                            type="button"
                            onMouseEnter={() => setTablePicker((prev) => ({ ...prev, rows: row, cols: col }))}
                            onClick={() => insertTable(row, col)}
                            className={`h-4 w-4 border ${active ? 'border-blue-500 bg-blue-200' : 'border-gray-300 bg-white hover:bg-blue-50'}`}
                            title={`${row} x ${col}`}
                        />
                    );
                })}
            </div>
        </div>
    );
}
