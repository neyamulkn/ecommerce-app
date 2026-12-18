import { PanelsTopLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Button } from '@backend/components/ui/button';

export default function EditWithBuilderButton({ context, slug }) {
    if (!slug) return null;

    return (
        <Button asChild variant="outline" className="shrink-0">
            <Link to={`/admin/template-builder/${context}/${encodeURIComponent(slug)}`}
                target="_blank" rel="noopener noreferrer" title="Open page builder in a new tab">
                <PanelsTopLeft size={16} />
                Edit with Builder
            </Link>
        </Button>
    );
}
