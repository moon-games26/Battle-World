import { useState } from 'react';
import { LogIn, UserPlus, X } from 'lucide-react';

interface AuthModalProps {
  open: boolean;
  defaultUsername: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onLogin: (params: { identifier: string; password: string }) => Promise<boolean>;
  onRegister: (params: { username: string; password: string; email?: string }) => Promise<boolean>;
}

export function AuthModal({
  open,
  defaultUsername,
  busy,
  error,
  onClose,
  onLogin,
  onRegister,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [username, setUsername] = useState(
    defaultUsername.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16)
  );
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    if (mode === 'register') {
      const cleanName = username.trim();
      if (cleanName.length < 3 || cleanName.length > 16 || !/^[a-zA-Z0-9_-]+$/.test(cleanName)) {
        setLocalError('Username must be 3–16 characters (letters, numbers, _ or -).');
        return;
      }
      if (password.length < 6) {
        setLocalError('Password must be at least 6 characters.');
        return;
      }
      const ok = await onRegister({
        username: cleanName,
        password,
        email: email.trim() || undefined,
      });
      if (ok) {
        setPassword('');
        onClose();
      }
    } else {
      if (!identifier.trim() || !password) {
        setLocalError('Enter your username (or email) and password.');
        return;
      }
      const ok = await onLogin({ identifier: identifier.trim(), password });
      if (ok) {
        setPassword('');
        onClose();
      }
    }
  };

  const displayError = localError || error;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/72 flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Battle-World Account"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[94dvh] overflow-y-auto roster-scroll bg-[#0b1120] border-[4px] border-[#0c0b16] comic-shadow-lg rounded-2xl p-3.5 sm:p-4 text-white space-y-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold uppercase text-lg sm:text-xl text-[#facc15] leading-none">
              {mode === 'register' ? 'Create Account' : 'Sign In'}
            </h2>
            <p className="text-[10px] sm:text-[11px] text-slate-300 mt-0.5">
              Save your rank, matches, and friends across any device.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="w-8 h-8 rounded-lg bg-[#1e293b] border-2 border-[#0c0b16] flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-[#020617] border-2 border-[#0c0b16] rounded-lg">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setLocalError('');
            }}
            className={`h-8 rounded font-display font-bold uppercase text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
              mode === 'register' ? 'bg-[#facc15] text-[#0c0b16]' : 'text-slate-300 hover:bg-[#1e293b]'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Register
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setLocalError('');
            }}
            className={`h-8 rounded font-display font-bold uppercase text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
              mode === 'login' ? 'bg-sky-400 text-[#0c0b16]' : 'text-slate-300 hover:bg-[#1e293b]'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            Log In
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2">
          {mode === 'register' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="block text-[10px] font-bold uppercase text-slate-300">
                Username
                <input
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16))}
                  placeholder="AceBrawler"
                  className="mt-1 w-full h-9 px-3 bg-[#020617] border-2 border-[#0c0b16] rounded-lg text-sm text-white focus:outline-none focus:border-[#facc15]"
                />
              </label>
              <label className="block text-[10px] font-bold uppercase text-slate-300">
                Email (optional)
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="player@example.com"
                  className="mt-1 w-full h-9 px-3 bg-[#020617] border-2 border-[#0c0b16] rounded-lg text-sm text-white focus:outline-none focus:border-[#facc15]"
                />
              </label>
            </div>
          ) : (
            <label className="block text-[10px] font-bold uppercase text-slate-300">
              Username or Email
              <input
                type="text"
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="AceBrawler"
                className="mt-1 w-full h-9 px-3 bg-[#020617] border-2 border-[#0c0b16] rounded-lg text-sm text-white focus:outline-none focus:border-sky-400"
              />
            </label>
          )}

          <label className="block text-[10px] font-bold uppercase text-slate-300">
            Password
            <input
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="mt-1 w-full h-9 px-3 bg-[#020617] border-2 border-[#0c0b16] rounded-lg text-sm text-white focus:outline-none focus:border-[#facc15]"
            />
          </label>

          {displayError && (
            <p className="text-xs font-bold text-rose-400">{displayError}</p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full h-10 bg-[#facc15] hover:bg-[#fde047] disabled:opacity-60 text-[#0c0b16] font-display font-bold uppercase text-base border-[3px] border-[#0c0b16] comic-shadow-sm rounded-xl cursor-pointer"
          >
            {busy ? 'Please wait...' : mode === 'register' ? 'Create Account & Save' : 'Log In'}
          </button>
        </form>
      </div>
    </div>
  );
}
