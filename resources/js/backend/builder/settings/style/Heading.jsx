import { hasContent } from '../utils/contentVisibility';
import TypographyStyleControls from './shared/TypographyStyleControls';

export default function HeadingStyle({ settings = {}, content = {}, onChange }) {
    return (
        <TypographyStyleControls
            visible={hasContent(content.text)}
            settings={settings}
            onChange={onChange}
            title="Heading Typography"
            defaults={{ color: '#111827', fontSize: 32, fontWeight: 700, lineHeight: 1.2 }}
        />
    );
}
