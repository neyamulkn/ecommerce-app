import { hasContent } from '../utils/contentVisibility';
import TypographyStyleControls from './shared/TypographyStyleControls';

export default function TextStyle({ settings = {}, content = {}, onChange }) {
    return (
        <TypographyStyleControls
            visible={hasContent(content.text)}
            settings={settings}
            onChange={onChange}
            defaults={{ color: '#374151', fontSize: 16, fontWeight: 400, lineHeight: 1.75 }}
        />
    );
}
