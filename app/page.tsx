'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const features = [
  { n: '01', title: 'A real website, not a mockup.', copy: 'Generate usable HTML, CSS and JavaScript you can own, edit and take anywhere.', tag: 'OWN YOUR OUTPUT' },
  { n: '02', title: 'Your creative partner, on demand.', copy: 'Describe the change in plain language. Refine the design without starting over.', tag: 'AI REVISION' },
  { n: '03', title: 'Find the next client.', copy: 'Discover businesses that could use a better web presence, then move straight into building.', tag: 'LEAD FINDER' },
]

const steps = [
  { n: '01', title: 'Tell us what you do', copy: 'A short brief gives Novux the context to design around your business.' },
  { n: '02', title: 'Make it yours', copy: 'Review the direction, ask for changes, and shape the details with AI.' },
  { n: '03', title: 'Put it out there', copy: 'Preview the result, save your work, and deploy when your setup is ready.' },
]

function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return <span aria-hidden="true" className="nx-arrow">{diagonal ? '↗' : '→'}</span>
}

export default function LandingPage() {
  const router = useRouter()
  const root = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!root.current) return
    const ctx = gsap.context(() => {
      gsap.fromTo('.nx-reveal', { y: 24, opacity: 0 }, {
        y: 0, opacity: 1, duration: 0.8, stagger: 0.09, ease: 'power3.out',
        scrollTrigger: { trigger: '.nx-hero', start: 'top top' }
      })
      gsap.utils.toArray<HTMLElement>('[data-nx-reveal]').forEach((el) => {
        gsap.fromTo(el, { y: 28, opacity: 0 }, {
          y: 0, opacity: 1, duration: 0.7, ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 86%', once: true }
        })
      })
    }, root)
    return () => ctx.revert()
  }, [])

  return (
    <main ref={root} className="nx-site">
      <nav className="nx-nav">
        <Link className="nx-brand" href="/" aria-label="Novux home"><span className="nx-brand-mark">n.</span><span>novux<span className="nx-brand-period">.</span></span></Link>
        <div className="nx-nav-links">
          <a href="#how-it-works">How it works</a>
          <a href="#capabilities">Capabilities</a>
          <a href="#pricing">Pricing</a>
        </div>
        <div className="nx-nav-actions">
          <button className="nx-signin" onClick={() => router.push('/auth')}>Sign in</button>
          <button className="nx-button nx-button-dark nx-nav-cta" onClick={() => router.push('/templates')}>Start creating <Arrow diagonal /></button>
        </div>
      </nav>

      <section className="nx-hero">
        <div className="nx-hero-copy">
          <div className="nx-eyebrow nx-reveal"><span className="nx-live-dot" /> THE WEB, MADE YOURS <span className="nx-eyebrow-line" /> AI-POWERED CREATION</div>
          <h1 className="nx-reveal">Good ideas<br />deserve <span className="nx-serif">great</span><br /><span className="nx-blue-text">websites.</span></h1>
          <p className="nx-hero-description nx-reveal">From first thought to a website you can actually use. Novux gives your ideas the design, code and momentum to go further.</p>
          <div className="nx-hero-actions nx-reveal">
            <button className="nx-button nx-button-blue" onClick={() => router.push('/templates')}>Build your website <Arrow diagonal /></button>
            <a className="nx-text-link" href="#how-it-works">See how it works <Arrow /></a>
          </div>
          <div className="nx-social-proof nx-reveal"><div className="nx-avatar-stack"><span>✳</span><span>✦</span><span>◈</span></div><p><strong>Made for people who build.</strong><br />From first-time founders to busy studios.</p></div>
        </div>

        <div className="nx-hero-art nx-reveal" aria-label="Illustration of the Novux website creation workspace">
          <div className="nx-art-glow" />
          <div className="nx-art-topline"><span><i /> LIVE WORKSPACE</span><span>DESIGN / 001</span></div>
          <div className="nx-art-window">
            <div className="nx-window-bar"><div className="nx-window-dots"><i /><i /><i /></div><span>your-next-big-thing.site</span><span className="nx-window-status">PREVIEW ↗</span></div>
            <div className="nx-preview-page">
              <div className="nx-preview-nav"><b>FORME<span>.</span></b><span>STUDIO&nbsp;&nbsp; / &nbsp;&nbsp;WORK&nbsp;&nbsp; / &nbsp;&nbsp;ABOUT</span><i>↗</i></div>
              <div className="nx-preview-body">
                <span className="nx-preview-kicker">INDEPENDENT CREATIVE STUDIO</span>
                <div className="nx-preview-title">Ideas into<br /><em>impact.</em></div>
                <p>We build thoughtful digital experiences for brands going somewhere.</p>
                <div className="nx-preview-cta">EXPLORE OUR WORK <span>↗</span></div>
                <div className="nx-preview-shape"><div className="nx-shape-inner">F<span>®</span></div><span className="nx-shape-label">FIG. 01 — FORM IN MOTION</span></div>
              </div>
              <div className="nx-preview-footer"><span>STRATEGY&nbsp; / &nbsp;IDENTITY&nbsp; / &nbsp;DIGITAL</span><span>SCROLL TO EXPLORE ↓</span></div>
            </div>
          </div>
          <div className="nx-floating-card nx-floating-ai"><span className="nx-ai-spark">✳</span><div><b>Design direction ready</b><small>Minimal · Editorial · Bold</small></div><span className="nx-check">✓</span></div>
          <div className="nx-floating-card nx-floating-code"><span className="nx-code-icon">{'{ }'}</span><div><b>Real code, yours to keep</b><small>HTML · CSS · JavaScript</small></div></div>
          <div className="nx-art-index">N / 01 <span>CREATE WITHOUT LIMITS</span></div>
        </div>
        <div className="nx-hero-bottom"><span>BUILT FOR WHAT&apos;S NEXT</span><span>IDEA <b>→</b> WEBSITE <b>→</b> WORLD</span></div>
      </section>

      <section className="nx-marquee" aria-label="Novux capabilities"><div className="nx-marquee-track">{['DESIGN WITH INTENTION','BUILD WITH AI','OWN YOUR CODE','MOVE AT YOUR SPEED','DESIGN WITH INTENTION','BUILD WITH AI','OWN YOUR CODE','MOVE AT YOUR SPEED'].map((item, i) => <span key={i}>{item}<i>✳</i></span>)}</div></section>

      <section className="nx-section nx-intro" id="capabilities">
        <div className="nx-section-label" data-nx-reveal><span>01 / THE NOVUX APPROACH</span><span>LESS FRICTION. MORE MAKING.</span></div>
        <div className="nx-intro-grid">
          <h2 data-nx-reveal>Not another<br />drag-and-drop.<br /><span className="nx-serif">A head start.</span></h2>
          <div className="nx-intro-copy" data-nx-reveal><p>Great websites shouldn&apos;t require a huge team, weeks of back-and-forth, or a platform that holds your work hostage.</p><p>Novux helps you move from an idea to a thoughtful first version, then gives you room to make it your own.</p><a href="/templates" className="nx-underlined-link">Explore the templates <Arrow diagonal /></a></div>
        </div>
        <div className="nx-feature-grid">{features.map((f) => <article className="nx-feature-card" key={f.n} data-nx-reveal><div className="nx-feature-top"><span>{f.n} / 03</span><span className="nx-feature-symbol">{f.n === '01' ? '↗' : f.n === '02' ? '✳' : '⌕'}</span></div><div className="nx-feature-tag">{f.tag}</div><h3>{f.title}</h3><p>{f.copy}</p><span className="nx-feature-line" /></article>)}</div>
      </section>

      <section className="nx-how" id="how-it-works">
        <div className="nx-how-heading" data-nx-reveal><div className="nx-section-label nx-section-label-light"><span>02 / A SIMPLE FLOW</span><span>FROM BLANK PAGE TO LIVE IDEA</span></div><h2>Less figuring out.<br /><span className="nx-serif">More making.</span></h2><p>Keep the momentum. Novux helps you take the next step without making the process feel like work itself.</p></div>
        <div className="nx-steps">{steps.map((s) => <article className="nx-step" key={s.n} data-nx-reveal><span className="nx-step-number">{s.n}</span><div><h3>{s.title}</h3><p>{s.copy}</p></div><Arrow diagonal /></article>)}</div>
        <div className="nx-how-foot"><span>YOUR IDEA IS THE STARTING POINT.</span><button className="nx-button nx-button-light" onClick={() => router.push('/templates')}>Find your starting point <Arrow diagonal /></button></div>
      </section>

      <section className="nx-pricing nx-section" id="pricing">
        <div className="nx-section-label" data-nx-reveal><span>03 / START WHERE YOU ARE</span><span>PLANS FOR EVERY STAGE</span></div>
        <div className="nx-pricing-heading" data-nx-reveal><h2>Big ideas.<br /><span className="nx-serif">Room to grow.</span></h2><p>Start exploring, find your flow, and choose the plan that fits your work. Check the current plan details in your account before upgrading.</p></div>
        <div className="nx-pricing-grid">
          <article className="nx-price-card" data-nx-reveal><span className="nx-plan-kicker">FOR THE CURIOUS</span><h3>Starter</h3><p>Find your footing and bring your first idea to life.</p><div className="nx-price">Free <small>to start</small></div><ul><li>Explore website generation</li><li>Preview your project</li><li>Download available output</li></ul><button className="nx-button nx-button-outline" onClick={() => router.push('/templates')}>Start exploring <Arrow diagonal /></button></article>
          <article className="nx-price-card nx-price-featured" data-nx-reveal><span className="nx-plan-kicker">FOR PEOPLE IN MOTION</span><div className="nx-price-badge">MOST AMBITIOUS</div><h3>Pro</h3><p>For builders turning good ideas into real work.</p><div className="nx-price">$49 <small>/ month*</small></div><ul><li>More room to create</li><li>AI-assisted revisions</li><li>Deployment features, where configured</li></ul><button className="nx-button nx-button-light" onClick={() => router.push('/auth')}>Get started <Arrow diagonal /></button><small className="nx-price-note">*Displayed pricing should be confirmed against the active billing setup.</small></article>
          <article className="nx-price-card" data-nx-reveal><span className="nx-plan-kicker">FOR TEAMS & STUDIOS</span><h3>Agency</h3><p>Keep client work organised as your studio grows.</p><div className="nx-price">$99 <small>/ month*</small></div><ul><li>Client project workflow</li><li>Preview and feedback flow</li><li>Advanced tools, where configured</li></ul><button className="nx-button nx-button-outline" onClick={() => router.push('/auth')}>Explore agency <Arrow diagonal /></button></article>
        </div>
      </section>

      <section className="nx-final-cta"><div className="nx-cta-orb" /><div className="nx-final-content" data-nx-reveal><span className="nx-final-kicker">YOUR NEXT CHAPTER STARTS HERE</span><h2>Make something<br /><span className="nx-serif">worth seeing.</span></h2><p>You bring the idea. Novux helps you give it a place on the web.</p><button className="nx-button nx-button-light" onClick={() => router.push('/templates')}>Let&apos;s build something <Arrow diagonal /></button></div><div className="nx-cta-side-note">IDEAS ARE<br />MEANT TO SHIP.</div></section>

      <footer className="nx-footer"><Link className="nx-brand nx-brand-footer" href="/"><span className="nx-brand-mark">n.</span><span>novux<span className="nx-brand-period">.</span></span></Link><span>THE NEXT VERSION STARTS WITH YOU.</span><div><a href="/templates">Templates</a><a href="/auth">Sign in</a><a href="/lead-finder">Lead Finder</a></div><span>© {new Date().getFullYear()} NOVUX</span></footer>
    </main>
  )
}
