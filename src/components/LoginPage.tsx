import { useState } from 'react';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginPageProps {
  signingIn: boolean;
  errorMessage: string;
  onGoogleLogin: () => void;
}

const APP_ICON_URL = '/assets/aistudio/IMG_20261130_163133_6a5f22b5.png';

export function LoginPage({
  signingIn,
  errorMessage,
  onGoogleLogin,
}: LoginPageProps) {
  const [iconError, setIconError] = useState(false);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-b from-[#E5EBF3] via-[#E2E8F0] to-[#DAE2EE] px-4 py-6">
      <div className="w-full max-w-sm bg-white rounded-3xl border-2 border-slate-300/80 shadow-xl shadow-slate-900/10 p-7 sm:p-8 text-center space-y-6">
        <div className="space-y-4">
          {!iconError && (
            <img
              src={APP_ICON_URL}
              alt="VILLAGE ORDERS .COM"
              referrerPolicy="no-referrer"
              onError={() => setIconError(true)}
              className="w-32 h-32 sm:w-36 sm:h-36 rounded-3xl mx-auto shadow-xl shadow-slate-900/15 bg-white object-contain p-1 border-2 border-white"
            />
          )}
          <div className="inline-block px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#FF0F39] to-[#FF511A] shadow-sm">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              VILLAGE ORDERS .COM
            </h1>
          </div>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={onGoogleLogin}
            disabled={signingIn}
            className="w-full h-12 px-4 rounded-2xl border-2 border-slate-300/90 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold inline-flex items-center justify-center gap-2.5 shadow-sm disabled:opacity-60 active:scale-[0.98] transition"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>{signingIn ? 'Signing in...' : 'Login with Google'}</span>
          </button>

          <PWAInstallButton variant="login" />

          {errorMessage && (
            <p className="text-xs font-medium text-rose-600">{errorMessage}</p>
          )}
        </div>
      </div>
    </div>
  );
}
