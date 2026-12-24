import { ArrowRight, Check, MessageSquareText, Sparkles } from 'lucide-react'
import './landing.css'

const steps = [
  { number: '01', title: 'Shape your questions', detail: 'Start with a useful template or build a form around what you need to learn.' },
  { number: '02', title: 'Share one simple link', detail: 'Let customers, teammates, or your community respond without creating an account.' },
  { number: '03', title: 'Turn answers into action', detail: 'Keep responses together in your workspace and see what deserves a follow-up.' },
]

export default function Landing() {
  return <main className="landing-page">
    <header className="landing-header">
      <a className="landing-brand" href="/" aria-label="Hoja by Undakit home"><span className="landing-logo">h</span><span>Hoja <small>by Undakit</small></span></a>
      <nav aria-label="Account"><a className="landing-login" href="/login">Sign in</a><a className="landing-cta landing-cta-small" href="/signup">Create a workspace <ArrowRight size={15}/></a></nav>
    </header>

    <section className="landing-hero">
      <div className="landing-copy">
        <p className="landing-eyebrow"><span/> FORMS THAT MOVE WORK FORWARD</p>
        <h1>Ask with purpose.<br/><em>Learn what matters.</em></h1>
        <p className="landing-description">Create thoughtful forms for feedback, onboarding, and the questions that help your team make better decisions.</p>
        <div className="landing-actions"><a className="landing-cta" href="/signup">Create your workspace <ArrowRight size={17}/></a><a className="landing-secondary" href="/login">I already have an account</a></div>
        <p className="landing-reassurance"><Check size={15}/> Start with a free workspace. No respondent accounts required.</p>
      </div>

      <div className="landing-preview" aria-label="Example customer feedback form">
        <div className="preview-top"><span className="preview-icon"><MessageSquareText size={17}/></span><span>Customer feedback</span><span className="preview-dots">···</span></div>
        <div className="preview-rule"/>
        <p className="preview-step">CUSTOMER EXPERIENCE <span>1 MIN</span></p>
        <h2>How was your experience?</h2>
        <p className="preview-copy">Your feedback helps us make the next visit even better.</p>
        <div className="preview-rating" aria-hidden="true">{['Not great', 'Okay', 'Good', 'Great', 'Excellent'].map((label, index) => <span className={index === 3 ? 'selected' : ''} key={label}><b>{index + 1}</b><small>{label}</small></span>)}</div>
        <div className="preview-question"><span>What stood out to you?</span><i>Share a little more…</i></div>
        <div className="preview-submit">Send feedback <ArrowRight size={14}/></div>
        <div className="preview-note"><Sparkles size={14}/> A clear question is a good place to start.</div>
      </div>
      <span className="landing-orbit landing-orbit-one" aria-hidden="true"/><span className="landing-orbit landing-orbit-two" aria-hidden="true"/>
    </section>

    <section className="landing-steps" aria-label="How Hoja works">
      <div className="landing-section-heading"><p className="landing-eyebrow">A SIMPLE WAY TO LISTEN</p><h2>From first question to useful answer.</h2></div>
      <div className="landing-step-list">{steps.map((step) => <article className="landing-step" key={step.number}><span>{step.number}</span><div><h3>{step.title}</h3><p>{step.detail}</p></div></article>)}</div>
    </section>
    <footer className="landing-footer"><span>Hoja by Undakit</span><span>Make room for better questions.</span><a href="/signup">Get started <ArrowRight size={14}/></a></footer>
  </main>
}
