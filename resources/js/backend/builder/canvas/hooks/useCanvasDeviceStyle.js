import { useMemo } from 'react';

export default function useCanvasDeviceStyle(deviceType) {
    const canvasStyle = useMemo(() => {
        switch (deviceType) {
            case 'tablet':
                return { width: '768px', height: '90vh', background: '#222', padding: '30px 10px', borderRadius: '30px', boxShadow: '0 0 0 6px #000, 0 30px 80px rgba(0,0,0,0.4)', transition: 'all 0.3s ease', overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column', zIndex: 9 };
            case 'mobile':
                return { width: '375px', height: '90vh', background: '#222', padding: '30px 10px', borderRadius: '20px', boxShadow: '0 0 0 6px #000, 0 30px 80px rgba(0,0,0,0.4)', transition: 'all 0.3s ease', overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column' };
            default:
                return { width: '100%' };
        }
    }, [deviceType]);

    const deviceBodyStyle = (deviceType === 'tablet' || deviceType === 'mobile')
        ? { flex: 1, overflowY: 'auto', overflowX: 'hidden', background: '#fff', borderRadius: '5px' }
        : { background: '#fff' };

    return { canvasStyle, deviceBodyStyle };
}
