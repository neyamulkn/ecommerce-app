import { hasContent } from '../utils/contentVisibility';
import TypographyStyleControls from './shared/TypographyStyleControls';

export default function ListStyle({ settings = {}, content = {}, onChange }) {
    return (
        <TypographyStyleControls visible={hasContent(content.itemsRaw)}
            settings={settings}
            onChange={onChange}
            title="List Typography"
            defaults={{ color: '#374151', fontSize: 16, fontWeight: 400, lineHeight: 1.7 }}
        />
    );
}
