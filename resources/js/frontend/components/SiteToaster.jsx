import { ToastContainer, cssTransition } from 'react-toastify';

import './SiteToaster.css';

/*
 * Toast look adapted from Penguin UI's toast notification (https://www.penguinui.com/components/toast-notification).
 * Penguin UI, copyright (c) Salar Houshvand, MIT License.
 */

// Rise in from below, leave to the right.
const slide = cssTransition({ enter: 'site-toast-in', exit: 'site-toast-out', collapseDuration: 250 });

const ICON_PATHS = {
    success: 'M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z',
    info: 'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .244.304l-.459 2.066A1.75 1.75 0 0 0 10.747 15H11a.75.75 0 0 0 0-1.5h-.253a.25.25 0 0 1-.244-.304l.459-2.066A1.75 1.75 0 0 0 9.253 9H9Z',
    warning: 'M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 5Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
    error: 'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
};

function ToastIcon({ type }) {
    const path = ICON_PATHS[type] || ICON_PATHS.info;

    return (
        <span className="site-toast__icon" aria-hidden="true">
            <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" clipRule="evenodd" d={path} /></svg>
        </span>
    );
}

function CloseButton({ closeToast }) {
    return (
        <button type="button" className="site-toast__close" onClick={closeToast} aria-label="Dismiss notification">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
        </button>
    );
}

/** The public site's toast stack: bottom right, newest on top, pauses while hovered. */
export default function SiteToaster() {
    return (
        <ToastContainer
            position="bottom-right"
            autoClose={5000}
            hideProgressBar
            newestOnTop
            closeOnClick={false}
            pauseOnHover
            draggable
            limit={5}
            theme="light"
            transition={slide}
            icon={({ type }) => <ToastIcon type={type} />}
            closeButton={CloseButton}
            toastClassName="site-toast"
        />
    );
}
