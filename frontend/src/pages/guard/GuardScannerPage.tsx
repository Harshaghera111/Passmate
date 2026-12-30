import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { X, Zap, ScanLine, ArrowRight, Hash, CameraOff, AlertTriangle, Loader, Sparkles } from 'lucide-react';
import { getPass } from '../../services/passService';
import { parsePassQrPayload } from '../../utils/passUtils';
import { useAuthStore } from '../../store/authStore';

// Seeded demo passes the guard can open directly (no camera / QR needed).
const DEMO_SCAN_PASSES = [
  { id: 'demo-pass-approved', label: 'Aarav · Ready to exit', dot: 'bg-emerald-400' },
  { id: 'demo-pass-active',   label: 'Priya · Out (mark entry)', dot: 'bg-sky-400' },
  { id: 'demo-pass-late',     label: 'Aarav · Overdue return', dot: 'bg-amber-400' },
  { id: 'demo-pass-pending',  label: 'Harsh · Not approved', dot: 'bg-rose-400' },
];

type CameraState = 'starting' | 'scanning' | 'no-camera' | 'unsupported' | 'denied';

// Minimal typing for the native BarcodeDetector API (Chromium / Android Chrome).
interface DetectedBarcode { rawValue: string }
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

const GuardScannerPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const isDemoUser = user?.isDemo === true || !!user?.uid?.startsWith('demo-');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const handledRef = useRef(false);

  const [cameraState, setCameraState] = useState<CameraState>('starting');
  const [cameraError, setCameraError] = useState<string>('');
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [manualId, setManualId] = useState('');
  const [searching, setSearching] = useState(false);

  // ── Stop everything on unmount ────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (scanTimerRef.current) window.clearInterval(scanTimerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // ── Open the rear camera + start QR detection ─────────────────────────────
  useEffect(() => {
    let cancelled = false;

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState('no-camera');
        setCameraError('Camera access is not available in this browser. Use manual Pass ID lookup below.');
        return;
      }
      const hasDetector = typeof window.BarcodeDetector !== 'undefined';
      if (!hasDetector) {
        setCameraState('unsupported');
        setCameraError(
          'Live QR scanning is not supported by this browser. Open PassMate in Chrome on Android (or Chrome/Edge on desktop), or enter the Pass ID below.'
        );
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch (err: any) {
        if (cancelled) return;
        const denied = err?.name === 'NotAllowedError' || err?.name === 'SecurityError';
        setCameraState(denied ? 'denied' : 'no-camera');
        setCameraError(
          denied
            ? 'Camera permission was denied. Allow camera access in your browser settings, or enter the Pass ID below.'
            : 'No camera could be started on this device. Use manual Pass ID lookup below.'
        );
        return;
      }

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      try {
        const caps: any = track.getCapabilities?.() ?? {};
        setTorchSupported(Boolean(caps.torch));
      } catch {
        setTorchSupported(false);
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch {
          // Autoplay rejection is fine on some browsers; muted + playsInline helps.
        }
      }

      setCameraState('scanning');

      let detector: BarcodeDetectorLike;
      try {
        detector = new window.BarcodeDetector!({ formats: ['qr_code'] });
      } catch {
        try {
          detector = new window.BarcodeDetector!();
        } catch {
          setCameraState('unsupported');
          setCameraError('QR detection could not be initialized on this browser. Enter the Pass ID below.');
          return;
        }
      }

      scanTimerRef.current = window.setInterval(async () => {
        if (handledRef.current || cancelled) return;
        const video = videoRef.current;
        if (!video || video.readyState < 2 || !video.videoWidth) return;
        try {
          const codes = await detector.detect(video);
          const raw = codes[0]?.rawValue;
          if (!raw) return;

          const passId = parsePassQrPayload(raw);
          if (!passId) return;

          handledRef.current = true;

          // Confirm the pass exists before navigating (nicer than a "not found" screen
          // for a random QR code) — but still navigate on valid PassMate payloads.
          const pass = await getPass(passId).catch(() => null);
          if (pass || /^passmate:/i.test(raw.trim())) {
            if (scanTimerRef.current) window.clearInterval(scanTimerRef.current);
            streamRef.current?.getTracks().forEach((t) => t.stop());
            navigate(`/guard/verify/${passId}`);
          } else {
            toast.error('That QR code is not a PassMate gate pass.');
            // Small cool-down so a persistent foreign QR doesn't spam toasts.
            window.setTimeout(() => { handledRef.current = false; }, 1500);
          }
        } catch {
          // Transient detect errors while the video warms up — ignore.
        }
      }, 300);
    };

    start();

    return () => {
      cancelled = true;
      if (scanTimerRef.current) window.clearInterval(scanTimerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [navigate]);

  // ── Torch toggle ──────────────────────────────────────────────────────────
  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) {
      toast('Camera is not active.');
      return;
    }
    if (!torchSupported) {
      toast('Torch is not supported on this device/camera.');
      return;
    }
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next } as any] });
      setTorchOn(next);
    } catch {
      toast.error('Could not toggle the torch on this camera.');
    }
  };

  // ── Manual lookup (accepts raw ID, passmate:<id>, or a full pass link) ────
  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const passId = parsePassQrPayload(manualId);
    if (!passId) return;

    setSearching(true);
    try {
      const pass = await getPass(passId);
      if (!pass) {
        toast.error('No pass found with that ID. Check and try again.');
        return;
      }
      navigate(`/guard/verify/${passId}`);
    } catch {
      toast.error('Failed to look up pass. Check the ID and try again.');
    } finally {
      setSearching(false);
    }
  };

  const showVideo = cameraState === 'scanning' || cameraState === 'starting';
  const hasLiveScan = cameraState === 'scanning';

  return (
    <div className="fixed inset-0 bg-[#0B0918] z-50 flex flex-col page-enter overflow-hidden">
      {/* Aurora backdrop */}
      <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-indigo-600/30 blur-[100px]" />
      <div className="pointer-events-none absolute -bottom-28 -right-20 h-80 w-80 rounded-full bg-fuchsia-600/25 blur-[100px]" />

      {/* ── Top Bar ── */}
      <div className="flex justify-between items-center p-6 text-white pt-10 relative z-20">
        <button
          onClick={() => navigate('/guard/home')}
          className="w-12 h-12 bg-white/10 border border-white/15 rounded-2xl flex items-center justify-center backdrop-blur-md hover:bg-white/20 transition-colors"
          aria-label="Close scanner"
        >
          <X size={22} />
        </button>

        <span className="inline-flex items-center gap-2 text-white font-extrabold text-[12px] tracking-[0.2em] uppercase bg-white/[0.07] border border-white/10 px-4 py-2 rounded-full backdrop-blur-md">
          <ScanLine size={14} className="text-emerald-400" /> Scanner
        </span>

        <button
          onClick={toggleTorch}
          disabled={!torchSupported || !hasLiveScan}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center backdrop-blur-md border transition-colors disabled:opacity-40 ${torchOn ? 'bg-amber-400 text-black border-amber-300' : 'bg-white/10 border-white/15 text-white hover:bg-white/20'}`}
          aria-label="Toggle torch"
        >
          <Zap size={22} className={torchOn ? 'fill-current' : ''} />
        </button>
      </div>

      {/* ── Camera + Viewfinder ── */}
      <div className="flex-1 flex flex-col items-center justify-center -mt-10 relative overflow-hidden">
        {cameraState === 'starting' && (
          <div className="flex flex-col items-center gap-3 text-white/70">
            <Loader size={32} className="animate-spin text-indigo-300" />
            <p className="text-sm font-semibold">Starting camera…</p>
          </div>
        )}

        {showVideo && (
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}

        {hasLiveScan && (
          <>
            {/* Dark vignette around the scan region */}
            <div className="absolute inset-0 bg-black/50" />
            <div className="relative w-[260px] h-[260px]">
              <div className="absolute inset-0 rounded-[28px] border-2 border-emerald-400/60 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]">
                <div className="absolute top-0 left-0 w-12 h-12 border-t-4 border-l-4 border-emerald-400 rounded-tl-2xl" />
                <div className="absolute top-0 right-0 w-12 h-12 border-t-4 border-r-4 border-emerald-400 rounded-tr-2xl" />
                <div className="absolute bottom-0 left-0 w-12 h-12 border-b-4 border-l-4 border-emerald-400 rounded-bl-2xl" />
                <div className="absolute bottom-0 right-0 w-12 h-12 border-b-4 border-r-4 border-emerald-400 rounded-br-2xl" />
                <div
                  className="absolute top-0 left-0 w-full h-[2px] bg-emerald-400 shadow-[0_0_8px_2px_rgba(52,211,153,0.5)]"
                  style={{ animation: 'scan 2.5s linear infinite' }}
                />
              </div>
            </div>
          </>
        )}

        {!hasLiveScan && cameraState !== 'starting' && (
          <div className="flex flex-col items-center text-center max-w-xs px-6 relative z-10">
            <div className="w-16 h-16 rounded-2xl bg-white/[0.07] border border-white/15 flex items-center justify-center mb-4 backdrop-blur">
              {cameraState === 'unsupported'
                ? <AlertTriangle size={30} className="text-amber-400" />
                : <CameraOff size={30} className="text-rose-400" />}
            </div>
            <h2 className="text-white font-extrabold font-sora text-lg mb-2 tracking-tight">Camera scanning unavailable</h2>
            <p className="text-white/65 text-[13px] leading-relaxed">{cameraError}</p>
          </div>
        )}

        {hasLiveScan && (
          <div className="absolute bottom-4 left-0 right-0 flex flex-col items-center pointer-events-none">
            <div className="flex items-center gap-2 text-white/85 text-[12.5px] font-semibold bg-black/55 border border-white/10 px-4 py-2 rounded-full backdrop-blur-md">
              <ScanLine size={15} className="animate-pulse text-emerald-400" />
              Point camera at the student's gate pass QR code
            </div>
          </div>
        )}
      </div>

      {/* ── Manual Pass ID Input ── */}
      <div className="relative z-20 px-4 sm:px-6 pb-6 pt-5 bg-[#0B0918]/85 backdrop-blur-xl border-t border-white/10">
        <div className="max-w-lg mx-auto">
          <div className="rounded-[26px] bg-white/[0.06] border border-white/10 p-4 backdrop-blur-xl shadow-[0_-20px_50px_-30px_rgba(99,102,241,0.6)]">
            <p className="text-white/55 text-[10.5px] font-extrabold uppercase tracking-[0.16em] mb-3 flex items-center gap-1.5">
              <Hash size={12} className="text-indigo-300" /> Enter Pass ID Manually
            </p>
            <form onSubmit={handleManualSearch} className="flex gap-2">
              <input
                type="text"
                placeholder="Paste pass ID or pass link..."
                value={manualId}
                onChange={e => setManualId(e.target.value)}
                className="flex-1 min-w-0 bg-white/[0.07] border border-white/15 rounded-xl px-4 h-12 text-white placeholder-white/30 text-[13px] font-mono focus:outline-none focus:border-emerald-400 focus:bg-white/10 focus:shadow-[0_0_0_4px_rgba(52,211,153,0.12)] transition-all"
              />
              <button
                type="submit"
                disabled={!manualId.trim() || searching}
                className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white flex items-center justify-center flex-shrink-0 disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110 transition-all shadow-[0_12px_24px_-10px_rgba(16,185,129,0.8)]"
              >
                {searching
                  ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  : <ArrowRight size={20} />
                }
              </button>
            </form>

            {/* Demo passes — quick-tap shortcuts so the guard POV works without a camera */}
            {isDemoUser && (
              <div className="mt-4 pt-4 border-t border-white/10">
                <p className="text-white/55 text-[10.5px] font-extrabold uppercase tracking-[0.16em] mb-2.5 flex items-center gap-1.5">
                  <Sparkles size={12} className="text-amber-300" /> Demo passes — tap to verify
                </p>
                <div className="flex flex-wrap gap-2">
                  {DEMO_SCAN_PASSES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(`/guard/verify/${item.id}`)}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.07] border border-white/15 text-[11.5px] font-bold text-white/90 hover:bg-white/15 hover:border-white/25 active:scale-95 transition-all"
                    >
                      <span className={`w-2 h-2 rounded-full ${item.dot} shadow-[0_0_8px_currentColor]`} />
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

    </div>
  );
};

export default GuardScannerPage;
