export default function SettingsTabs({
    tabs,
    activeTab,
    onChange,
    darkMode = false,
}) {
    return (
        <div className={`flex border-b ${darkMode ? 'border-gray-700' : 'border-gray-200'}`}>
            {tabs.map((tab) => (
                <button
                    key={tab.id}
                    type="button"
                    onClick={() => onChange(tab.id)}
                    className={`relative flex-1 py-3 text-sm font-medium transition-colors ${
                        activeTab === tab.id
                            ? 'text-blue-500'
                            : (darkMode ? 'text-gray-300 hover:text-gray-100' : 'text-gray-500 hover:text-gray-700')
                    }`}
                    title={tab.label}
                >
                    {tab.label}
                    {activeTab === tab.id && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-500" />}
                </button>
            ))}
        </div>
    );
}
