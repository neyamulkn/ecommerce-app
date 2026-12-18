import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { useEffect, useState } from "react";

import MultiSelectDropdown from "@backend/components/input/MultiSelectDropdown";
import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { Spinner } from "@backend/components/ui/spinner";

const inputClass =
    "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cPrimary400";
const panelClass = "rounded-xl border border-slate-200 p-4";

export function TranslationImportModal({ open, busy, onClose, onImport, onOpenExport }) {
    const [file, setFile] = useState(null);
    const [strategy, setStrategy] = useState("fill_empty");

    useEffect(() => {
        if (!open) return;
        setFile(null);
        setStrategy("fill_empty");
    }, [open]);

    return (
        <ModalShell
            open={open}
            busy={busy}
            onClose={onClose}
            title={"Import Translations"}
            description={"Upload translation keys and values from an Excel or CSV file."}
            iconClass={"text-emerald-600"}
        >
            <UploadPanel file={file} busy={busy} onFile={setFile} onOpenExport={onOpenExport} />
            <ImportOptions strategy={strategy} onStrategy={setStrategy} />
            <Footer
                busy={busy}
                disabled={!file}
                onClose={onClose}
                onSubmit={() => onImport({ file, strategy })}
                label={"Import Translations"}
                busyLabel={"Importing..."}
                icon={Upload}
            />
        </ModalShell>
    );
}

function UploadPanel({ file, busy, onFile, onOpenExport }) {
    return (
        <section>
            <div className={"flex flex-wrap items-center justify-between gap-2"}>
                <p className={"text-sm font-medium text-slate-800"}>Upload Your Translation File</p>
                <button
                    type={"button"}
                    disabled={busy}
                    onClick={onOpenExport}
                    className={
                        "inline-flex items-center gap-1.5 text-xs font-medium text-cPrimary600 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                    }
                >
                    <Download size={14} /> Export translations first
                </button>
            </div>
            <label
                className={
                    "mt-2 flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-5 py-8 text-center hover:border-cPrimary300"
                }
            >
                <Upload className={"mb-2 text-slate-400"} size={26} />
                <span className={"text-sm font-medium text-slate-700"}>
                    {file?.name || "Choose an Excel or CSV file"}
                </span>
                <span className={"mt-1 text-xs text-slate-400"}>
                    XLSX, XLS, CSV; maximum 10 MB and 10,000 rows
                </span>
                <input
                    type={"file"}
                    accept={".xlsx,.xls,.csv"}
                    className={"sr-only"}
                    onChange={(event) => onFile(event.target.files?.[0] || null)}
                />
            </label>
        </section>
    );
}

function ImportOptions({ strategy, onStrategy }) {
    return (
        <div className={"max-w-md"}>
            <Select
                label={"What should happen to existing translations?"}
                value={strategy}
                onChange={onStrategy}
                options={[
                    ["fill_empty", "Fill missing translations only (Recommended)"],
                    ["update", "Update Existing & Add Missing"],
                ]}
            />
            <p className={"mt-2 text-xs text-slate-500"}>
                {strategy === "update"
                    ? "Existing values will be updated and missing translations will be added. Blank file cells will be ignored."
                    : "Missing translations will be added. Existing completed translations will stay unchanged."}
            </p>
        </div>
    );
}

function Select({ label, value, onChange, options }) {
    return (
        <label className={"block text-sm font-medium text-slate-700"}>
            {label}
            <select
                value={value}
                className={"mt-2 " + inputClass}
                onChange={(event) => onChange(event.target.value)}
            >
                {options.map(([optionValue, optionLabel]) => (
                    <option key={optionValue} value={optionValue}>
                        {optionLabel}
                    </option>
                ))}
            </select>
        </label>
    );
}

export function TranslationExportModal({ open, busy, languages = [], onClose, onExport }) {
    const [type, setType] = useState("not_translated");
    const [selectedLanguageCodes, setSelectedLanguageCodes] = useState([]);
    const [format, setFormat] = useState("xlsx");
    const languageOptions = languages
        .filter((language) => language?.code)
        .map((language) => ({
            value: language.code,
            label: language.label || language.code,
        }));
    const showLanguageSelection = languageOptions.length > 1;
    const hasSelectedLanguages = selectedLanguageCodes.length > 0;

    useEffect(() => {
        if (!open) return;
        setType("not_translated");
        setSelectedLanguageCodes(
            languages.filter((language) => language?.code).map((language) => language.code)
        );
        setFormat("xlsx");
    }, [languages, open]);

    return (
        <ModalShell
            open={open}
            busy={busy}
            onClose={onClose}
            title={"Export Translations"}
            description={"Choose the translation text you want to download."}
            iconClass={"text-blue-600"}
        >
            <OptionSection number={"1"} title={"Which translations do you want to export?"}>
                <div className={"grid gap-2 sm:max-w-xl sm:grid-cols-2"}>
                    <Choice
                        selected={type === "not_translated"}
                        onClick={() => setType("not_translated")}
                        title={"Missing Translations Only"}
                        description={"Keys that still need translation"}
                    />
                    <Choice
                        selected={type === "all"}
                        onClick={() => setType("all")}
                        title={"All Translations"}
                        description={"Translated and untranslated keys"}
                    />
                </div>
            </OptionSection>
            {showLanguageSelection ? (
                <OptionSection number={"2"} title={"Which languages do you want to translate?"}>
                    <div className={"max-w-xl"}>
                        <MultiSelectDropdown
                            name={"translation_languages"}
                            value={selectedLanguageCodes}
                            options={languageOptions}
                            placeholder={"Select languages"}
                            searchPlaceholder={"Search languages..."}
                            emptyText={"No active languages found."}
                            error={
                                selectedLanguageCodes.length === 0
                                    ? "Select at least one language."
                                    : undefined
                            }
                            onChange={setSelectedLanguageCodes}
                        />
                        <p
                            className={
                                "mt-1 text-xs " +
                                (selectedLanguageCodes.length === 0
                                    ? "text-red-500"
                                    : "text-slate-500")
                            }
                        >
                            {selectedLanguageCodes.length === 0
                                ? "Select at least one language."
                                : selectedLanguageCodes.length === languageOptions.length
                                  ? "All active languages are selected."
                                  : `${selectedLanguageCodes.length} languages selected.`}
                        </p>
                    </div>
                </OptionSection>
            ) : null}
            <OptionSection
                number={showLanguageSelection ? "3" : "2"}
                title={"Choose a file format"}
            >
                <div className={"grid gap-2 sm:max-w-xl sm:grid-cols-2"}>
                    <Choice
                        selected={format === "xlsx"}
                        onClick={() => setFormat("xlsx")}
                        title={"Excel spreadsheet"}
                        description={".xlsx - Recommended"}
                    />
                    <Choice
                        selected={format === "csv"}
                        onClick={() => setFormat("csv")}
                        title={"CSV file"}
                        description={".csv - For other systems"}
                    />
                </div>
            </OptionSection>
            <Footer
                busy={busy}
                disabled={!hasSelectedLanguages}
                onClose={onClose}
                onSubmit={() =>
                    onExport({
                        type: type === "all" ? "" : type,
                        format,
                        languages: selectedLanguageCodes,
                    })
                }
                label={"Export Translations"}
                busyLabel={"Preparing..."}
                icon={Download}
            />
        </ModalShell>
    );
}

function OptionSection({ number, title, children }) {
    return (
        <section className={panelClass}>
            <h3 className={"mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900"}>
                <span
                    className={
                        "flex size-6 items-center justify-center rounded-full bg-blue-50 text-xs text-blue-600"
                    }
                >
                    {number}
                </span>
                {title}
            </h3>
            {children}
        </section>
    );
}

function ModalShell({ open, busy, onClose, title, description, iconClass, children }) {
    return (
        <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
            <DialogContent
                className={"max-h-[92vh] w-[min(820px,calc(100vw-2rem))] overflow-y-auto p-0"}
            >
                <DialogHeader className={"border-b border-slate-100 px-6 py-5"}>
                    <DialogTitle className={"flex items-center gap-2"}>
                        <FileSpreadsheet className={iconClass} size={20} /> {title}
                    </DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>
                <div className={"space-y-4 px-6 py-5"}>{children}</div>
            </DialogContent>
        </Dialog>
    );
}

function Footer({ busy, disabled, onClose, onSubmit, label, busyLabel, icon: Icon }) {
    return (
        <DialogFooter className={"-mx-6 -mb-5 border-t border-slate-100 bg-white px-6 py-4"}>
            <Button type={"button"} variant={"outline"} disabled={busy} onClick={onClose}>
                Cancel
            </Button>
            <Button type={"button"} disabled={busy || disabled} onClick={onSubmit}>
                {busy ? <Spinner /> : <Icon size={16} />} {busy ? busyLabel : label}
            </Button>
        </DialogFooter>
    );
}

function Choice({ selected, onClick, title, description }) {
    const selectedClass = selected
        ? "border-cPrimary400 bg-cPrimary50/60 ring-1 ring-cPrimary100"
        : "border-slate-200 hover:border-slate-300 hover:bg-slate-50";

    return (
        <button
            type={"button"}
            onClick={onClick}
            className={"flex gap-3 rounded-xl border p-3 text-left transition " + selectedClass}
        >
            <span
                className={
                    "mt-1 size-3.5 shrink-0 rounded-full border " +
                    (selected ? "border-4 border-cPrimary500" : "border-slate-400")
                }
            />
            <span>
                <span className={"block text-sm font-medium text-slate-800"}>{title}</span>
                <span className={"mt-0.5 block text-xs text-slate-500"}>{description}</span>
            </span>
        </button>
    );
}
