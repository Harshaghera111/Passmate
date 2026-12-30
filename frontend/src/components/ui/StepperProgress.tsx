import React from 'react';
import { Check, Circle } from 'lucide-react';

interface Step { label: string; sublabel?: string; }

interface StepperProgressProps {
  steps: Step[];
  current: number;
  variant?: 'horizontal' | 'vertical';
  timestamps?: (string | null)[];
}

const StepperProgress: React.FC<StepperProgressProps> = ({ steps, current, variant = 'horizontal', timestamps }) => {
  if (variant === 'horizontal') {
    return (
      <div className="flex items-center w-full">
        {steps.map((step, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <React.Fragment key={i}>
              <div className="flex flex-col items-center gap-2 flex-shrink-0">
                <div className={[
                  'w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold transition-all duration-300',
                  done
                    ? 'bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-[0_8px_18px_-8px_rgba(16,185,129,0.8)]'
                    : active
                      ? 'bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white ring-4 ring-brand-100 shadow-[0_8px_18px_-8px_rgba(99,102,241,0.85)]'
                      : 'bg-white text-text-muted border-2 border-border',
                ].join(' ')}>
                  {done ? <Check size={15} strokeWidth={3} /> : <span>{i + 1}</span>}
                </div>
                <span className={`text-[11.5px] font-bold whitespace-nowrap ${active ? 'text-brand-700' : done ? 'text-emerald-600' : 'text-text-muted'}`}>
                  {step.label}
                </span>
              </div>
              {i < steps.length - 1 && (
                <div className={`flex-1 h-[3px] mx-2.5 mb-5 rounded-full transition-all duration-500 overflow-hidden relative ${i < current ? 'bg-gradient-to-r from-emerald-400 to-teal-500' : 'bg-border'}`}>
                  {i === current && <span className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-gradient-to-r from-indigo-500 to-fuchsia-500 animate-pulse" />}
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    );
  }

  // Vertical timeline
  return (
    <div className="flex flex-col gap-0">
      {steps.map((step, i) => {
        const done = i < current;
        const active = i === current;
        const pending = i > current;
        return (
          <div key={i} className="flex gap-4">
            <div className="flex flex-col items-center">
              <div className={[
                'w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-300',
                done ? 'bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-[0_8px_18px_-8px_rgba(16,185,129,0.8)]' :
                active ? 'bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white ring-4 ring-brand-100 shadow-[0_8px_18px_-8px_rgba(99,102,241,0.85)]' :
                'bg-white border-2 border-border text-text-muted',
              ].join(' ')}>
                {done ? <Check size={17} strokeWidth={3} /> : active ? <Circle size={10} fill="currentColor" /> : <Circle size={10} />}
              </div>
              {i < steps.length - 1 && (
                <div className={`w-[3px] flex-1 min-h-[36px] my-1.5 rounded-full ${done ? 'bg-gradient-to-b from-emerald-400 to-teal-500' : 'bg-border'}`} />
              )}
            </div>
            <div className="pb-7 pt-2 flex-1 min-w-0">
              <p className={`text-sm font-bold ${done ? 'text-emerald-600' : active ? 'text-text-primary' : 'text-text-muted'}`}>
                {step.label}
                {active && <span className="ml-2 inline-block w-2 h-2 bg-brand-500 rounded-full animate-pulse" />}
              </p>
              {step.sublabel && (
                <p className="text-xs text-text-muted mt-0.5">{step.sublabel}</p>
              )}
              {timestamps?.[i] && (
                <p className="text-[11px] text-text-muted mt-1.5 font-mono bg-bg-muted/60 rounded-lg px-2 py-0.5 inline-block">{timestamps[i]}</p>
              )}
              {pending && !timestamps?.[i] && (
                <p className="text-xs text-text-muted mt-1">Pending...</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default StepperProgress;
