// মাঠের খাতা is not a separate portal: it is the supplier app for a one-person workspace whose goods + cash belong to an
// employer who is not on the app yet (sup_ws = 'field'). /field stays only as a demo link → the supplier app.
// Pages: field/Home, Shops, Today (+ MemoSheet) are the simpler bodies of /supplier, /supplier/pharmacies, /supplier/today.
// docs/supplier/field-book-solo.md
import { Navigate, Route } from 'react-router-dom';

export const fieldRoutes = [<Route key="field" path="/field/*" element={<Navigate to="/supplier?ws=field" replace />} />];
