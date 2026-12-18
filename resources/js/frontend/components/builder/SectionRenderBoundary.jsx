import { Component } from 'react';

export default class SectionRenderBoundary extends Component {
    state = { hasError: false };

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidUpdate(previousProps) {
        if (this.state.hasError && previousProps.resetKey !== this.props.resetKey) {
            this.setState({ hasError: false });
        }
    }

    componentDidCatch(error, info) {
        if (import.meta.env.DEV) {
            console.error(`Unable to render builder section: ${this.props.sectionType || 'unknown'}`, error, info);
        }
    }

    render() {
        if (!this.state.hasError) return this.props.children;
        if (!this.props.showFallback) {
            return (
                <div className="m-3 rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-600" role="alert">
                    <p>This section could not be loaded.</p>
                    <button type="button" title="Reload page to retry loading this section" className="mt-2 underline" onClick={() => window.location.reload()}>
                        Reload page
                    </button>
                </div>
            );
        }

        return (
            <div
                className="m-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                role="alert"
            >
                Unable to preview <strong>{this.props.sectionType || 'this section'}</strong>.
                Check that its module or theme component is available.
            </div>
        );
    }
}
