import React from 'react';
import { generateQrDataUrl } from '../utils/exportUtils';
import { Language } from '../types';
import { Leaf } from 'lucide-react';

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAF8] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#DCE6DF] rounded-xl p-8">
            <h2 className="text-xl font-bold text-[#0F2419] mb-2">
              Portal Data Access Notice
            </h2>
            <p className="text-sm text-[#4A6355] mb-4 leading-relaxed">
              A request could not be completed. Please reload or sign in again to refresh your session.
            </p>
            <div className="bg-[#F4F7F5] border border-[#E2EAE4] rounded-lg p-3 mb-6 text-xs font-mono text-[#334B3E] break-all max-h-40 overflow-y-auto">
              {this.state.message}
            </div>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg transition-colors"
            >
              Reload Portal
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const ResilientImage: React.FC<{
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}> = ({ src, alt, className = '', fallbackTitle }) => {
  const [failed, setFailed] = React.useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#EAF3EC] to-[#D6E8DC] text-[#0B3B24] p-6 ${className}`}
      >
        <Leaf className="w-8 h-8 text-[#15803D] mb-2" strokeWidth={1.75} />
        {fallbackTitle && (
          <span className="text-xs font-medium text-center text-[#274636] max-w-[200px]">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const QrCodeDisplay: React.FC<{
  value: string;
  size?: number;
  label?: string;
}> = ({ value, size = 160, label }) => {
  const [dataUrl, setDataUrl] = React.useState<string>('');

  React.useEffect(() => {
    let active = true;
    generateQrDataUrl(value)
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="bg-[#F2F7F4] border border-[#DCE6DF] rounded-lg flex items-center justify-center text-xs text-[#4A6355]"
      >
        Generating QR...
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center gap-2">
      <img
        src={dataUrl}
        alt={label || 'QR Code'}
        width={size}
        height={size}
        className="rounded-lg border border-[#DCE6DF] bg-white p-2"
      />
      {label && <span className="text-xs text-[#4A6355] font-mono">{label}</span>}
    </div>
  );
};

export const LanguageSwitch: React.FC<{
  language: Language;
  onChange: (lang: Language) => void;
  variant?: 'light' | 'dark';
}> = ({ language, onChange, variant = 'light' }) => {
  const containerClass =
    variant === 'dark'
      ? 'inline-flex items-center p-0.5 bg-white/10 rounded-lg border border-white/15'
      : 'inline-flex items-center p-0.5 bg-[#EDF3EF] rounded-lg border border-[#DCE6DF]';

  const getBtnClass = (active: boolean) => {
    if (variant === 'dark') {
      return active
        ? 'px-2.5 py-1 text-xs font-semibold rounded-md bg-white text-[#0B3B24] transition-colors whitespace-nowrap shrink-0'
        : 'px-2.5 py-1 text-xs font-medium rounded-md text-white/80 hover:text-white transition-colors whitespace-nowrap shrink-0';
    }
    return active
      ? 'px-2.5 py-1 text-xs font-semibold rounded-md bg-white text-[#0F2419] shadow-xs transition-colors whitespace-nowrap shrink-0'
      : 'px-2.5 py-1 text-xs font-medium rounded-md text-[#4A6355] hover:text-[#0F2419] transition-colors whitespace-nowrap shrink-0';
  };

  return (
    <div className={containerClass} role="group" aria-label="Language switcher">
      <button type="button" onClick={() => onChange('en')} className={getBtnClass(language === 'en')}>
        EN
      </button>
      <button type="button" onClick={() => onChange('bn')} className={getBtnClass(language === 'bn')}>
        বাংলা
      </button>
    </div>
  );
};

export const StatusLabel: React.FC<{
  status: string;
  tone?: 'green' | 'amber' | 'red' | 'slate';
}> = ({ status, tone }) => {
  const resolvedTone =
    tone ||
    (status.toLowerCase().includes('active') ||
    status.toLowerCase().includes('approved') ||
    status.toLowerCase().includes('confirmed') ||
    status.toLowerCase().includes('verified') ||
    status.toLowerCase().includes('resolved')
      ? 'green'
      : status.toLowerCase().includes('pending') ||
          status.toLowerCase().includes('progress') ||
          status.toLowerCase().includes('waiting') ||
          status.toLowerCase().includes('manual') ||
          status.toLowerCase().includes('requested')
        ? 'amber'
        : status.toLowerCase().includes('rejected') ||
            status.toLowerCase().includes('cancelled') ||
            status.toLowerCase().includes('suspended')
          ? 'red'
          : 'slate');

  const colorMap = {
    green: 'text-[#15803D]',
    amber: 'text-[#B45309]',
    red: 'text-[#B91C1C]',
    slate: 'text-[#4A6355]',
  };

  return (
    <span className={`text-xs font-semibold tracking-tight whitespace-nowrap ${colorMap[resolvedTone]}`}>
      {status}
    </span>
  );
};
