import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Renders a real, camera-scannable SVG/DataURL QR code encoding the opaque
 * server-generated ticket_qr_token (NEVER a predictable raw booking UUID).
 */
export default function TicketQrCode({ value, size = 168, label = 'Ticket QR Code' }) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    const clean = String(value || '').trim();
    if (!clean) {
      setDataUrl('');
      return undefined;
    }

    QRCode.toDataURL(clean, {
      width: size * 2,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#09090b',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className="flex items-center justify-center rounded-xl bg-white/10 text-[11px] text-[#a1a1aa]"
        style={{ width: size, height: size }}
      >
        Generating QR…
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center rounded-2xl bg-white p-3 shadow-xl">
      <img
        src={dataUrl}
        alt={label}
        width={size}
        height={size}
        className="block rounded-md"
      />
    </div>
  );
}
