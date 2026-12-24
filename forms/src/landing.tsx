import { ArrowRight, Check, ClipboardList, ShoppingBag } from 'lucide-react'
import './landing.css'

const benefits = [
  { icon: ClipboardList, title: 'Forms', detail: 'Ask customers questions, collect feedback, or guide new customers.', link: '/signup?use_case=feedback', action: 'Start with a form' },
  { icon: ShoppingBag, title: 'Storefront', detail: 'Show what you sell. Let people place orders or ask for something custom.', link: '/signup?use_case=storefront', action: 'Start with a storefront' },
]

export default function Landing() {
  return <main className="landing-page">
    <section className="landing-hero">
      <header className="landing-header">
        <a className="landing-brand" href="/" aria-label="Hoja by Undakit home"><span className="landing-logo">h</span><span>Hoja <small>by Undakit</small></span></a>
        <nav aria-label="Account"><a className="landing-login" href="/login">Sign in</a><a className="landing-cta landing-cta-small" href="/signup">Get started <ArrowRight size={15}/></a></nav>
      </header>

      <div className="landing-copy">
        <p className="landing-eyebrow"><span/> FORMS AND STOREFRONTS</p>
        <h1>Get feedback.<br/>Take orders.</h1>
        <p className="landing-description">Make a form to hear from customers. Set up a storefront where they can see what you sell and place an order.</p>
        <div className="landing-actions"><a className="landing-cta" href="/signup">Start free <ArrowRight size={17}/></a><a className="landing-secondary" href="/login">Sign in</a></div>
        <p className="landing-reassurance"><Check size={15}/> Use Forms, Storefront, or both.</p>
      </div>

      <figure className="landing-preview">
        <img src="/hoja-workspace-preview.png" alt="Hoja Forms workspace with customer feedback and onboarding form templates" />
      </figure>
      <img className="landing-hills" src="/hoja-hills.svg" alt="" aria-hidden="true" />
    </section>

    <section className="landing-products" aria-labelledby="landing-products-heading">
      <div className="landing-section-heading"><p className="landing-eyebrow">PICK WHAT YOU NEED</p><h2 id="landing-products-heading">Forms for questions. Storefronts for orders.</h2><p>Start with one. Add the other later.</p></div>
      <div className="landing-product-grid">{benefits.map(({ icon: Icon, title, detail, link, action }) => <article className="landing-product" key={title}><span className="product-icon"><Icon size={18}/></span><div><h3>{title}</h3><p>{detail}</p><a href={link}>{action} <ArrowRight size={15}/></a></div></article>)}</div>
      <p className="landing-both-note">Need both? <a href="/signup?use_case=both">Set up Forms and Storefront together <ArrowRight size={14}/></a></p>
    </section>
    <footer className="landing-footer"><span>Hoja by Undakit</span><span>Forms and storefronts for your business.</span><a href="/signup">Start free <ArrowRight size={14}/></a></footer>
  </main>
}
