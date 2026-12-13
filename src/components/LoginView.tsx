import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, User } from 'lucide-react';
import { encodeSingleCode128 } from '../lib/barcodeEngine';

export interface AuthUser {
  username: string;
  role: 'admin';
}

interface LoginViewProps {
  onAuthenticated: (token: string, user: AuthUser) => void;
}

const SPECIMEN_SERIAL = '7D148230917';

export const LoginView: React.FC<LoginViewProps> = ({ onAuthenticated }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Genuine Code 128 vector barcode specimen for the visual showcase column
  const specimen = useMemo(
    () => encodeSingleCode128(SPECIMEN_SERIAL, 0, 'CODE128'),
    []
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError('Please enter both admin username and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: trimmedUser,
          password,
        }),
      });

      const data = (await response.json()) as {
        authenticated?: boolean;
        token?: string;
        user?: AuthUser;
        error?: string;
      };

      if (!response.ok || !data.authenticated || !data.token || !data.user) {
        setError(data.error ?? 'Invalid admin username or password.');
        setIsSubmitting(false);
        return;
      }

      onAuthenticated(data.token, data.user);
    } catch {
      setError('Unable to reach authentication service. Please try again.');
      setIsSubmitting(false);
    }
  };

  // Vector layout coordinates for the specimen barcode inside its clean label card
  const moduleWidth = 1.95;
  const barsWidth = specimen.totalModules * moduleWidth;
  const quietZone = 10 * moduleWidth;
  const svgWidth = barsWidth + quietZone * 2;
  const barHeight = 86;
  const svgHeight = barHeight + 34;

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50 text-slate-900">
      {/* Left Editorial & Industrial Print Showcase Column */}
      <section className="hidden lg:flex lg:col-span-6 xl:col-span-7 bg-[#0B1220] text-slate-100 flex-col justify-between p-12 xl:p-16 relative overflow-hidden">
        {/* Subtle technical grid hairlines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />

        {/* Brand Mark */}
        <div className="relative z-10 flex items-center gap-3">
          <svg
            width="26"
            height="22"
            viewBox="0 0 22 18"
            fill="none"
            aria-hidden="true"
          >
            <rect x="0" y="1" width="2.5" height="16" fill="#FFFFFF" />
            <rect x="4" y="1" width="1.2" height="16" fill="#FFFFFF" />
            <rect x="6.8" y="1" width="3" height="16" fill="#3B82F6" />
            <rect x="11.3" y="1" width="1.5" height="16" fill="#FFFFFF" />
            <rect x="14.3" y="1" width="2.2" height="16" fill="#FFFFFF" />
            <rect x="18" y="1" width="1.2" height="16" fill="#FFFFFF" />
            <rect x="20.4" y="1" width="1.6" height="16" fill="#FFFFFF" />
          </svg>
          <span className="font-display text-lg font-extrabold tracking-tight text-white">
            BARCODE STUDIO
          </span>
        </div>

        {/* Center Headline & Authentic Vector Label Specimen */}
        <div className="relative z-10 max-w-xl space-y-10 my-auto py-8">
          <div className="space-y-4">
            <h1 className="font-display text-4xl xl:text-[42px] font-bold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
              Precision Code 128 sheets, engineered for print.
            </h1>
            <p className="text-[15px] text-slate-300 leading-relaxed max-w-lg">
              Generate verified sequential serial batches with millimeter-exact A4 grid layouts, pure vector PDF export, and zero bar distortion.
            </p>
          </div>

          {/* Crisp White Print Label Specimen Card */}
          <div className="bg-white rounded-xl p-6 sm:p-8 shadow-2xl border border-slate-200/10 max-w-md">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 pb-4 mb-5 border-b border-slate-100">
              <span>ISO/IEC 15417 · CODE 128</span>
              <span>A4 · 4×9 SHEET</span>
            </div>

            <div className="flex justify-center">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full max-w-[320px] h-auto block"
                role="img"
                aria-label={`Code 128 specimen barcode for ${SPECIMEN_SERIAL}`}
              >
                <rect x={0} y={0} width={svgWidth} height={svgHeight} fill="#ffffff" />
                {specimen.bars.map((run, idx) => (
                  <rect
                    key={idx}
                    x={quietZone + run.start * moduleWidth}
                    y={4}
                    width={run.width * moduleWidth}
                    height={barHeight}
                    fill="#000000"
                    shapeRendering="crispEdges"
                  />
                ))}
                <text
                  x={svgWidth / 2}
                  y={barHeight + 25}
                  textAnchor="middle"
                  fill="#000000"
                  fontFamily="'Helvetica Neue', Helvetica, Arial, sans-serif"
                  fontSize="21"
                  fontWeight="700"
                  fontStyle="italic"
                  letterSpacing="0.03em"
                >
                  {SPECIMEN_SERIAL}
                </text>
              </svg>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums text-slate-600">
              <div>
                <div className="text-slate-400">Quiet Zone</div>
                <div className="font-semibold text-slate-900 mt-0.5">10X ISO</div>
              </div>
              <div>
                <div className="text-slate-400">Output</div>
                <div className="font-semibold text-slate-900 mt-0.5">Vector PDF</div>
              </div>
              <div>
                <div className="text-slate-400">Checksum</div>
                <div className="font-semibold text-slate-900 mt-0.5">Mod-103</div>
              </div>
            </div>
          </div>
        </div>

        {/* Left Column Footer Attribution */}
        <div className="relative z-10 flex items-center gap-2.5 text-xs text-slate-400">
          <span>
            Developed by <strong className="font-semibold text-slate-200">Somnath</strong>
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <a
            href="https://www.linkedin.com/in/somnath-singh-zeno2006/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-400 hover:text-blue-300 hover:underline transition-colors"
          >
            LinkedIn
          </a>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <a
            href="https://somnath.zeno"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-mono text-slate-400 hover:text-slate-200 hover:underline transition-colors"
          >
            somnath.zeno
          </a>
        </div>
      </section>

      {/* Right Sign-In Column */}
      <main className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between p-6 sm:p-10 lg:p-12 bg-slate-50">
        {/* Mobile Brand Header */}
        <div className="flex lg:hidden items-center gap-2.5 pt-2">
          <svg
            width="22"
            height="18"
            viewBox="0 0 22 18"
            fill="none"
            aria-hidden="true"
          >
            <rect x="0" y="1" width="2.5" height="16" fill="#0F172A" />
            <rect x="4" y="1" width="1.2" height="16" fill="#0F172A" />
            <rect x="6.8" y="1" width="3" height="16" fill="#1D4ED8" />
            <rect x="11.3" y="1" width="1.5" height="16" fill="#0F172A" />
            <rect x="14.3" y="1" width="2.2" height="16" fill="#0F172A" />
            <rect x="18" y="1" width="1.2" height="16" fill="#0F172A" />
            <rect x="20.4" y="1" width="1.6" height="16" fill="#0F172A" />
          </svg>
          <span className="font-display text-base font-extrabold tracking-tight text-slate-900">
            BARCODE STUDIO
          </span>
        </div>

        {/* Centered Admin Sign-In Card */}
        <div className="w-full max-w-[420px] mx-auto my-auto py-8">
          <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-9 shadow-xs space-y-7">
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                Admin Sign In
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Enter your administrator credentials to access the Code 128 sheet generator.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Admin Username
                </label>
                <div className="relative">
                  <User
                    aria-hidden="true"
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Enter admin ID"
                    autoComplete="username"
                    autoFocus
                    spellCheck={false}
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock
                    aria-hidden="true"
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Enter password"
                    autoComplete="current-password"
                    className="w-full pl-10 pr-11 py-2.5 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 transition-colors rounded cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              >
                <span>{isSubmitting ? 'Verifying...' : 'Sign In to Studio'}</span>
                {!isSubmitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 text-xs text-slate-500">
              Protected administrator workspace · Case-insensitive admin ID supported.
            </div>
          </div>
        </div>

        {/* Bottom Attribution on Mobile / Small Screens */}
        <footer className="flex lg:hidden flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-slate-500 pb-2">
          <span>
            Developed by <strong className="font-semibold text-slate-900">Somnath</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <a
            href="https://www.linkedin.com/in/somnath-singh-zeno2006/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-blue-700 hover:underline"
          >
            LinkedIn
          </a>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <a
            href="https://somnath.zeno"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-mono text-slate-500 hover:text-blue-700 hover:underline"
          >
            somnath.zeno
          </a>
        </footer>
        <div className="hidden lg:block text-right text-xs text-slate-400">
          Barcode Studio · Professional Code 128 Barcode Generator
        </div>
      </main>
    </div>
  );
};
