import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Shield, Download, Share2 } from 'lucide-react';

interface QRDisplayProps {
  value: string;
  passId: string;
  studentName: string;
  usn: string;
  validUntil: string;
  size?: number;
  showActions?: boolean;
}

const QRDisplay: React.FC<QRDisplayProps> = ({
  value, passId, studentName, usn, validUntil, size = 200, showActions = true,
}) => {
  return (
    <div className="flex flex-col items-center gap-4">
      {/* QR Card with gradient frame */}
      <div className="relative rounded-[30px] p-[2px] bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 shadow-[0_30px_60px_-22px_rgba(99,102,241,0.65)]">
        <div className="relative bg-white rounded-[28px] p-5 w-fit overflow-hidden">
          <div className="qr-shimmer rounded-2xl overflow-hidden relative">
            <QRCodeSVG
              value={value}
              size={size}
              level="H"
              includeMargin
              fgColor="#14112B"
              bgColor="#FFFFFF"
            />
          </div>
          {/* Scan corners overlay */}
          <div className="absolute inset-3 pointer-events-none">
            <div className="absolute top-0 left-0 w-6 h-6 border-t-[3px] border-l-[3px] border-brand-500 scanner-corner rounded-tl-xl" />
            <div className="absolute top-0 right-0 w-6 h-6 border-t-[3px] border-r-[3px] border-brand-500 scanner-corner rounded-tr-xl" />
            <div className="absolute bottom-0 left-0 w-6 h-6 border-b-[3px] border-l-[3px] border-brand-500 scanner-corner rounded-bl-xl" />
            <div className="absolute bottom-0 right-0 w-6 h-6 border-b-[3px] border-r-[3px] border-brand-500 scanner-corner rounded-br-xl" />
          </div>
        </div>
      </div>

      {/* Pass info */}
      <div className="text-center space-y-1">
        <p className="font-extrabold text-lg font-sora text-text-primary tracking-tight">{studentName}</p>
        <p className="font-mono text-sm text-text-secondary">{usn}</p>
        <p className="font-mono text-[11px] text-text-muted bg-bg-muted/80 px-3 py-1 rounded-full inline-block">
          {passId}
        </p>
      </div>

      {/* Valid until */}
      <div className="flex items-center gap-2.5 bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200/80 rounded-2xl px-4 py-2.5 shadow-[0_8px_20px_-12px_rgba(16,185,129,0.6)]">
        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white flex items-center justify-center shadow-sm">
          <Shield size={15} className="flex-shrink-0" />
        </span>
        <div className="text-left">
          <p className="text-[10px] uppercase tracking-[0.12em] text-emerald-700 font-extrabold">Valid Until</p>
          <p className="text-xs text-emerald-700 font-semibold">{validUntil}</p>
        </div>
      </div>

      {/* Warning */}
      <p className="text-xs text-text-muted text-center max-w-[230px] leading-relaxed">
        ⚠️ This QR is valid <strong className="text-text-secondary">only once</strong>. Do not share with others.
      </p>

      {/* Actions */}
      {showActions && (
        <div className="flex gap-3 w-full">
          <button className="btn btn-secondary flex-1 text-sm">
            <Download size={15} /> Download
          </button>
          <button className="btn btn-secondary flex-1 text-sm">
            <Share2 size={15} /> Share
          </button>
        </div>
      )}
    </div>
  );
};

export default QRDisplay;
