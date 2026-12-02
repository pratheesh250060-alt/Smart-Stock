import { useEffect, useRef, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { Camera, Search, Loader2, ScanLine, Sparkles, Keyboard } from 'lucide-react';

const DEMO_CODES = [
  { label: 'Ponni Rice', code: '8901030010011' },
  { label: 'Sunflower Oil', code: '8901030020022' },
  { label: 'Cookies', code: '8901030040044' }
];

function normalizeCode(text) {
  let code = String(text || '').trim();
  if (!code) return null;
  try {
    const parsed = JSON.parse(code);
    if (parsed && parsed.type === 'SELFSCAN_ORDER') return null;
    if (parsed && (parsed.barcode || parsed.sku || parsed.code)) {
      code = String(parsed.barcode || parsed.sku || parsed.code).trim();
    }
  } catch (err) {
    // Plain barcode, keep as-is.
  }
  return code || null;
}

export default function ScannerPanel({ onScan, busy }) {
  const [tab, setTab] = useState('camera');
  const [manual, setManual] = useState('');
  const [cameraError, setCameraError] = useState(null);

  const onScanRef = useRef(onScan);
  const busyRef = useRef(busy);
  const lastScanRef = useRef({ code: null, at: 0 });

  useEffect(() => { onScanRef.current = onScan; }, [onScan]);
  useEffect(() => { busyRef.current = busy; }, [busy]);

  function trigger(text) {
    const code = normalizeCode(text);
    if (!code || busyRef.current) return;
    const now = Date.now();
    if (lastScanRef.current.code === code && now - lastScanRef.current.at < 2500) return;
    lastScanRef.current = { code, at: now };
    onScanRef.current(code);
  }

  useEffect(() => {
    if (tab !== 'camera') return undefined;

    let scanner = null;
    let cancelled = false;
    setCameraError(null);

    const timer = setTimeout(() => {
      if (cancelled) return;
      try {
        scanner = new Html5QrcodeScanner(
          'customer-scanner',
          { fps: 10, qrbox: { width: 250, height: 160 }, rememberLastUsedCamera: true },
          false
        );
        scanner.render(
          (decodedText) => trigger(decodedText),
          () => { /* per-frame decode errors are expected */ }
        );
      } catch (err) {
        setCameraError('The camera could not start. Use manual entry below.');
      }
    }, 60);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (scanner) {
        try { scanner.clear(); } catch (err) { /* ignore */ }
      }
    };
  }, [tab]);

  function handleManualSubmit(event) {
    event.preventDefault();
    if (!manual.trim()) return;
    trigger(manual.trim());
    setManual('');
  }

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="mb-3 flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        <button
          type="button"
          onClick={() => setTab('camera')}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 transition ${
            tab === 'camera' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'
          }`}
        >
          <Camera className="h-4 w-4" /> Camera
        </button>
        <button
          type="button"
          onClick={() => setTab('manual')}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 transition ${
            tab === 'manual' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'
          }`}
        >
          <Keyboard className="h-4 w-4" /> Manual
        </button>
      </div>

      {tab === 'camera' ? (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-xl bg-slate-900">
            <div id="customer-scanner" className="min-h-[220px]" />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2">
              <div className="rounded-xl border border-white/40 bg-black/30 px-3 py-1.5 text-center text-xs font-medium text-white/90">
                <ScanLine className="mr-1 inline h-4 w-4" />
                Point at the product barcode
              </div>
            </div>
          </div>
          {cameraError && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{cameraError}</p>
          )}
          <p className="text-center text-xs text-slate-500">
            Camera access needs HTTPS or localhost. On a phone over Wi-Fi, use Manual entry if the camera is blocked.
          </p>
        </div>
      ) : (
        <form onSubmit={handleManualSubmit} className="space-y-3">
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Barcode / SKU
          </label>
          <div className="flex gap-2">
            <input
              value={manual}
              onChange={(event) => setManual(event.target.value)}
              inputMode="numeric"
              autoFocus
              placeholder="e.g. 8901030010011"
              className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3 font-mono text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-200"
            />
            <button
              type="submit"
              disabled={busy || !manual.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              Add
            </button>
          </div>

          {import.meta.env.DEV && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" /> Demo barcodes (development)
              </div>
              <div className="grid grid-cols-3 gap-2">
                {DEMO_CODES.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => trigger(item.code)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-left text-[11px] hover:border-brand-500"
                  >
                    <span className="block font-semibold text-slate-700">{item.label}</span>
                    <span className="block font-mono text-[10px] text-slate-500">{item.code}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      )}
    </section>
  );
}
