// One page failing must never blank the whole app (found in the first-day test: an empty shop's Purchase page took
// every other page down). Wraps each page inside the shell; resets when the address changes.
// Real build: also report the error (Sentry / log endpoint) with the page and the user's role.

import { Component } from 'react';
import { useLocation } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { lx } from '../lib/format';

class Guard extends Component {
    state = { error: null };
    static getDerivedStateFromError(error) {
        return { error };
    }
    componentDidCatch(error, info) {
        console.error('Page failed:', error, info?.componentStack?.split('\n').slice(0, 3).join(' '));
    }
    componentDidUpdate(prev) {
        if (prev.path !== this.props.path && this.state.error) this.setState({ error: null });
    }
    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div className="mx-auto max-w-md px-4 py-12 text-center" role="alert">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-amber-700">
                    <AlertTriangle className="h-7 w-7" />
                </div>
                <h1 className="mt-4 text-lg font-semibold">{lx('এই পেজটা খুলতে সমস্যা হয়েছে', 'This page could not open')}</h1>
                <p className="mt-1 text-sm text-muted">{lx('আপনার হিসাব ঠিক আছে — শুধু এই পেজটা দেখানো যায়নি। আবার চেষ্টা করুন, না হলে হোমে যান।', 'Your records are safe — only this page could not be shown. Try again, or go home.')}</p>
                <div className="mt-5 flex justify-center gap-2">
                    <button type="button" onClick={() => this.setState({ error: null })} className="h-11 rounded-xl bg-brand-700 px-4 text-sm font-medium text-white">
                        {lx('আবার চেষ্টা', 'Try again')}
                    </button>
                    <a href={`#${this.props.home || '/'}`} className="inline-flex h-11 items-center rounded-xl px-4 text-sm font-medium ring-1 ring-line">
                        {lx('হোমে যান', 'Go home')}
                    </a>
                </div>
            </div>
        );
    }
}

export default function PageGuard({ children, home }) {
    const { pathname } = useLocation();
    return (
        <Guard path={pathname} home={home}>
            {children}
        </Guard>
    );
}
