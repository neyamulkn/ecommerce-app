// src/components/common/AppLink.jsx
import { Link } from 'react-router-dom';
const ADMIN_PREFIX = import.meta.env.VITE_ADMIN_PREFIX; // This should ideally come from a config or environment variable

const prefix = ADMIN_PREFIX === '/' || ADMIN_PREFIX === '' ? '' : ADMIN_PREFIX.startsWith('/') ? ADMIN_PREFIX : `/${ADMIN_PREFIX}`;

const makeUrl = (path = '') => {
const p = path.startsWith('/') ? path : `/${path}`;
return `${prefix}${p}`.replace(/\/+/g, '/') || '/';
};
export default function AppLink({ to, children, ...props }) {
    return (
        <Link to={makeUrl(to)} {...props}>
            {children}
        </Link>
    );
}
