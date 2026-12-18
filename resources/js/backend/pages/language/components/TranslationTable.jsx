import { Check, Edit3, Loader2, Sparkles, X } from "lucide-react";

import { TableDeleteButton, TableEditButton } from "@backend/components/ui/buttons";
import { useTranslate } from "@backend/contexts/BackendTranslationContext";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../components/ui/table";

export default function TranslationTable({
    loading,
    translations,
    languages,
    currentPage,
    perPage,
    editing,
    draftValues,
    savingCell,
    showAutoTranslate,
    autoTranslateKeyLoading,
    inputRef,
    onDraftChange,
    onStartEditing,
    onCancelEditing,
    onSaveEditing,
    onAutoTranslateKey,
    onDelete,
}) {
    const t = useTranslate();
    const isSingleLanguageView = languages.length === 1;

    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>{t("S.N")}</TableHead>
                    <TableHead>{t("Key")}</TableHead>
                    {languages.map((lang) => (
                        <TableHead key={lang.code}>{lang.label} ({lang.code.toUpperCase()})</TableHead>
                    ))}
                    <TableHead>{t("Actions")}</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {loading ? (
                    <TranslationTableSkeleton columns={languages.length + 3} />
                ) : translations.length > 0 ? translations.map((translation, index) => (
                    <TranslationRow
                        key={`${translation.group || "shared"}:${translation.key}`}
                        index={index}
                        perPage={perPage}
                        currentPage={currentPage}
                        translation={translation}
                        languages={languages}
                        isSingleLanguageView={isSingleLanguageView}
                        editing={editing}
                        draftValues={draftValues}
                        savingCell={savingCell}
                        showAutoTranslate={showAutoTranslate}
                        autoTranslateKeyLoading={autoTranslateKeyLoading}
                        inputRef={inputRef}
                        onDraftChange={onDraftChange}
                        onStartEditing={onStartEditing}
                        onCancelEditing={onCancelEditing}
                        onSaveEditing={onSaveEditing}
                        onAutoTranslateKey={onAutoTranslateKey}
                        onDelete={onDelete}
                    />
                )) : (
                    <TableRow>
                        <TableCell className="px-2 py-2 text-center" colSpan={languages.length + 3}>
                            {t("No translations found.")}
                        </TableCell>
                    </TableRow>
                )}
            </TableBody>
        </Table>
    );
}

function TranslationTableSkeleton({ columns }) {
    return Array.from({ length: 6 }, (_, rowIndex) => (
        <TableRow key={`translation-skeleton-${rowIndex}`}>
            {Array.from({ length: columns }, (_, columnIndex) => (
                <TableCell key={columnIndex} className="px-4 py-3">
                    <div
                        className={`h-4 animate-pulse rounded bg-gray-100 ${
                            columnIndex === 0 ? "w-8" : columnIndex === 1 ? "w-40" : "w-28"
                        }`}
                    />
                </TableCell>
            ))}
        </TableRow>
    ));
}

function TranslationRow({
    index,
    translation,
    languages,
    perPage,
    currentPage,
    isSingleLanguageView,
    editing,
    draftValues,
    savingCell,
    showAutoTranslate,
    autoTranslateKeyLoading,
    inputRef,
    onDraftChange,
    onStartEditing,
    onCancelEditing,
    onSaveEditing,
    onAutoTranslateKey,
    onDelete,
}) {
    const serialNumber = ((currentPage - 1) * perPage) + index + 1;
    const translationGroup = translation.group || "shared";

    return (
        <TableRow>
            <TableCell className="w-10 px-4">{serialNumber}.</TableCell>
            <TableCell>
                <p className="max-w-50 truncate">{translation.key}</p>
            </TableCell>

            {languages.map((lang) => (
                <TranslationValueCell
                    key={lang.code}
                    lang={lang}
                    translation={translation}
                    translationGroup={translationGroup}
                    editing={editing}
                    draftValues={draftValues}
                    savingCell={savingCell}
                    showAutoTranslate={showAutoTranslate}
                    autoTranslateKeyLoading={autoTranslateKeyLoading}
                    inputRef={inputRef}
                    isSingleLanguageView={isSingleLanguageView}
                    onDraftChange={onDraftChange}
                    onStartEditing={onStartEditing}
                    onCancelEditing={onCancelEditing}
                    onSaveEditing={onSaveEditing}
                    onAutoTranslateKey={onAutoTranslateKey}
                />
            ))}

            <TableCell className="border-b px-4 py-1">
                <div className="flex items-center gap-2">
                    {isSingleLanguageView ? (() => {
                        const lang = languages[0];
                        const cell = translation.values?.[lang.code];
                        const cellKey = `${translationGroup}:${translation.key}:${lang.code}`;

                        return (
                            <TableEditButton
                                title="Edit translation"
                                onClick={() => onStartEditing(cell, cellKey)}
                            />
                        );
                    })() : null}
                    <TableDeleteButton
                        onClick={() => onDelete(translation.key, translationGroup)}
                    />
                </div>
            </TableCell>
        </TableRow>
    );
}

function TranslationValueCell({
    lang,
    translation,
    translationGroup,
    editing,
    draftValues,
    savingCell,
    showAutoTranslate,
    autoTranslateKeyLoading,
    inputRef,
    isSingleLanguageView,
    onDraftChange,
    onStartEditing,
    onCancelEditing,
    onSaveEditing,
    onAutoTranslateKey,
}) {
    const cell = translation.values?.[lang.code];
    const cellKey = `${translationGroup}:${translation.key}:${lang.code}`;
    const hasValue = String(cell?.value || "").trim() !== "";
    const isActiveCell = editing.cellKey === cellKey;
    const isEditing = isActiveCell || !hasValue;
    const draftValue = draftValues[cellKey] ?? cell?.value ?? "";
    const originalValue = isActiveCell ? (editing.value ?? "") : (cell?.value ?? "");
    const isDirty = draftValue !== originalValue;
    const showEditControls = isActiveCell || isDirty;

    return (
        <TableCell title="Click to edit">
            {isEditing ? (
                <div className={`flex gap-1.5 rounded-md p-1 transition ${isDirty ? "bg-amber-50 ring-1 ring-amber-200" : ""}`}>
                    <textarea
                        ref={isActiveCell ? inputRef : null}
                        rows="1"
                        resize="true"
                        className={`m-0 min-h-8 w-full max-w-50 rounded-md border px-2 py-1 text-sm outline-none transition ${isDirty ? "border-amber-300 bg-white focus:border-amber-400" : "border-gray-200 focus:border-blue-400"}`}
                        placeholder="Enter translation value"
                        value={draftValue}
                        onChange={(event) => onDraftChange(cellKey, event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === "Enter") {
                                event.preventDefault();
                                onSaveEditing(cell, cellKey, lang.code, translation.key, translationGroup);
                            }

                            if (event.key === "Escape") {
                                event.preventDefault();
                                onCancelEditing(cellKey);
                            }
                        }}
                    />

                    {showEditControls ? (
                        <>
                            <button
                                type="button"
                                title="Save translation"
                                disabled={!isDirty || savingCell === cellKey}
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => onSaveEditing(cell, cellKey, lang.code, translation.key, translationGroup)}
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400"
                            >
                                {savingCell === cellKey ? (
                                    <Loader2 size={14} className="animate-spin" />
                                ) : (
                                    <Check size={15} />
                                )}
                            </button>
                            <button
                                type="button"
                                title="Cancel edit"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => onCancelEditing(cellKey)}
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-500 shadow-sm transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            >
                                <X size={15} />
                            </button>
                        </>
                    ) : null}

                    {showAutoTranslate ? (
                        <button
                            type="button"
                            title="Translate this text automatically"
                            disabled={autoTranslateKeyLoading === cellKey}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => onAutoTranslateKey(translation.key, lang.code, translationGroup)}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 text-xs font-medium text-violet-700 transition hover:border-violet-300 hover:bg-violet-100 disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400"
                        >
                            {autoTranslateKeyLoading === cellKey ? (
                                <Loader2 size={13} className="animate-spin" />
                            ) : (
                                <Sparkles size={13} />
                            )}
                            Translate
                        </button>
                    ) : null}
                </div>
            ) : (
                <div
                    className="group flex max-w-64 items-center gap-2"
                    onClick={() => onStartEditing(cell, cellKey)}
                >
                    <p className="max-w-50 flex-1 cursor-pointer truncate hover:underline">
                        {cell?.value || ""}
                    </p>
                    {!isSingleLanguageView ? (
                        <button
                            type="button"
                            title="Edit translation"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-blue-100 bg-blue-50 text-blue-600 opacity-80 transition hover:bg-blue-100 hover:opacity-100 group-hover:opacity-100"
                            onClick={(event) => {
                                event.stopPropagation();
                                onStartEditing(cell, cellKey);
                            }}
                        >
                            <Edit3 size={15} />
                        </button>
                    ) : null}
                </div>
            )}
        </TableCell>
    );
}
