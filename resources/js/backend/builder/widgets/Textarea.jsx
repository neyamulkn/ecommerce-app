import { resolveTypographyStyle } from './helpers/typographyStyle';

export default function Textarea({ data = {}, settings = {}, deviceType }) {
  const style = resolveTypographyStyle(settings, deviceType, {
    color: '#374151',
    fontSize: 20,
    fontWeight: 400,
    lineHeight: 1.6,
    textAlign: 'center',
  });

  return (
    <p className="m-0 whitespace-pre-line" style={style}>{data?.title}</p>
  );
}
