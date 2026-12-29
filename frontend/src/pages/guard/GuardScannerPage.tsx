import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { X, Zap, ScanLine, ArrowRight, Hash, CameraOff, AlertTriangle, Loader } from 'lucide-react';
import { getPass } from '../../services/passService';
import { parsePassQrPayload } from '../../utils/passUtils';
import { useAuthStore } from '../../store/authStore';

// Seeded demo passes the guard can open directly (no camera / QR needed).
const DEMO_SCAN_PASSES = [
  { id: 'demo-pass-approved', label: 'Aarav · Ready to exit', dot: 'bg-emerald-400' },
  { id: 'demo-pass-active',   label: 'Priya · Out (mark entry)', dot: 'bg-blue-400' },
  { id: 'demo-pass-late',     label: 'Aarav · Overdue return', dot: 'bg-amber-400' },
  { id: 'demo-pass-pending',  label: 'Harsh · Not approved', dot: 'bg-red-400' },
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
    <div className="fixed inset-0 bg-black z-50 flex flex-col page-enter">

      {/* ── Top Bar ── */}
      <div className="flex justify-between items-center p-6 text-white pt-10 relative z-20">
        <button
          onClick={() => navigate('/guard/home')}
          className="w-12 h-12 bg-black/50 rounded-full flex items-center justify-center backdrop-blur-md"
          aria-label="Close scanner"
        >
          <X size={24} />
        </button>

        <span className="text-white font-bold text-sm tracking-widest uppercase opacity-70">Scanner</span>

        <button
          onClick={toggleTorch}
          disabled={!torchSupported || !hasLiveScan}
          className={`w-12 h-12 rounded-full flex items-center justify-center backdrop-blur-md transition-colors disabled:opacity-40 ${torchOn ? 'bg-amber-400 text-black' : 'bg-black/50 text-white'}`}
          aria-label="Toggle torch"
        >
          <Zap size={24} className={torchOn ? 'fill-current' : ''} />
        </button>
      </div>

      {/* ── Camera + Viewfinder ── */}
      <div className="flex-1 flex flex-col items-center justify-center -mt-10 relative overflow-hidden">
        {cameraState === 'starting' && (
          <div className="flex flex-col items-center gap-3 text-white/70">
            <Loader size={32} className="animate-spin" />
            <p className="text-sm">Starting camera…</p>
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
              <div className="absolute inset-0 rounded-2xl border-2 border-emerald-400/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]">
                <div className="absolute top-0 left-0 w-12 h-12 border-t-4 border-l-4 border-emerald-400 rounded-tl-xl" />
                <div className="absolute top-0 right-0 w-12 h-12 border-t-4 border-r-4 border-emerald-400 rounded-tr-xl" />
                <div className="absolute bottom-0 left-0 w-12 h-12 border-b-4 border-l-4 border-emerald-400 rounded-bl-xl" />
                <div className="absolute bottom-0 right-0 w-12 h-12 border-b-4 border-r-4 border-emerald-400 rounded-br-xl" />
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
            <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center mb-4">
              {cameraState === 'unsupported'
                ? <AlertTriangle size={30} className="text-amber-400" />
                : <CameraOff size={30} className="text-red-400" />}
            </div>
            <h2 className="text-white font-bold font-sora text-lg mb-2">Camera scanning unavailable</h2>
            <p className="text-white/70 text-sm leading-relaxed">{cameraError}</p>
          </div>
        )}

        {hasLiveScan && (
          <div className="absolute bottom-4 left-0 right-0 flex flex-col items-center pointer-events-none">
            <div className="flex items-center gap-2 text-white/80 text-sm bg-black/50 px-4 py-2 rounded-full backdrop-blur-sm">
              <ScanLine size={16} className="animate-pulse text-emerald-400" />
              Point camera at the student's gate pass QR code
            </div>
          </div>
        )}
      </div>

      {/* ── Manual Pass ID Input ── */}
      <div className="bg-black/90 backdrop-blur-md border-t border-white/10 px-6 py-6 relative z-20">
        <p className="text-white/50 text-xs font-bold uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <Hash size={12} /> Enter Pass ID Manually
        </p>
        <form onSubmit={handleManualSearch} className="flex gap-2">
          <input
            type="text"
            placeholder="Paste pass ID or pass link..."
            value={manualId}
            onChange={e => setManualId(e.target.value)}
            className="flex-1 bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-white/30 text-sm font-mono focus:outline-none focus:border-emerald-400 focus:bg-white/15 transition-all"
          />
          <button
            type="submit"
            disabled={!manualId.trim() || searching}
            className="w-12 h-12 rounded-xl bg-emerald-500 text-white flex items-center justify-center flex-shrink-0 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-emerald-400 transition-colors"
          >
            {searching
              ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              : <ArrowRight size={20} />
            }
          </button>
        </form>

        {/* Demo passes — quick-tap shortcuts so the guard POV works without a camera */}
        {isDemoUser && (
          <div className="mt-4">
            <p className="text-white/50 text-xs font-bold uppercase tracking-wider mb-2">Demo Passes — Tap To Verify</p>
            <div className="flex flex-wrap gap-2">
              {DEMO_SCAN_PASSES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(`/guard/verify/${item.id}`)}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-xs font-semibold text-white/90 hover:bg-white/20 active:scale-95 transition-all"
                >
                  <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

    </div>
  );
};

export default GuardScannerPage;
