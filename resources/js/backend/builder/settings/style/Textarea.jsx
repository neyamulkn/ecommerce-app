import { hasContent } from '../utils/contentVisibility';
import TypographyStyleControls from './shared/TypographyStyleControls';

export default function TextareaStyle({ settings = {}, content = {}, onChange }) {
    return (
        <TypographyStyleControls
            visible={hasContent(content.title)}
            settings={settings}
            onChange={onChange}
            title="Text Block Typography"
            defaults={{ color: '#374151', fontSize: 20, fontWeight: 400, lineHeight: 1.6 }}
        />
    );
}
