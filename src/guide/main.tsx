import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ArrowRight, ArrowUpRight, BookOpen, CheckCircle2, ChevronRight, Info, Menu, ShieldCheck } from "lucide-react";
import { steps, faqs, type GuideFigure, type GuideStep } from "./content";
import annotations from "./annotations.json";
import "../styles.css";
import "./guide.css";

type Spot = {x:number;y:number};
const spots = annotations as Record<string, Spot[]>;
const guideHref = "/";

function Formatted({text}:{text:string}) {
  return <>{text.split(/(\*\*.*?\*\*)/g).map((part,i)=>part.startsWith("**")?<strong key={i}>{part.slice(2,-2)}</strong>:part)}</>;
}

function Screenshot({figure}:{figure:GuideFigure}) {
  const image = `/guide-images/${figure.image}.png`;
  return <figure className="guide-figure">
    <div className="guide-shot">
      <a className="guide-shot-link" href={image} target="_blank" rel="noopener" aria-label={`Open full-size screenshot: ${figure.alt}`}>
        <img src={image} alt={figure.alt} loading="lazy" decoding="async" />
        {(spots[figure.image]||[]).map((pos,i)=><span aria-hidden="true" key={i} className="guide-pin" style={{left:pos.x+"%",top:pos.y+"%"}}>{i+1}</span>)}
      </a>
    </div>
    <figcaption>
      <ol className="guide-legend">{figure.labels.map((label,i)=><li key={label}><span className="guide-key">{i+1}</span>{label}</li>)}</ol>
      <a className="guide-image-link" href={image} target="_blank" rel="noopener">View full screenshot <ArrowUpRight size={14}/></a>
    </figcaption>
  </figure>;
}
function Step({step,index}:{step:GuideStep;index:number}) {
  return <section id={step.id} className="guide-section" aria-labelledby={step.id+"-title"}>
    <div className="guide-section-title"><span className="guide-step-icon"><step.icon size={24}/></span><div>
      <div className="guide-kicker">STEP {String(index+1).padStart(2,"0")}</div>
      <h2 id={step.id+"-title"}>{step.title}</h2>
    </div></div>
    <p className="guide-intro">{step.intro}</p>
    <ol className="guide-instructions">{step.instructions.map((text,i)=><li key={i}><Formatted text={text}/></li>)}</ol>
    {step.tip&&<aside className="guide-tip"><Info size={20}/><p><Formatted text={step.tip}/></p></aside>}
    <div className={"guide-figures "+(step.figures.length>1?"guide-figures-pair":"")}>{step.figures.map(f=><Screenshot key={f.image} figure={f}/>)}</div>
  </section>
}
function Example() {
  return <section id="example" className="guide-section guide-example" aria-labelledby="example-title">
    <div className="guide-section-title"><span className="guide-step-icon"><CheckCircle2 size={24}/></span><div><div className="guide-kicker">WORKED EXAMPLE</div><h2 id="example-title">One match, from plan to settlement</h2></div></div>
    <p className="guide-intro">Riverbank CC vs Hilltop XI · Sunday League, 10 Jan 2027 · Riverside Ground. The illustrations above use this fictional fixture.</p>
    <div className="guide-example-stats">
      <div><span>Match + other expenses</span><strong>₹11,000</strong><small>₹10,500 fee + ₹500 refreshments</small></div>
      <div><span>Travel</span><strong>₹1,000</strong><small>2 cars × ₹500</small></div>
      <div><span>Total expenses</span><strong>₹12,000</strong><small>11 fee participants, 10 car travellers</small></div>
    </div>
    <ol className="guide-instructions">
      <li>In <strong>Overview</strong>, confirm the schedule, venue and meeting time. In <strong>Players</strong>, mark eleven players Available and Included.</li>
      <li>In <strong>Travel</strong>, create two cars, each with five actual travellers including its owner. Mark the eleventh player Self travel. Share the WhatsApp Match plan.</li>
      <li>In <strong>Collections</strong>, enter ₹10,500 as Match fee and ₹500 as Other expenses. Each included player owes ₹1,000 match share; each car traveller adds ₹100.</li>
      <li>For Car A choose Deduct from dues (₹500 credit); for Car B choose Pay separately (₹500 payable to the owner).</li>
    </ol>
    <div className="guide-table-wrap" role="region" aria-label="Example contribution calculation" tabIndex={0}>
      <table className="guide-table"><thead><tr><th>Participant</th><th>Match</th><th>Car</th><th>Credit</th><th>Net due</th></tr></thead><tbody>
        <tr><td>Car A owner</td><td>₹1,000</td><td>₹100</td><td>−₹500</td><td><b>₹600</b></td></tr>
        <tr><td>Car B owner</td><td>₹1,000</td><td>₹100</td><td>—</td><td><b>₹1,100</b></td></tr>
        <tr><td>8 other car travellers (each)</td><td>₹1,000</td><td>₹100</td><td>—</td><td><b>₹1,100</b></td></tr>
        <tr><td>1 self-traveller</td><td>₹1,000</td><td>—</td><td>—</td><td><b>₹1,000</b></td></tr>
      </tbody></table>
    </div>
    <div className="guide-settlement"><div><span>Total contribution dues</span><strong>₹11,500</strong></div><div><span>Separate reimbursement due</span><strong>₹500</strong></div></div>
    <ol className="guide-instructions" start={5}>
      <li>Record the Car A owner's ₹600 payment and another player's ₹500 part-payment. You have collected ₹1,100; ₹10,400 remains pending. Share the WhatsApp Payments update.</li>
      <li>Collect the remainder, reimburse Car B's owner ₹500 and mark it Reimbursed. Pending collections and reimbursements are now ₹0; mark the fixture Completed and share the final summary.</li>
    </ol>
    <div className="guide-tip"><Info size={20}/><p>₹11,500 collected + ₹500 already credited to Car A's owner = ₹12,000 gross expenses. The ₹500 separate payment reimburses Car B's owner and is already included in the gross travel cost.</p></div>
  </section>
}
function Guide() {
  return <div className="guide-page">
    <a className="guide-skip" href="#guide-main">Skip to guide</a>
    <header className="guide-top"><div className="guide-top-inner">
      <a href={guideHref} className="guide-brand"><div className="brand-mark" aria-hidden="true"><span className="bat"/><span className="ball"/></div><span>Cricket Club Manager<small>Match manager</small></span></a>
      <nav aria-label="Main navigation"><a className="guide-current" href="/how-to-use" aria-current="page"><BookOpen size={17}/> How to Use</a><a className="primary guide-cta" href={guideHref}>Get Started <ArrowRight size={17}/></a></nav>
    </div></header>
    <main className="guide-container" id="guide-main">
      <section className="guide-hero">
        <div className="guide-hero-content"><span className="guide-hero-label"><BookOpen size={17}/> How to Use</span>
        <h1>Manage your cricket club with confidence.</h1>
        <p>From your first fixture to the final payment, follow this practical guide to plan matches, organise travel, split expenses and share updates.</p>
        <div className="guide-hero-actions"><a className="guide-cta guide-cta-lime" href={guideHref}>Get Started <ArrowRight size={18}/></a><a className="guide-hero-secondary" href="#club-setup">Start the walkthrough <ChevronRight size={17}/></a></div>
        <div className="guide-privacy"><ShieldCheck size={17}/> No sign-in required to read this guide. Screenshots use fictional records.</div></div>
        <div className="guide-hero-art" aria-hidden="true"><span className="guide-field-ring"/><span className="guide-pitch"/><span className="guide-crease guide-crease-a"/><span className="guide-crease guide-crease-b"/><span className="guide-field-ball"/></div>
      </section>
      <div className="guide-layout">
        <aside className="guide-contents"><nav aria-label="Guide contents"><h2><Menu size={18}/> On this page</h2>
          <ol>{steps.map((s,i)=><li key={s.id}><a href={"#"+s.id}><span className="guide-index">{i+1}</span><s.icon size={17}/>{s.shortTitle}</a></li>)}</ol>
          <a href="#example"><CheckCircle2 size={17}/> Full match example</a><a href="#faq"><Info size={17}/> Frequently asked questions</a>
        </nav></aside>
        <div className="guide-body">
          <div className="guide-welcome"><h2>Follow the match-day workflow</h2><p>Work through the eight steps below, or jump directly to the topic you need.</p></div>
          {steps.map((step,index)=><Step key={step.id} step={step} index={index}/>)}
          <Example/>
          <section id="faq" className="guide-section" aria-labelledby="faq-title"><div className="guide-section-title"><span className="guide-step-icon"><Info size={24}/></span><div><h2 id="faq-title">Frequently asked questions</h2></div></div>
            <div className="guide-faq">{faqs.map(({q,a})=><details key={q}><summary>{q}<ChevronRight size={18}/></summary><p>{a}</p></details>)}</div>
          </section>
          <section className="guide-bottom-cta"><h2>Ready for your first match?</h2><p>Create your account or sign in, set up your club and start planning.</p><a className="guide-cta guide-cta-lime" href={guideHref}>Get Started <ArrowRight size={18}/></a></section>
        </div>
      </div>
      <footer className="guide-footer"><span>Cricket Club Manager · Match manager</span><a href="#guide-main">Back to top ↑</a></footer>
    </main>
  </div>
}
createRoot(document.getElementById("root")!).render(<StrictMode><Guide/></StrictMode>);
