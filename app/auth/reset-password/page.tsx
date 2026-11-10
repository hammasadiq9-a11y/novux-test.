'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import gsap from 'gsap'
import { supabase } from '@/lib/supabase'

export default function ResetPasswordPage() {
  const router  = useRouter()
  const cardRef = useRef<HTMLDivElement>(null)
  const logoRef = useRef<HTMLDivElement>(null)
  const btnRef  = useRef<HTMLButtonElement>(null)

  const [password,     setPassword]     = useState('')
  const [confirm,      setConfirm]      = useState('')
  const [loading,      setLoading]      = useState(false)
  const [error,        setError]        = useState('')
  const [success,      setSuccess]      = useState('')
  const [focusedField, setFocusedField] = useState('')
  const [cardHovered,  setCardHovered]  = useState(false)
  const [validSession, setValidSession] = useState(false)

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(logoRef.current, { opacity: 0, y: -20 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' })
      gsap.fromTo(cardRef.current, { opacity: 0, y: 32, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: 'power3.out', delay: 0.1 })
    })
    return () => ctx.revert()
  }, [])

  useEffect(() => {
    // Supabase sets the session automatically when the reset link is opened
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setValidSession(true)
    })
    return () => subscription.unsubscribe()
  }, [])

  const onBtnMove = (e: React.MouseEvent) => {
    if (!btnRef.current || loading) return
    const r = btnRef.current.getBoundingClientRect()
    gsap.to(btnRef.current, { x: (e.clientX - r.left - r.width / 2) * 0.25, y: (e.clientY - r.top - r.height / 2) * 0.25, duration: 0.3, ease: 'power2.out' })
  }
  const onBtnLeave = () => {
    if (!btnRef.current) return
    gsap.to(btnRef.current, { x: 0, y: 0, duration: 0.6, ease: 'elastic.out(1,0.4)' })
    btnRef.current.style.boxShadow = 'none'
  }
  const onBtnEnter = () => {
    if (!btnRef.current || loading) return
    btnRef.current.style.boxShadow = '0 0 32px rgba(139,124,255,0.4)'
  }

  const handleReset = async () => {
    if (loading) return
    setError('')
    setSuccess('')
    if (!validSession) {
      setError('This password reset link is invalid or has expired. Request a new one.')
      return
    }
    if (!password || !confirm) { setError('Please fill in both fields.'); return }
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return }
    if (password !== confirm) { setError('Passwords do not match.'); return }

    setLoading(true)
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) throw updateError
      setSuccess('Password updated. Redirecting to your dashboard…')
      window.setTimeout(() => router.replace('/dashboard'), 1200)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update your password. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const inputStyle = (focused: boolean): React.CSSProperties => ({
    width: '100%', backgroundColor: '#1a1a1a',
    border: `1px solid ${focused ? '#8B7CFF' : 'rgba(255,255,255,0.08)'}`,
    borderRadius: '10px', padding: '0.875rem 1.125rem',
    color: '#ffffff', fontSize: '0.9375rem', outline: 'none',
    fontFamily: "'Inter', sans-serif", transition: 'border-color 200ms',
    boxSizing: 'border-box' as const,
  })

  return (
    <div className="reset-shell" style={{ minHeight: '100vh', backgroundColor: '#0B0D14', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem', position: 'relative', overflow: 'hidden' }}>

      <style>{`.reset-card{padding:2.5rem!important}@media(max-width:560px){.reset-shell{padding:1.25rem!important}.reset-card{padding:1.5rem!important;border-radius:18px!important}.reset-logo{margin-bottom:1.5rem!important}}@media(prefers-reduced-motion:reduce){.reset-shell *{transition-duration:.01ms!important;animation-duration:.01ms!important}}`}</style>

      <div style={{ position: 'absolute', inset: 0, backgroundImage: 'linear-gradient(rgba(255,255,255,0.02) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.02) 1px,transparent 1px)', backgroundSize: '80px 80px', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', width: '500px', height: '500px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(139,124,255,0.05) 0%, transparent 70%)', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', pointerEvents: 'none', opacity: cardHovered ? 1 : 0.6, transition: 'opacity 400ms' }} />

      <div ref={logoRef} className="reset-logo" style={{ opacity: 0, textAlign: 'center', marginBottom: '2.5rem', cursor: 'pointer' }} onClick={() => router.push('/')}>
        <h1 style={{ fontFamily: "'Manrope', sans-serif", fontSize: '2rem', fontWeight: 900, letterSpacing: '-0.03em', color: '#ffffff' }}>
          NOV<span style={{ color: '#8B7CFF' }}>UX</span>
        </h1>
        <p style={{ fontFamily: "'Inter', sans-serif", fontSize: '0.7rem', fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.25)', marginTop: '0.375rem' }}>
          Build Different
        </p>
      </div>

      <div ref={cardRef} className="reset-card"
        onMouseEnter={() => setCardHovered(true)}
        onMouseLeave={() => setCardHovered(false)}
        style={{ opacity: 0, width: '100%', maxWidth: '420px', backgroundColor: '#111111', border: `1px solid ${cardHovered ? 'rgba(139,124,255,0.2)' : 'rgba(255,255,255,0.07)'}`, borderRadius: '24px', padding: '2.5rem', boxShadow: cardHovered ? '0 0 60px rgba(139,124,255,0.06), 0 32px 80px rgba(0,0,0,0.5)' : '0 32px 80px rgba(0,0,0,0.5)', transition: 'border-color 350ms, box-shadow 350ms' }}>

        <div style={{ marginBottom: '2rem' }}>
          <h2 style={{ fontFamily: "'Manrope', sans-serif", fontSize: '1.625rem', fontWeight: 900, letterSpacing: '-0.03em', color: '#ffffff', marginBottom: '0.375rem' }}>
            Set new password.
          </h2>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: '0.875rem', color: 'rgba(255,255,255,0.35)' }}>
            Choose a strong password for your account.
          </p>
        </div>

        {!validSession && <p role="status" style={{ fontFamily: "'Inter', sans-serif", fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)', lineHeight: 1.6, marginBottom: '1rem' }}>Open the password reset link sent to your email. If it has expired, request a new link from sign in.</p>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem' }}>
          <div>
            <label htmlFor="new-password" style={{ fontFamily: "'Inter', sans-serif", fontSize: '0.75rem', fontWeight: 600, color: 'rgba(255,255,255,0.4)', letterSpacing: '0.04em', display: 'block', marginBottom: '0.5rem' }}>New Password</label>
            <input id="new-password" type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              onFocus={() => setFocusedField('password')}
              onBlur={() => setFocusedField('')}
              onKeyDown={(e) => e.key === 'Enter' && handleReset()}
              style={inputStyle(focusedField === 'password')} />
          </div>
          <div>
            <label htmlFor="confirm-password" style={{ fontFamily: "'Inter', sans-serif", fontSize: '0.75rem', fontWeight: 600, color: 'rgba(255,255,255,0.4)', letterSpacing: '0.04em', display: 'block', marginBottom: '0.5rem' }}>Confirm Password</label>
            <input id="confirm-password" type="password" autoComplete="new-password" minLength={6} required value={confirm} onChange={(e) => setConfirm(e.target.value)}
              placeholder="••••••••"
              onFocus={() => setFocusedField('confirm')}
              onBlur={() => setFocusedField('')}
              onKeyDown={(e) => e.key === 'Enter' && handleReset()}
              style={inputStyle(focusedField === 'confirm')} />
          </div>
        </div>

        {error && (
          <div role="alert" style={{ backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: '10px', padding: '0.75rem 1rem', marginBottom: '1rem' }}>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: '0.8rem', color: '#ef4444' }}>{error}</p>
          </div>
        )}
        {success && (
          <div role="status" aria-live="polite" style={{ backgroundColor: 'rgba(139,124,255,0.06)', border: '1px solid rgba(139,124,255,0.2)', borderRadius: '10px', padding: '0.75rem 1rem', marginBottom: '1rem' }}>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: '0.8rem', color: '#8B7CFF' }}>{success}</p>
          </div>
        )}

        <button ref={btnRef} onClick={handleReset} disabled={loading || !validSession}
          onMouseMove={onBtnMove} onMouseEnter={onBtnEnter} onMouseLeave={onBtnLeave}
          style={{ width: '100%', padding: '0.9375rem', backgroundColor: loading || !validSession ? 'rgba(139,124,255,0.35)' : '#8B7CFF', color: '#000000', border: 'none', borderRadius: '10px', fontFamily: "'Manrope', sans-serif", fontWeight: 700, fontSize: '0.9375rem', cursor: loading || !validSession ? 'not-allowed' : 'pointer', transition: 'box-shadow 250ms, background-color 200ms', letterSpacing: '-0.01em', willChange: 'transform' }}>
          {loading ? 'Updating…' : 'Update Password →'}
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', margin: '1.5rem 0' }}>
          <div style={{ flex: 1, height: '1px', backgroundColor: 'rgba(255,255,255,0.06)' }} />
          <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '0.75rem', color: 'rgba(255,255,255,0.2)' }}>or</span>
          <div style={{ flex: 1, height: '1px', backgroundColor: 'rgba(255,255,255,0.06)' }} />
        </div>

        <button onClick={() => router.push('/auth/login')}
          style={{ width: '100%', padding: '0.875rem', backgroundColor: 'transparent', color: 'rgba(255,255,255,0.35)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px', fontFamily: "'Inter', sans-serif", fontWeight: 500, fontSize: '0.875rem', cursor: 'pointer', transition: 'color 200ms, border-color 200ms' }}
          onMouseEnter={(e) => { e.currentTarget.style.color = '#ffffff'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)' }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)' }}>
          ← Back to sign in
        </button>
      </div>

      <p style={{ fontFamily: "'Inter', sans-serif", fontSize: '0.75rem', color: 'rgba(255,255,255,0.15)', marginTop: '2rem', textAlign: 'center' }}>
        By signing up you agree to our terms of service.
      </p>
    </div>
  )
}