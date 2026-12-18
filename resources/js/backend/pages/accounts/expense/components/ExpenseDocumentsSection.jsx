import { inputClass } from "../expenseFormUtils";
import ExpenseFormField from "./ExpenseFormField";

export default function ExpenseDocumentsSection({ internalNote, error, onChange }) {
    return (
        <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
            <h2 className="mb-4 font-bold text-slate-900">Documents & Note</h2>
            <ExpenseFormField label="Supplier Bill / Supporting Documents">
                <input type="file" name="attachments" multiple accept=".pdf,.jpg,.jpeg,.png,.webp" data-max-size="10MB" className={inputClass()} onChange={(event) => onChange({ attachments: Array.from(event.target.files || []) })} />
            </ExpenseFormField>
            <ExpenseFormField label="Internal Note" error={error} className="mt-4">
                <textarea name="internal_note" maxLength={5000} rows={5} value={internalNote} className={inputClass(error)} onChange={(event) => onChange({ internal_note: event.target.value })} />
            </ExpenseFormField>
        </section>
    );
}
