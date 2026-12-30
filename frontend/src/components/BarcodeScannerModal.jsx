import React, { useEffect, useRef, useState } from 'react';
import { Html5QrcodeScanner, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { QrCode, X } from 'lucide-react';

// Camera barcode/QR scanner modal with manual code entry fallback
export default function BarcodeScannerModal({ open, onClose, onDetected }) {
  const [manualCode, setManualCode] = useState('');
  const scannerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const container = document.getElementById('sd-qr-reader');
    if (container) {
      container.innerHTML = '';
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      const el = document.getElementById('sd-qr-reader');
      if (!el) return;
      el.innerHTML = '';

      try {
        const scanner = new Html5QrcodeScanner(
          'sd-qr-reader',
          {
            fps: 10,
            qrbox: { width: 250, height: 150 },
            rememberLastUsedCamera: true,
            experimentalFeatures: { useBarCodeDetectorIfSupported: true },
            formatsToSupport: [
              Html5QrcodeSupportedFormats.QR_CODE,
              Html5QrcodeSupportedFormats.CODE_128,
              Html5QrcodeSupportedFormats.CODE_39,
              Html5QrcodeSupportedFormats.EAN_13,
              Html5QrcodeSupportedFormats.EAN_8,
              Html5QrcodeSupportedFormats.UPC_A,
              Html5QrcodeSupportedFormats.ITF,
            ],
          },
          false
        );
        scannerRef.current = scanner;
        scanner.render(
          (decodedText) => {
            onDetected(decodedText);
            onClose();
          },
          () => {}
        );
      } catch {
        // Camera might not be available
      }
    }, 50);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (scannerRef.current) {
        scannerRef.current.clear().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [open, onClose, onDetected]);

  if (!open) return null;

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    onDetected(manualCode.trim());
    setManualCode('');
    onClose();
  };

  return (
    <div className="sd-modal-backdrop" onClick={onClose}>
      <div className="sd-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="sd-modal-head">
          <div className="sd-modal-title">
            <QrCode size={18} />
            <h3>Barcode / QR Scanner</h3>
          </div>
          <button type="button" className="sd-icon-btn" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>

        <p className="sd-muted">
          Align a book barcode or QR label in front of your camera, or enter the code manually.
        </p>

        <div id="sd-qr-reader" className="sd-qr-box" />

        <form onSubmit={handleManualSubmit} className="sd-manual-code-form">
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Enter barcode / ISBN manually (e.g. 100900114)"
          />
          <button type="submit" className="sd-btn sd-btn-primary">
            Use Code
          </button>
        </form>
      </div>
    </div>
  );
}
