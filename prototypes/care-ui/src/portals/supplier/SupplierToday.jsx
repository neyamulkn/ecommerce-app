// আজ (supplier) — the shared day page with the distributor's own rows (supplierDay.js). MR → only their own day.

import { useStore } from '../../mock/store';
import { orgAccess } from '../../mock/slices/orgStaff';
import { taka } from '../../lib/format';
import DayPage, { keyOfAt } from '../../ui/DayPage';
import { supplierComing, supplierDone } from './supplierDay';
import { DaySummary } from './Dashboard';

export default function SupplierToday() {
    const st = useStore();
    const acc = orgAccess(st, 'supplier');
    const meName = acc.role === 'mr' ? acc.member?.name : null;
    // money of the day: what came in (collections) — owner / office only
    const money = acc.can?.('finance')
        ? (key) => {
              const got = (st.sup_collections || []).filter((c) => keyOfAt(c.at) === key && c.status !== 'disputed' && c.status !== 'pending').reduce((a, c) => a + c.amount, 0);
              const billed = (st.sup_invoices || []).filter((i) => keyOfAt(i.at) === key).reduce((a, i) => a + i.amount, 0);
              return { to: '/supplier/finance', text: <>{st.L('টাকা এসেছে', 'Money in')} <b>{taka(got)}</b> · {st.L('বিল হয়েছে', 'Billed')} <b>{taka(billed)}</b></> };
          }
        : undefined;
    return (
        <>
            <DayPage done={(key) => supplierDone(st, key, meName)} coming={(key) => supplierComing(st, key, meName)} money={money} />
            {/* today's collections by method / by person + the MR hand-in (moved from the home page) */}
            {acc.can?.('finance') && <DaySummary />}
        </>
    );
}
