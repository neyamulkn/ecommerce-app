// Friendly page for a wrong / old address (instead of a blank screen).
import { Link, useNavigate } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { useStore } from './mock/store';
import { EmptyState, Button } from './ui/kit';

export default function NotFound() {
    const { L } = useStore();
    const navigate = useNavigate();
    return (
        <div className="grid min-h-screen place-items-center bg-canvas px-4">
            <div className="w-full max-w-sm">
                <h1 className="sr-only">{L('পাতা পাওয়া যায়নি', 'Page not found')}</h1>
                <EmptyState
                    icon={SearchX}
                    title={L('এই পেজটা পাওয়া যায়নি', 'This page was not found')}
                    text={L('ঠিকানা ভুল বা পাতাটা সরানো হয়েছে। নিচের বাটন থেকে আবার শুরু করুন।', 'The address is wrong or the page has moved. Start again below.')}
                    actionLabel={L('মূল পাতায় যান', 'Go to home')}
                    to="/"
                />
                <div className="mt-3 flex justify-center gap-2">
                    <Button variant="outline" onClick={() => navigate(-1)}>{L('পেছনে যান', 'Go back')}</Button>
                    <Link to="/portals" className="inline-flex min-h-11 items-center px-3 text-sm font-medium text-brand-700">{L('সব পোর্টাল', 'All portals')}</Link>
                </div>
            </div>
        </div>
    );
}
