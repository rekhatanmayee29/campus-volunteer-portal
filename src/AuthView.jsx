import { useState } from 'react'
import { supabase } from './supabaseClient'

export default function AuthView() {
  const [mode, setMode] = useState('login') // 'login' | 'signup'
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const isSignup = mode === 'signup'

  function switchMode(nextMode) {
    setMode(nextMode)
    setMessage('')
    setErrorMsg('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setMessage('')
    setErrorMsg('')

    const cleanEmail = email.trim()

    if (isSignup) {
      const { error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: fullName.trim(),
          },
        },
      })

      if (error) {
        setErrorMsg(error.message)
      } else {
        setMessage('Account created! Check your inbox to confirm your email if verification is enabled, then sign in.')
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      })

      if (error) {
        setErrorMsg(error.message)
      }
    }

    setLoading(false)
  }

  async function handleOAuth(provider) {
    setLoading(true)
    setErrorMsg('')
    setMessage('')

    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: window.location.origin,
      },
    })

    if (error) {
      setErrorMsg(error.message)
      setLoading(false)
    }
  }

  async function handleForgotPassword(e) {
    e.preventDefault()
    setErrorMsg('')
    setMessage('')

    const cleanEmail = email.trim()
    if (!cleanEmail) {
      setErrorMsg('Enter your college email first so we can send a reset link.')
      return
    }

    setLoading(true)
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: window.location.origin,
    })
    setLoading(false)

    if (error) {
      setErrorMsg(error.message)
    } else {
      setMessage('Password reset link sent to your email.')
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <main className="w-full max-w-107.5 bg-white border border-[#0B1A5C]/12 rounded-3xl p-8 shadow-[0_20px_50px_rgba(11,15,20,0.08)]">
        <span className="font-mono-tag inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0B1A5C] bg-[#EEF2FF] px-3 py-1 rounded-full mb-3.5">
          CampusCrew Portal
        </span>

        <div className="mb-5">
          <h1 className="text-[1.7rem] font-extrabold tracking-tight text-[#0B0F14]">
            {isSignup ? (
              <>
                Join the crew<span className="text-[#2F5BFF]">.</span>
              </>
            ) : (
              <>
                Welcome back<span className="text-[#2F5BFF]">.</span>
              </>
            )}
          </h1>
          <p className="text-sm text-[#0B1A5C]/75 mt-1">
            {isSignup
              ? 'Create your student profile to apply for campus roles.'
              : 'Sign in to manage volunteer roles and applications.'}
          </p>
        </div>

        {/* Sliding Login / Create Account Toggle */}
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="relative grid grid-cols-2 bg-[#F5F7FF] border border-[#0B1A5C]/12 rounded-full p-1 mb-6"
        >
          <div
            aria-hidden="true"
            className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-[#D4F53C] shadow-xs transition-transform duration-300 ease-out ${
              isSignup ? 'translate-x-full' : 'translate-x-0'
            }`}
          />
          <button
            type="button"
            role="tab"
            aria-selected={!isSignup}
            onClick={() => switchMode('login')}
            className={`relative z-10 py-2 px-3 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              !isSignup ? 'text-[#0B0F14]' : 'text-[#0B1A5C]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isSignup}
            onClick={() => switchMode('signup')}
            className={`relative z-10 py-2 px-3 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              isSignup ? 'text-[#0B0F14]' : 'text-[#0B1A5C]'
            }`}
          >
            Create Account
          </button>
        </div>

        {message && (
          <div className="mb-4 p-3 rounded-xl bg-[#D4F53C]/35 border border-[#0B0F14]/15 text-[#0B0F14] text-xs font-semibold">
            {message}
          </div>
        )}
        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignup && (
            <div className="relative">
              <input
                id="cc-fullname"
                type="text"
                required
                placeholder="Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="peer w-full pt-4.5 pb-2 px-3.5 rounded-2xl border border-[#0B1A5C]/15 bg-[#F5F7FF] text-sm font-medium text-[#0B0F14] placeholder-transparent focus:bg-white focus:border-[#2F5BFF] focus:outline-none focus:ring-4 focus:ring-[#2F5BFF]/15 transition"
              />
              <label
                htmlFor="cc-fullname"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#0B1A5C]/65 transition-all peer-focus:top-2.5 peer-focus:translate-y-0 peer-focus:text-[10px] peer-focus:font-bold peer-focus:uppercase peer-focus:tracking-wider peer-focus:text-[#2F5BFF] peer-not-placeholder-shown:top-2.5 peer-not-placeholder-shown:translate-y-0 peer-not-placeholder-shown:text-[10px] peer-not-placeholder-shown:font-bold peer-not-placeholder-shown:uppercase peer-not-placeholder-shown:tracking-wider peer-not-placeholder-shown:text-[#2F5BFF]"
              >
                Full Name
              </label>
            </div>
          )}

          <div className="relative">
            <input
              id="cc-email"
              type="email"
              required
              placeholder="College Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="peer w-full pt-4.5 pb-2 px-3.5 rounded-2xl border border-[#0B1A5C]/15 bg-[#F5F7FF] text-sm font-medium text-[#0B0F14] placeholder-transparent focus:bg-white focus:border-[#2F5BFF] focus:outline-none focus:ring-4 focus:ring-[#2F5BFF]/15 transition"
            />
            <label
              htmlFor="cc-email"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#0B1A5C]/65 transition-all peer-focus:top-2.5 peer-focus:translate-y-0 peer-focus:text-[10px] peer-focus:font-bold peer-focus:uppercase peer-focus:tracking-wider peer-focus:text-[#2F5BFF] peer-not-placeholder-shown:top-2.5 peer-not-placeholder-shown:translate-y-0 peer-not-placeholder-shown:text-[10px] peer-not-placeholder-shown:font-bold peer-not-placeholder-shown:uppercase peer-not-placeholder-shown:tracking-wider peer-not-placeholder-shown:text-[#2F5BFF]"
            >
              College Email
            </label>
          </div>

          <div className="relative">
            <input
              id="cc-password"
              type="password"
              required
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="peer w-full pt-4.5 pb-2 px-3.5 rounded-2xl border border-[#0B1A5C]/15 bg-[#F5F7FF] text-sm font-medium text-[#0B0F14] placeholder-transparent focus:bg-white focus:border-[#2F5BFF] focus:outline-none focus:ring-4 focus:ring-[#2F5BFF]/15 transition"
            />
            <label
              htmlFor="cc-password"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#0B1A5C]/65 transition-all peer-focus:top-2.5 peer-focus:translate-y-0 peer-focus:text-[10px] peer-focus:font-bold peer-focus:uppercase peer-focus:tracking-wider peer-focus:text-[#2F5BFF] peer-not-placeholder-shown:top-2.5 peer-not-placeholder-shown:translate-y-0 peer-not-placeholder-shown:text-[10px] peer-not-placeholder-shown:font-bold peer-not-placeholder-shown:uppercase peer-not-placeholder-shown:tracking-wider peer-not-placeholder-shown:text-[#2F5BFF]"
            >
              Password
            </label>
          </div>

          <div className="flex items-center justify-between text-xs text-[#0B1A5C] pt-0.5 pb-1">
            <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 accent-[#2F5BFF] rounded"
              />
              Remember me
            </label>
            {!isSignup && (
              <button
                type="button"
                onClick={handleForgotPassword}
                className="font-bold text-[#2F5BFF] hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-5 rounded-full bg-linear-to-r from-[#0B1A5C] to-[#2F5BFF] text-white text-sm font-extrabold shadow-[0_8px_20px_rgba(47,91,255,0.24)] hover:brightness-105 active:scale-[0.99] disabled:opacity-60 transition cursor-pointer"
          >
            {loading ? 'Please wait...' : isSignup ? 'Create Account' : 'Sign In'}
          </button>
        </form>

        <div className="flex items-center gap-3 my-5 font-mono-tag text-[10px] uppercase tracking-[0.08em] text-[#0B1A5C]/55">
          <span className="flex-1 h-px bg-[#0B1A5C]/12" />
          <span>or continue with</span>
          <span className="flex-1 h-px bg-[#0B1A5C]/12" />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => handleOAuth('google')}
            className="py-2.5 px-3.5 rounded-2xl border border-[#0B1A5C]/15 bg-white hover:bg-[#F5F7FF] hover:border-[#0B0F14] text-xs font-bold text-[#0B0F14] transition cursor-pointer"
          >
            Google
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleOAuth('github')}
            className="py-2.5 px-3.5 rounded-2xl border border-[#0B1A5C]/15 bg-white hover:bg-[#F5F7FF] hover:border-[#0B0F14] text-xs font-bold text-[#0B0F14] transition cursor-pointer"
          >
            GitHub
          </button>
        </div>
      </main>
    </div>
  )
}