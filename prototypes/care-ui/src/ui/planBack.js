// After a plan change: go back to the page whose lock sent the person to the plans ("প্ল্যান দেখুন" adds ?back=<path>).
import { useNavigate, useSearchParams } from 'react-router-dom';

export function usePlanBack() {
    const [sp] = useSearchParams();
    const navigate = useNavigate();
    const back = sp.get('back');
    return back && back.startsWith('/') ? () => navigate(back) : null;
}
