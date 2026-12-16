import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowIcon, BotIcon, ChartIcon, CheckIcon, FailMark, PlayIcon, ShieldIcon } from './icons';
import { useCountUp } from './ui';

export function SceneSwitch() {
  const [night, setNight] = useState(document.documentElement.dataset.scene === 'night');
  function toggle() {
    const value = night ? 'day' : 'night';
    document.documentElement.dataset.scene = value;
    localStorage.setItem('aegentix_scene', value);
    setNight(!night);
  }
  const label = night ? 'Switch to sunrise' : 'Switch to starlight';
  return <button type="button" className="scene-switch" aria-label={label} title={label} onClick={toggle}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {night ? <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></> :
        <path d="M21 13.2A9.2 9.2 0 0 1 10.8 3 9.2 9.2 0 1 0 21 13.2Z"/>}
    </svg>
  </button>;
}

function ExampleCard() {
  const [fixed, setFixed] = useState(true);
  const count = useCountUp(fixed ? 100 : 45, 650);
  return <aside className="preview-glass" aria-label="ShopBot example results">
    <header><span><BotIcon size={19}/> ShopBot</span><div className="version-toggle" aria-label="Demo version">
      {[false, true].map(v => <button key={String(v)} aria-pressed={fixed === v} onClick={() => setFixed(v)}>{v ? 'v2' : 'v1'}</button>)}
    </div></header>
    <div className="sample-metric"><span>{Math.round(count ?? 0)}<small> / 100</small></span>
      <strong aria-live="polite" className={fixed ? 'success' : 'warning'}>{fixed ? <CheckIcon/> : <FailMark/>}{fixed ? 'Ready to ship' : 'Blocked'}</strong>
    </div>
    <div className="sample-track" key={String(fixed)} aria-hidden="true">
      {Array.from({length: 8}, (_, i) => <i key={i} className={!fixed && [2,5,6,7].includes(i) ? 'miss' : ''} style={{animationDelay: i*60+'ms'}} />)}
    </div>
    <footer>Demo run · {fixed ? '8 of 8' : '4 of 8'} passed <a href="#versions" aria-label="Compare ShopBot versions"><ArrowIcon size={18}/></a></footer>
  </aside>;
}

function FlightPath() {
  return <svg className="flight-path" viewBox="0 0 1440 800" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="trail" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#fff" stopOpacity="0"/><stop offset=".33" stopColor="#ffcfaa"/><stop offset=".71" stopColor="#ffe9c4"/><stop offset="1" stopColor="white" stopOpacity="0"/></linearGradient>
      <filter id="shine" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
      <path id="curve" d="M-20 544C246 418 785 628 1156 414S1509 400 1374 474C1214 561 802 564 635 538"/>
    </defs>
    <use href="#curve" stroke="url(#trail)" strokeWidth="6" filter="url(#shine)"/>
    <use href="#curve" stroke="url(#trail)" strokeWidth="1.3"/>
    <use href="#curve" className="trail-spark" stroke="white" strokeDasharray="2 82" strokeLinecap="round" strokeWidth="3"/>
  </svg>;
}

export default function Scenery() {
  return <section className="panorama" id="top" aria-labelledby="hero-title">
    <div className="scenic-bg" aria-hidden="true" />
    <FlightPath />
    <header className="summit-nav">
      <Link to="/" className="brand"><img src="/logo.png" alt=""/>Aegentix</Link>
      <nav className="notch" aria-label="Page sections">
        <a href="#how">How it works</a><a href="#versions">Compare</a><a href="#features">Features</a><a href="#security">Security</a>
      </nav>
      <Link className="login-pill" to="/login">Sign in <ArrowIcon size={17}/></Link>
    </header>
    <div className="scenic-copy">
      <h1 id="hero-title"><span>Test your agents.</span><span>Ship with confidence.</span></h1>
      <p>Run real conversations, verify tool calls, and catch regressions before every release.</p>
    </div>
    <nav className="scene-rail" aria-label="Quick links">
      <a href="#demo" title="Watch demo" aria-label="Watch demo"><PlayIcon size={19}/></a>
      <a href="#rules" title="Tool rules" aria-label="Tool rules"><ShieldIcon size={19}/></a>
      <a href="#versions" title="Compare scores" aria-label="Compare scores"><ChartIcon size={19}/></a>
      <SceneSwitch />
    </nav>
    <div className="scenic-actions">
      <div className="launch-pad">
        <h2>Run your first test</h2>
        <p>Connect an API, an n8n workflow, or a prompt. You can also try ShopBot.</p>
        <div><Link className="button primary" to="/login?mode=signup">Get started <ArrowIcon size={17}/></Link>
        <a href="#demo" className="film"><PlayIcon size={15}/> Watch demo</a></div>
      </div>
      <a className="down-orb" href="#demo" aria-label="Scroll to example run"><ArrowIcon size={25}/></a>
      <ExampleCard />
    </div>
  </section>;
}
