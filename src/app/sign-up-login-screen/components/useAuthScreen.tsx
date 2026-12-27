'use client';

import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { clearGuestModeEnabled, setGuestModeEnabled } from '@/lib/guest-mode';
import { applyTheme } from '@/lib/theme';

export function useAuthScreen() {
  const [step, setStep] = useState<'email' | 'password' | 'confirm'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSignUp, setIsSignUp] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  useEffect(() => {
    const updateTheme = () => {
      try {
        const savedTheme = localStorage?.getItem('nk-theme') as 'light' | 'dark' | null;
        const t = savedTheme || 'light';
        setTheme(t);
        applyTheme(t);
      } catch {
        // Safari Private Browsing
      }
    };

    updateTheme();
    window.addEventListener('storage', updateTheme);
    return () => window.removeEventListener('storage', updateTheme);
  }, []);

  const getRedirectUrl = () => {
    // Current window origin first to keep OAuth callback on the exact active domain for Safari
    const base =
      (typeof window !== 'undefined' && window.location.origin) ||
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      'https://emate.live';
    return `${base}/auth/callback?next=/ai-topper-chat`;
  };

  // Reload through middleware so it can read the auth cookies written by Supabase.
  // Delay slightly (150ms) to ensure WebKit/Safari cookie engine commits document.cookie before HTTP navigation.
  const redirectToWorkspace = () => {
    setTimeout(() => {
      window.location.replace('/ai-topper-chat');
    }, 150);
  };

  /* ── Google OAuth ── */
  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: getRedirectUrl(),
          queryParams: {
            access_type: 'offline',
            prompt: 'consent',
          },
        },
      });
      if (error) {
        setError(error.message);
        setGoogleLoading(false);
        return;
      }
      if (data?.url) {
        window.location.assign(data.url);
      }
    } catch (err) {
      setError(err?.message || 'Google sign-in failed');
      setGoogleLoading(false);
    }
  };

  /* ── Email step ── */
  const handleEmailSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const formEmail = (formData.get('email') as string) || email;
    const trimmed = formEmail.trim();
    if (!trimmed) {
      setError('Email address is required');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) {
      setError('Please enter a valid email address');
      return;
    }
    setError(null);
    setEmail(trimmed);
    setStep('password');
  };

  const handleSignupSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Read directly from FormData to capture Safari AutoFill values that don't trigger React onChange
    const form = e.currentTarget;
    const formData = new FormData(form);
    const formEmail = (formData.get('email') as string) || email;
    const formName = (formData.get('name') as string) || name;
    const formUsername = (formData.get('username') as string) || username;
    const formPassword = (formData.get('password') as string) || password;

    const trimmedEmail = formEmail.trim();
    const trimmedName = formName.trim() || trimmedEmail.split('@')[0];
    const trimmedUsername =
      formUsername.trim() || trimmedEmail.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '') || 'user';
    const finalPassword = formPassword;

    if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address');
      return;
    }
    if (!finalPassword || finalPassword.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setEmail(trimmedEmail);
    setPassword(finalPassword);
    setIsLoading(true);
    setError(null);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({
      email: trimmedEmail,
      password: finalPassword,
      options: {
        data: { full_name: trimmedName, username: trimmedUsername },
        emailRedirectTo: getRedirectUrl(),
      },
    });

    if (error) {
      if (
        error.message.toLowerCase().includes('already registered') ||
        error.message.toLowerCase().includes('already exists')
      ) {
        setError('An account with this email already exists. Switching to login...');
        setTimeout(() => {
          setIsSignUp(false);
          setStep('password');
          setError(null);
        }, 1200);
      } else {
        setError(error.message);
      }
      setIsLoading(false);
      return;
    }

    if (data.user) {
      try {
        await supabase.from('profiles').upsert(
          {
            id: data.user.id,
            email: data.user.email,
            full_name: trimmedName,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
      } catch (profileError) {
        console.error('Failed to sync profile to Supabase:', profileError);
      }
    }

    if (data.user && !data.session) {
      setStep('confirm');
      setIsLoading(false);
      return;
    }
    clearGuestModeEnabled();
    toast.success('Account created! Welcome to e-Mate.');
    redirectToWorkspace();
  };

  /* ── Guest ── */
  const handleGuestContinue = async () => {
    setGuestModeEnabled(true);

    try {
      const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
      document.cookie = `is_guest_user=true; path=/; max-age=86400; SameSite=Lax${isHttps ? '; Secure' : ''}`;
      localStorage.setItem('guest_session', 'true');
    } catch {
      // Safari private mode
    }

    // Server-side cookie for production
    try {
      await fetch('/api/auth/guest', { method: 'POST' });
    } catch {
      // Client-side cookie is sufficient
    }

    toast.success('Continuing as guest');
    redirectToWorkspace();
  };

  /* ── Password / signup step ── */
  const handlePasswordSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const formPassword = (formData.get('password') as string) || password;
    const formName = (formData.get('name') as string) || name;
    const finalPassword = formPassword;

    if (!finalPassword) {
      setError('Password is required');
      return;
    }
    if (isSignUp && finalPassword.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setIsLoading(true);
    setError(null);

    const supabase = createClient();

    if (isSignUp) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password: finalPassword,
        options: {
          data: { full_name: formName.trim() || email.split('@')[0] },
          emailRedirectTo: getRedirectUrl(),
        },
      });

      if (error) {
        setError(error.message);
        setIsLoading(false);
        return;
      }

      // Sync user profile to Supabase profiles table
      if (data.user) {
        try {
          await supabase.from('profiles').upsert(
            {
              id: data.user.id,
              email: data.user.email,
              full_name: formName.trim() || email.split('@')[0],
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'id' }
          );
        } catch (err) {
          console.error('Failed to sync profile to Supabase:', err);
        }
      }

      // Email confirmation required
      if (data.user && !data.session) {
        setStep('confirm');
        setIsLoading(false);
        return;
      }

      // Auto-confirm is ON
      clearGuestModeEnabled();
      toast.success('Account created! Welcome to e-Mate.');
      redirectToWorkspace();
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password: finalPassword,
      });

      if (error) {
        if (
          error.message.toLowerCase().includes('invalid login credentials') ||
          error.message.toLowerCase().includes('invalid credentials')
        ) {
          setError('Invalid email or password. Try again or create a new account.');
        } else {
          setError(error.message);
        }
        setIsLoading(false);
        return;
      }

      if (data.session) {
        clearGuestModeEnabled();
        toast.success('Welcome back!');
        redirectToWorkspace();
      } else {
        setError('Sign-in did not create a session. Please try again.');
        setIsLoading(false);
      }
    }
  };

  /* ── Forgot password ── */
  const handleForgotPassword = async () => {
    if (!email) {
      toast.error('Enter your email first');
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${getRedirectUrl()}?next=/`,
    });
    if (error) {
      toast.error(error.message);
    } else {
      toast.success('Password reset email sent! Check your inbox.');
    }
  };

  /* ── Resend confirmation ── */
  const handleResendConfirmation = async () => {
    const supabase = createClient();
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    if (error) {
      toast.error(error.message);
    } else {
      toast.success('Confirmation email resent!');
    }
  };

  /* ─────── Styles (e-Mate blue/system theme) ─────── */
  const isDark = theme === 'dark';
  const bg = '#222222';
  const fg = '#151515';
  const cardBg = '#ffffff';
  const cardBorder = 'rgba(0,0,0,0.08)';
  const inputBorder = 'rgba(0,0,0,0.08)';
  const inputBg = '#f7f7f7';
  const accent = '#2448d8';
  const accentBright = accent;
  const accentText = accent;
  const btnPrimaryBg = accent;
  const btnPrimaryFg = '#ffffff';
  const dividerColor = 'rgba(0,0,0,0.12)';
  const socialBg = '#ffffff';
  const socialBorder = 'rgba(0,0,0,0.10)';
  const mutedFg = '#71717a';
  const accentSoft = 'rgba(36,72,216,0.10)';

  const rootStyle: React.CSSProperties & Record<string, string> = {
    background: bg,
    color: fg,
    fontFamily: 'var(--font-inter), sans-serif',
    '--accent': accent,
    '--accent-bright': accentBright,
    '--accent-text': accentText,
    '--muted': mutedFg,
  };

  const focusRingCls = isDark ? 'focus:ring-[#8aa2ff]' : 'focus:ring-[#1f51ff]';
  const inputClass = `w-full h-12 px-5 bg-transparent border rounded-2xl text-sm text-left placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-offset-0 focus:border-transparent transition-all ${focusRingCls}`;
  const guestBorder = isDark ? 'rgba(138,162,255,0.35)' : 'rgba(31,81,255,0.32)';
  const guestText = isDark ? accentBright : '#1f51ff';

  const brandPanelBg = 'linear-gradient(135deg,#263fba 0%,#43b7f2 58%,#263fba 100%)';

  return {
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
  };
}
