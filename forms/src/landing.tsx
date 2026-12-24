import { ArrowRight, Check, ClipboardList, ShoppingBag } from 'lucide-react'
import './landing.css'

const benefits = [
  { icon: ClipboardList, title: 'Forms', detail: 'Ask for feedback, guide onboarding, and gather the answers your team needs.', link: '/signup?use_case=feedback', action: 'Start with a form' },
  { icon: ShoppingBag, title: 'Storefront', detail: 'Show your products and let customers place orders or send a custom request.', link: '/signup?use_case=storefront', action: 'Start with a storefront' },
]

export default function Landing() {
  return <main className="landing-page">
    <section className="landing-hero">
      <header className="landing-header">
        <a className="landing-brand" href="/" aria-label="Hoja by Undakit home"><span className="landing-logo">h</span><span>Hoja <small>by Undakit</small></span></a>
        <nav aria-label="Account"><a className="landing-login" href="/login">Sign in</a><a className="landing-cta landing-cta-small" href="/signup">Get started <ArrowRight size={15}/></a></nav>
      </header>

      <div className="landing-copy">
        <p className="landing-eyebrow"><span/> FORMS AND STOREFRONTS BY UNDAKIT</p>
        <h1>Make it easier<br/>to hear from people.</h1>
        <p className="landing-description">Create useful forms, share a simple storefront, and keep customer responses moving in one workspace.</p>
        <div className="landing-actions"><a className="landing-cta" href="/signup">Create a free workspace <ArrowRight size={17}/></a><a className="landing-secondary" href="/login">I already have an account</a></div>
        <p className="landing-reassurance"><Check size={15}/> Start with Forms, Storefront, or both.</p>
      </div>

      <div className="landing-preview" aria-label="Hoja workspace preview">
        <div className="preview-sidebar"><span className="preview-mini-logo">h</span><span className="preview-nav-active">Overview</span><span>Forms</span><span>Storefront</span><span>Responses</span><span className="preview-nav-bottom">Settings</span></div>
        <div className="preview-main">
          <div className="preview-top"><span>Workspace</span><span className="preview-avatar">S</span></div>
          <div className="preview-heading"><div><p>GOOD MORNING</p><h2>Let’s hear what people think.</h2></div><span className="preview-date">This week⌄</span></div>
          <div className="preview-tabs"><span className="active">Forms</span><span>Storefront</span><span>Responses</span></div>
          <div className="preview-cards">
            <article className="preview-card preview-form-card"><span className="preview-card-icon"><ClipboardList size={13}/></span><small>FORM · CUSTOMER EXPERIENCE</small><b>Customer feedback</b><span className="preview-card-foot">12 responses <i>↗</i></span></article>
            <article className="preview-card preview-shop-card"><span className="preview-card-icon"><ShoppingBag size={13}/></span><small>STOREFRONT · ORDERS</small><b>Everyday favourites</b><span className="preview-card-foot">Open storefront <i>↗</i></span></article>
          </div>
          <div className="preview-bottom"><span><i/> Workspace ready</span><span>Forms and storefront in one place</span></div>
        </div>
      </div>
      <div className="landing-customer-note">Thoughtful questions. Clear next steps.</div>
    </section>

    <section className="landing-products" aria-labelledby="landing-products-heading">
      <div className="landing-section-heading"><p className="landing-eyebrow">ONE WORKSPACE, TWO WAYS TO CONNECT</p><h2 id="landing-products-heading">Start with what your customers need.</h2><p>Choose one to begin. Add the other when you’re ready.</p></div>
      <div className="landing-product-grid">{benefits.map(({ icon: Icon, title, detail, link, action }) => <article className="landing-product" key={title}><span className="product-icon"><Icon size={18}/></span><div><h3>{title}</h3><p>{detail}</p><a href={link}>{action} <ArrowRight size={15}/></a></div></article>)}</div>
      <p className="landing-both-note">Already know you need both? <a href="/signup?use_case=both">Set up Forms and Storefront together <ArrowRight size={14}/></a></p>
    </section>
    <footer className="landing-footer"><span>Hoja by Undakit</span><span>Make room for better questions and better service.</span><a href="/signup">Get started <ArrowRight size={14}/></a></footer>
  </main>
}
