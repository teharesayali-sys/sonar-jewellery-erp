import React, { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Search, X, AlertCircle, ScanBarcode } from 'lucide-react';
import { api } from '../../services/api';
import { Product } from '../../types';

interface BarcodeScannerModalProps {
  shopId: string;
  onProductFound: (product: Product) => void;
  onClose: () => void;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  shopId,
  onProductFound,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [manualCode, setManualCode] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraSupported, setCameraSupported] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    const supported =
      typeof window !== 'undefined' &&
      'BarcodeDetector' in window &&
      Boolean(navigator.mediaDevices?.getUserMedia);
    setCameraSupported(supported);
    return () => {
      stopCamera();
    };
  }, []);

  const performLookup = async (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    setLookupLoading(true);
    setLookupError(null);
    try {
      const res = await api.lookupProductByBarcode(shopId, clean);
      stopCamera();
      onProductFound(res.product as Product);
    } catch (err: any) {
      setLookupError(err.message || `No matching product found for "${clean}".`);
    } finally {
      setLookupLoading(false);
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    setLookupError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);

      const BarcodeDetectorCtor = (window as any).BarcodeDetector;
      const detector = new BarcodeDetectorCtor({
        formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'qr_code', 'upc_a'],
      });

      const scanFrame = async () => {
        if (!videoRef.current || !streamRef.current) return;
        try {
          const results = await detector.detect(videoRef.current);
          if (results && results.length > 0 && results[0].rawValue) {
            const value = String(results[0].rawValue).trim();
            if (value) {
              setManualCode(value);
              await performLookup(value);
              return;
            }
          }
        } catch {
          // Ignore intermittent decode errors on blurry frames
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err: any) {
      setCameraError(
        err?.name === 'NotAllowedError'
          ? 'Camera access denied. Use manual SKU/barcode entry below.'
          : 'Unable to open camera on this device. Use manual entry below.'
      );
      stopCamera();
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLookup(manualCode);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#0D0D10] border border-[#D4AF37]/35 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden text-[#FAF7F0]">
        <div className="px-5 py-4 border-b border-[#282830] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#E6C667]">
              <ScanBarcode className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[#FAF7F0]">Scan Barcode or SKU</h3>
              <p className="text-[11px] text-[#9A948A]">Find any jewellery piece instantly</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="text-[#9A948A] hover:text-[#FAF7F0] p-1 rounded-lg hover:bg-[#17171C] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Manual entry / USB handheld scanner input */}
          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label className="text-[11px] font-mono uppercase tracking-wider text-[#C8C2B8] block">
              USB Scanner or Manual Barcode / SKU
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#9A948A]" />
                <input
                  type="text"
                  autoFocus
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="e.g. SNR26A1B2C3 or GLD-NK-001"
                  className="w-full pl-9 pr-3 py-2 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg text-xs font-mono text-[#FAF7F0] outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={lookupLoading || !manualCode.trim()}
                className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E6C667] disabled:bg-[#282830] disabled:text-[#6E6A63] text-[#050506] text-xs font-bold cursor-pointer"
              >
                {lookupLoading ? 'Finding...' : 'Find'}
              </button>
            </div>
          </form>

          {lookupError && (
            <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{lookupError}</span>
            </div>
          )}

          {/* Camera Scanner section */}
          <div className="border-t border-[#282830] pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#9A948A]">
                Camera Barcode Reader
              </span>
              {cameraSupported && !cameraActive && (
                <button
                  type="button"
                  onClick={startCamera}
                  className="px-3 py-1.5 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#D4AF37]/40 text-[#E6C667] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Start Camera
                </button>
              )}
              {cameraActive && (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/60 border border-rose-500/40 text-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <CameraOff className="w-3.5 h-3.5" />
                  Stop Camera
                </button>
              )}
            </div>

            {!cameraSupported && (
              <p className="text-[11px] text-[#9A948A] bg-[#141418] border border-[#282830] rounded-lg p-3 leading-relaxed">
                This browser does not support native camera barcode detection (<code className="text-[#E6C667]">BarcodeDetector</code>). Connect a USB/Bluetooth barcode scanner or type the SKU/barcode above.
              </p>
            )}

            {cameraError && (
              <p className="text-[11px] text-amber-200 bg-amber-950/40 border border-amber-500/30 rounded-lg p-3">
                {cameraError}
              </p>
            )}

            {cameraActive && (
              <div className="relative rounded-xl overflow-hidden border border-[#D4AF37]/50 bg-black aspect-video">
                <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 h-0.5 bg-[#D4AF37] shadow-[0_0_8px_#D4AF37] pointer-events-none" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
