'use client';
import NextImage from 'next/image';

import Link from 'next/link';
import { Eye, EyeOff, Loader2, ArrowLeft, Mail, CheckCircle2, AlertCircle } from 'lucide-react';

import { useAuthScreen } from './useAuthScreen';
export default function AuthScreen() {
  const {
    step,
    setStep,
    email,
    setEmail,
    password,
    setPassword,
    name,
    setName,
    username,
    setUsername,
    showPassword,
    setShowPassword,
    isLoading,
    googleLoading,
    error,
    setError,
    isSignUp,
    setIsSignUp,
    handleGoogleSignIn,
    handleEmailSubmit,
    handleSignupSubmit,
    handleGuestContinue,
    handlePasswordSubmit,
    handleForgotPassword,
    handleResendConfirmation,
    isDark,
    fg,
    cardBg,
    cardBorder,
    inputBorder,
    inputBg,
    accentText,
    btnPrimaryBg,
    btnPrimaryFg,
    dividerColor,
    socialBg,
    socialBorder,
    mutedFg,
    accentSoft,
    rootStyle,
    inputClass,
    guestBorder,
    guestText,
    brandPanelBg,
  } = useAuthScreen();
  return (
    <div
      className="min-h-screen w-full flex items-center justify-center relative font-sans p-4 sm:p-8"
      style={rootStyle}
    >
      <style>{`
        button { cursor: pointer; }
        button:disabled { cursor: default; }
        .auth-link { color: var(--accent-text); }
        .auth-link:hover { color: var(--accent-bright); }
        .auth-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
        .auth-muted { color: var(--muted); }
        .auth-muted:hover { color: var(--accent-text); }
        .auth-btn { transition: transform .18s ease, box-shadow .18s ease, background-color .18s ease, border-color .18s ease; }
        .auth-btn:hover { transform: translateY(-1px); box-shadow: 0 8px 24px -8px rgba(31,81,255,0.35); }
        .auth-btn:active { transform: translateY(0); }
        .auth-social:hover { border-color: var(--accent); }
        @media (prefers-reduced-motion: reduce){ *,*::before,*::after { animation:none !important; transition:none !important } }
      `}</style>

      <div className="relative grid w-full max-w-[1220px] min-h-[660px] md:min-h-[calc(100dvh_-_64px)] grid-cols-1 overflow-hidden rounded-[26px] bg-white shadow-2xl md:grid-cols-[1.08fr_.92fr]">
        {/* ── Brand panel ── */}
        <aside className="relative flex min-h-[330px] flex-col justify-between overflow-hidden p-6 sm:p-9 md:min-h-0 md:p-10 lg:p-12">
          <div className="absolute inset-0" style={{ background: brandPanelBg }} />
          {/* decorative glows */}
          <div
            className="absolute -top-24 -right-24 w-96 h-96 rounded-full opacity-30 blur-3xl"
            style={{ background: isDark ? 'rgba(31,81,255,0.35)' : 'rgba(255,255,255,0.18)' }}
          />
          <div
            className="absolute bottom-0 -left-24 w-128 h-128 rounded-full opacity-25 blur-3xl"
            style={{ background: isDark ? 'rgba(138,162,255,0.18)' : 'rgba(255,255,255,0.12)' }}
          />

          <div className="relative z-10">
            <Link
              href="/"
              className="inline-flex items-center gap-3 group"
              aria-label="e-Mate AI home"
            >
              <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl border border-white/25 bg-white/15 backdrop-blur shadow-lg transition-transform group-hover:scale-105">
                <NextImage
                  unoptimized
                  width={64}
                  height={64}
                  src="/asset/images/e.svg"
                  alt="e-Mate AI Logo"
                  className="h-full w-full object-contain"
                />
              </div>
              <span className="text-sm font-bold uppercase tracking-[0.3em] text-white">
                e-Mate AI
              </span>
            </Link>
          </div>

          <div className="relative z-10 space-y-8">
            <div className="mb-4 inline-flex w-fit items-center rounded-full border border-white/20 bg-white/15 px-3 py-1 text-[11px] font-medium text-white/95 backdrop-blur">
              Join e-Mate to build ✨
            </div>
            <h1 className="text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">
              Start your Journey
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-white/80">
              Follow these simple steps to set up your account.
            </p>

            <div className="mt-7 grid grid-cols-3 gap-3">
              {[
                ['1', 'Register your account'],
                ['2', 'Set up your profile'],
                ['3', 'Start learning'],
              ].map(([number, label], index) => (
                <div
                  key={number}
                  className={`flex min-h-[98px] flex-col rounded-2xl border p-3 text-white backdrop-blur-md sm:min-h-[112px] sm:p-4 ${index === 0 ? 'border-white bg-white text-slate-900' : 'border-white/15 bg-white/20'}`}
                >
                  <span
                    className={`mb-auto flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ${index === 0 ? 'bg-[#2448d8] text-white' : 'border border-white/40 text-white'}`}
                  >
                    {number}
                  </span>
                  <span
                    className={`mt-3 text-[10px] leading-snug sm:text-xs ${index === 0 ? 'font-medium text-slate-900' : 'text-white/85'}`}
                  >
                    {label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <p className="relative z-10 text-white/50 text-xs">
            © {new Date().getFullYear()} e-Mate AI
          </p>
        </aside>

        {/* ── Form side (right, or full on mobile) ── */}
        <main className="relative flex min-w-0 flex-col items-center justify-center px-6 py-8 sm:px-10 md:px-12 lg:px-16">
          {/* Background glow */}
          <div className="absolute inset-0 pointer-events-none hidden overflow-hidden">
            <div
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] opacity-10 blur-[120px] rounded-full"
              style={{ background: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.04)' }}
            />
          </div>

          {/* Card */}
          <div
            className="relative z-10 my-auto w-full max-w-[440px] p-1 transition-all sm:p-2"
            style={{
              background: cardBg,
            }}
          >
            {/* ── Confirm screen ── */}
            {step === 'confirm' ? (
              <div className="space-y-6 text-center py-4">
                <div
                  className="w-16 h-16 rounded-full flex items-center justify-center mx-auto"
                  style={{ background: accentSoft }}
                >
                  <CheckCircle2 size={32} style={{ color: accentText }} />
                </div>
                <div className="space-y-2">
                  <h1
                    className="text-xl sm:text-2xl font-bold tracking-tight"
                    style={{ color: fg }}
                  >
                    Check your email
                  </h1>
                  <p className="text-sm leading-relaxed px-4" style={{ color: mutedFg }}>
                    We sent a confirmation link to{' '}
                    <span className="font-medium" style={{ color: fg }}>
                      {email}
                    </span>
                    . Click the link to activate your account.
                  </p>
                </div>
                <div
                  className="flex items-center gap-3 px-4 py-3 rounded-xl border"
                  style={{
                    background: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)',
                    borderColor: cardBorder,
                  }}
                >
                  <Mail size={16} style={{ color: mutedFg }} className="shrink-0" />
                  <p className="text-xs" style={{ color: mutedFg }}>
                    Didn&apos;t receive it? Check spam or{' '}
                    <button
                      onClick={handleResendConfirmation}
                      className="hover:underline font-medium auth-link"
                    >
                      resend
                    </button>
                  </p>
                </div>
                <button
                  onClick={() => {
                    setStep('email');
                    setIsSignUp(false);
                    setError(null);
                  }}
                  className="text-sm transition auth-muted"
                >
                  ← Back to sign in
                </button>
              </div>
            ) : step === 'email' ? (
              /* ── Email step ── */
              <div className="space-y-6">
                <div className="text-center space-y-2">
                  <h1
                    className="text-xl sm:text-2xl font-bold tracking-tight"
                    style={{ color: fg }}
                  >
                    {isSignUp ? 'Join Us' : 'Welcome Back'}
                  </h1>
                  <p className="text-xs sm:text-sm leading-normal px-2" style={{ color: mutedFg }}>
                    {isSignUp ? 'Create your e-Mate account' : 'Continue your learning journey'}
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="px-4 py-3 rounded-xl text-xs text-red-700 dark:text-red-400 border border-red-500/20 bg-red-500/5"
                  >
                    {error}
                  </div>
                )}

                {isSignUp ? (
                  <>
                    <form onSubmit={handleSignupSubmit} className="space-y-3" noValidate>
                      <div>
                        <label
                          className="mb-1 block text-[11px] font-medium text-zinc-700"
                          htmlFor="auth-signup-email"
                        >
                          Email address
                        </label>
                        <input
                          id="auth-signup-email"
                          name="email"
                          type="email"
                          value={email}
                          autoComplete="email"
                          placeholder="you@university.edu"
                          onChange={(e) => {
                            setEmail(e.target.value);
                            setError(null);
                          }}
                          className={inputClass}
                          style={{ borderColor: inputBorder, color: fg, backgroundColor: inputBg }}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label
                            className="mb-1 block text-[11px] font-medium text-zinc-700"
                            htmlFor="auth-signup-name"
                          >
                            Full name
                          </label>
                          <input
                            id="auth-signup-name"
                            name="name"
                            type="text"
                            value={name}
                            autoComplete="name"
                            placeholder="Your full name"
                            onChange={(e) => {
                              setName(e.target.value);
                              setError(null);
                            }}
                            className={inputClass}
                            style={{
                              borderColor: inputBorder,
                              color: fg,
                              backgroundColor: inputBg,
                            }}
                          />
                        </div>
                        <div>
                          <label
                            className="mb-1 block text-[11px] font-medium text-zinc-700"
                            htmlFor="auth-signup-username"
                          >
                            Username
                          </label>
                          <input
                            id="auth-signup-username"
                            name="username"
                            type="text"
                            value={username}
                            autoComplete="username"
                            placeholder="Choose a username"
                            onChange={(e) => {
                              setUsername(e.target.value);
                              setError(null);
                            }}
                            className={inputClass}
                            style={{
                              borderColor: inputBorder,
                              color: fg,
                              backgroundColor: inputBg,
                            }}
                          />
                        </div>
                      </div>
                      <div>
                        <label
                          className="mb-1 block text-[11px] font-medium text-zinc-700"
                          htmlFor="auth-signup-password"
                        >
                          Password
                        </label>
                        <div className="relative">
                          <input
                            id="auth-signup-password"
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            autoComplete="new-password"
                            placeholder="At least 6 characters"
                            onChange={(e) => {
                              setPassword(e.target.value);
                              setError(null);
                            }}
                            className={`${inputClass} pr-12`}
                            style={{
                              borderColor: error ? '#ef4444' : inputBorder,
                              color: fg,
                              backgroundColor: inputBg,
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-500 cursor-pointer"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={isLoading}
                        className="auth-btn flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                        style={{ background: btnPrimaryBg }}
                      >
                        {isLoading ? (
                          <>
                            <Loader2 size={16} className="animate-spin" /> Creating account...
                          </>
                        ) : (
                          'Continue'
                        )}
                      </button>
                    </form>

                    <p className="text-center text-xs text-zinc-600">
                      Already have an account?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setIsSignUp(false);
                          setError(null);
                        }}
                        className="font-semibold text-[#2448d8] hover:underline"
                      >
                        Login
                      </button>
                    </p>
                    <div className="flex items-center gap-3">
                      <div className="h-px flex-1 bg-zinc-200" />
                      <span className="text-[10px] text-zinc-500">Or</span>
                      <div className="h-px flex-1 bg-zinc-200" />
                    </div>
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={googleLoading}
                      className="auth-social flex h-11 w-full items-center justify-center gap-2 rounded-xl border text-sm font-medium disabled:opacity-50"
                      style={{ background: socialBg, borderColor: socialBorder, color: fg }}
                    >
                      {googleLoading ? (
                        <Loader2 size={17} className="animate-spin" />
                      ) : (
                        <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            fill="#4285F4"
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                          />
                        </svg>
                      )}
                      Sign up with Google
                    </button>
                    <p className="text-center text-[10px] leading-relaxed text-zinc-500">
                      By signing up, you agree to our{' '}
                      <a href="/privacy" className="auth-link underline">
                        Privacy Policy
                      </a>{' '}
                      and{' '}
                      <a href="/terms" className="auth-link underline">
                        Terms of Service
                      </a>
                      .
                    </p>
                  </>
                ) : (
                  <>
                    {/* Google */}
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={googleLoading}
                      className="w-full h-12 flex items-center justify-center gap-3 border rounded-full text-sm font-semibold transition-all disabled:opacity-50 auth-social focus-visible:outline-2 focus-visible:outline focus-visible:outline-offset-2"
                      style={{ background: socialBg, borderColor: socialBorder, color: fg }}
                    >
                      {googleLoading ? (
                        <Loader2 size={18} className="animate-spin" />
                      ) : (
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                          focusable="false"
                        >
                          <path
                            fill="#4285F4"
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                          />
                        </svg>
                      )}
                      Continue with Google
                    </button>

                    {/* Divider */}
                    <div className="flex items-center gap-4">
                      <div className="flex-1 h-px" style={{ background: dividerColor }} />
                      <span
                        className="text-[10px] font-bold tracking-wider"
                        style={{ color: mutedFg }}
                      >
                        OR
                      </span>
                      <div className="flex-1 h-px" style={{ background: dividerColor }} />
                    </div>

                    {/* Guest */}
                    <button
                      type="button"
                      onClick={handleGuestContinue}
                      className="w-full h-11 border rounded-full text-sm font-medium transition-all auth-social focus-visible:outline-2 focus-visible:outline focus-visible:outline-offset-2"
                      style={{ borderColor: guestBorder, color: guestText }}
                    >
                      Continue as Guest
                    </button>

                    {/* Email form */}
                    <form onSubmit={handleEmailSubmit} className="space-y-3" noValidate>
                      <div>
                        <label
                          className="block text-xs font-medium mb-1.5"
                          style={{ color: mutedFg }}
                          htmlFor="auth-email"
                        >
                          Email address
                        </label>
                        <input
                          id="auth-email"
                          name="email"
                          type="email"
                          placeholder="you@university.edu"
                          value={email}
                          autoComplete="email"
                          aria-invalid={!!error}
                          aria-describedby={error ? 'auth-email-error' : undefined}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (error) setError(null);
                          }}
                          className={`${inputClass} ${error ? '!border-red-500 !ring-red-500/20' : ''}`}
                          style={{
                            borderColor: error ? '#ef4444' : inputBorder,
                            color: fg,
                            backgroundColor: inputBg,
                          }}
                        />

                        {error && (
                          <p
                            id="auth-email-error"
                            className="text-xs text-red-500 dark:text-red-400 mt-1.5 flex items-center gap-1 font-medium animate-in fade-in duration-150"
                          >
                            <AlertCircle size={13} className="shrink-0" />
                            <span>{error}</span>
                          </p>
                        )}
                      </div>
                      <button
                        type="submit"
                        className="w-full h-12 text-sm font-semibold rounded-full transition-all flex items-center justify-center auth-btn focus-visible:outline-2 focus-visible:outline focus-visible:outline-offset-2"
                        style={{ background: btnPrimaryBg, color: btnPrimaryFg }}
                      >
                        Continue with email
                      </button>
                    </form>
                  </>
                )}

                {!isSignUp && (
                  <p className="text-center text-xs" style={{ color: mutedFg }}>
                    Don&apos;t have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setIsSignUp(true);
                        setError(null);
                      }}
                      className="font-semibold text-[#2448d8] hover:underline"
                    >
                      Sign up
                    </button>
                  </p>
                )}
              </div>
            ) : (
              /* ── Password step ── */
              <div className="space-y-6">
                <div className="text-center space-y-2">
                  <button
                    onClick={() => {
                      setStep('email');
                      setError(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold mb-2 transition auth-muted focus-visible:outline-2 focus-visible:outline focus-visible:outline-offset-2"
                  >
                    <ArrowLeft size={14} /> Back
                  </button>
                  <h1
                    className="text-xl sm:text-2xl font-bold tracking-tight"
                    style={{ color: fg }}
                  >
                    {isSignUp ? 'Create your account' : 'Welcome back'}
                  </h1>
                  <p className="text-xs truncate px-4" style={{ color: mutedFg }}>
                    {email}
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="px-4 py-3 rounded-xl text-xs text-red-700 dark:text-red-400 border border-red-500/20 bg-red-500/5"
                  >
                    {error}
                  </div>
                )}

                <form onSubmit={handlePasswordSubmit} className="space-y-3" noValidate>
                  {isSignUp && (
                    <div>
                      <label
                        className="block text-xs font-medium mb-1.5"
                        style={{ color: mutedFg }}
                        htmlFor="auth-name"
                      >
                        Full name (optional)
                      </label>
                      <input
                        id="auth-name"
                        name="name"
                        type="text"
                        placeholder="Your name"
                        value={name}
                        autoComplete="name"
                        onChange={(e) => setName(e.target.value)}
                        className={inputClass}
                        style={{ borderColor: inputBorder, color: fg, backgroundColor: inputBg }}
                      />
                    </div>
                  )}
                  <div>
                    <label
                      className="block text-xs font-medium mb-1.5"
                      style={{ color: mutedFg }}
                      htmlFor="auth-password"
                    >
                      {isSignUp ? 'Password' : 'Current password'}
                    </label>
                    <div className="relative">
                      <input
                        id="auth-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder={isSignUp ? 'Min 6 characters' : 'Enter your password'}
                        value={password}
                        autoComplete={isSignUp ? 'new-password' : 'current-password'}
                        aria-invalid={!!error}
                        aria-describedby={error ? 'auth-password-error' : undefined}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (error) setError(null);
                        }}
                        className={`${inputClass} pr-12 ${error ? '!border-red-500 !ring-red-500/20' : ''}`}
                        style={{
                          borderColor: error ? '#ef4444' : inputBorder,
                          color: fg,
                          backgroundColor: inputBg,
                        }}
                      />

                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 p-1 rounded transition focus-visible:outline-2 focus-visible:outline focus-visible:outline-offset-2"
                        style={{ color: mutedFg }}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                    {error && (
                      <p
                        id="auth-password-error"
                        className="text-xs text-red-500 dark:text-red-400 mt-1.5 flex items-center gap-1 font-medium animate-in fade-in duration-150"
                      >
                        <AlertCircle size={13} className="shrink-0" />
                        <span>{error}</span>
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-12 text-sm font-semibold rounded-full transition-all flex items-center justify-center gap-2 disabled:opacity-60 auth-btn focus-visible:outline-2 focus-visible:outline focus-visible:outline-offset-2"
                    style={{ background: btnPrimaryBg, color: btnPrimaryFg }}
                  >
                    {isLoading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />{' '}
                        {isSignUp ? 'Creating account...' : 'Signing in...'}
                      </>
                    ) : isSignUp ? (
                      'Create Account'
                    ) : (
                      'Sign In'
                    )}
                  </button>
                </form>

                <p className="text-center text-xs" style={{ color: mutedFg }}>
                  {isSignUp ? (
                    <>
                      Already have an account?{' '}
                      <a
                        href="#"
                        onClick={(e) => {
                          e.preventDefault();
                          setIsSignUp(false);
                          setError(null);
                        }}
                        className="hover:underline font-semibold auth-link"
                      >
                        Sign in
                      </a>
                    </>
                  ) : (
                    <>
                      Don&apos;t have an account?{' '}
                      <a
                        href="#"
                        onClick={(e) => {
                          e.preventDefault();
                          setIsSignUp(true);
                          setError(null);
                        }}
                        className="hover:underline font-semibold auth-link"
                      >
                        Sign up
                      </a>
                    </>
                  )}
                </p>

                {!isSignUp && (
                  <button
                    onClick={handleForgotPassword}
                    className="block mx-auto text-xs transition auth-muted focus-visible:outline-2 focus-visible:outline focus-visible:outline-offset-2"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
            )}
          </div>

          {!isSignUp && step !== 'confirm' && (
            <div
              className="w-full max-w-md text-center text-[10px] sm:text-[11px] leading-normal px-4 z-10 mt-6"
              style={{ color: mutedFg }}
            >
              By continuing you agree to our{' '}
              <a href="/terms" className="underline cursor-pointer hover:text-current">
                Terms of Service
              </a>{' '}
              and{' '}
              <a href="/privacy" className="underline cursor-pointer hover:text-current">
                Privacy Policy
              </a>
              . Chats may be reviewed to improve our models.{' '}
              <Link href="/#faq" className="underline cursor-pointer hover:text-current">
                Learn more
              </Link>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
