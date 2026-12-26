"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import AdminDashboard from "./admin-dashboard";
import { useCareData } from "./use-care-data";
import { Heart, House, MessagesSquare, BookOpen, ShieldCheck, Leaf, Plus, LockKeyhole, CircleHelp, X, Check, Send, HandHeart, Users, Sprout, Sun, ChevronRight, RefreshCw, LogOut, Menu, Inbox, EyeOff, UserRound, Trash2, CheckCircle2, Search } from "lucide-react";

type View = "home" | "conversations" | "guide" | "adviser" | "admin";
const topics = [
  { name: "Faith & doubt", caption: "Room for your questions", icon: BookOpen, color: "sage" },
  { name: "Relationships", caption: "Connection can be complicated", icon: Heart, color: "rose" },
  { name: "Emotional wellbeing", caption: "Care for what's within", icon: Sun, color: "gold" },
  { name: "Family", caption: "Through every season", icon: Users, color: "blue" },
  { name: "Life & purpose", caption: "Finding your next step", icon: Sprout, color: "lavender" },
  { name: "Something else", caption: "Whatever is on your heart", icon: MessagesSquare, color: "sand" },
];
const statusText: Record<string, string> = { awaiting: "Awaiting reply", replied: "Adviser replied", closed: "Closed" };
function date(value: number) { return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" }); }

function Landscape() {
  return <svg className="landscape" viewBox="0 0 480 400" fill="none" aria-hidden="true"><defs><linearGradient id="sky" x1="240" y1="0" x2="240" y2="400" gradientUnits="userSpaceOnUse"><stop stopColor="#e3ebcf"/><stop offset="1" stopColor="#f4e5bd"/></linearGradient><linearGradient id="hill" x1="300" y1="230" x2="300" y2="400" gradientUnits="userSpaceOnUse"><stop stopColor="#728c70"/><stop offset="1" stopColor="#3b6252"/></linearGradient></defs><path d="M95 400V150a145 145 0 0 1 290 0v250Z" fill="url(#sky)"/><circle cx="294" cy="117" r="42" fill="#fff9dc"/><path d="M95 268Q170 177 255 225Q315 257 385 195V400H95Z" fill="#a6b49a"/><path d="M95 282Q190 240 265 267Q337 286 385 242V400H95Z" fill="#7d947a"/><path d="M95 335Q165 255 247 282Q319 305 385 323V400H95Z" fill="url(#hill)"/><path d="M257 281C170 330 315 333 219 400" stroke="#e5dcc0" strokeWidth="18"/><path d="M349 400V240m0 39-24-18m24 4 22-21m-22 59-28-17m28 4 25-21" stroke="#345746" strokeWidth="4" strokeLinecap="round"/><path d="M323 260q-20-32 1-24q21 9 24 29m24-22q12-31 18-13q1 17-39 44m-29 11q-32-30-27-7q7 17 51 23m26-33q26-21 23-1q-9 17-46 25" fill="#345746"/><path d="M109 400V318m0 31-19-14m19 0 19-16m-19 49-23-15m23 2 20-17" stroke="#345746" strokeWidth="3" strokeLinecap="round"/><path d="M89 334q-15-25 2-19q15 7 18 23m18-20q9-23 14-10q0 14-31 35m-23 9q-23-23-20-5q5 12 41 17m21-26q21-17 18-1q-7 14-37 21" fill="#345746"/><path d="m174 114 8-5 8 5m11-18 7-4 7 4" stroke="#7a8c70" strokeWidth="2" strokeLinecap="round"/><path d="M64 157h20m-10-10v20m326 71h16m-8-8v16" stroke="#a9b699" strokeWidth="2"/></svg>;
}

export default function CareApp({ signedIn, isAdviser, isAdmin }: { signedIn: boolean; isAdviser: boolean; isAdmin: boolean }) {
  const [view, setView] = useState<View>("home");
  const [selected, setSelected] = useState<string | null>(null);
  const [compose, setCompose] = useState<string | null>(null);
  const [info, setInfo] = useState<"privacy" | "help" | null>(null);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [drafts, setDrafts] = useState<Record<string, { body: string; revision: number }>>({});
  const draftsRef = useRef(drafts); draftsRef.current = drafts;
  const pendingRef = useRef(new Set<string>());
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const navToggleRef = useRef<HTMLButtonElement>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [reload, setReload] = useState(0);
  const inbox = view === "adviser";
  const care = useCareData({ signedIn, enabled: view === "home" || view === "conversations" || inbox, inbox, filter, search, selected, reload });
  const { threads, current, loading } = care;
  const error = actionError || care.error;
  const draftKey = `${inbox ? "adviser" : "member"}:${selected ?? ""}`;
  const reply = drafts[draftKey]?.body ?? "";
  const busy = pending.has(draftKey);
  const context = `${view}:${draftKey}`;
  const contextRef = useRef(context); contextRef.current = context;
  function setReply(body: string) {
    setDrafts(value => {
      const next = { ...value, [draftKey]: { body, revision: (value[draftKey]?.revision ?? 0) + 1 } };
      draftsRef.current = next; return next;
    });
  }
  async function load(background = false) { await Promise.all([care.refreshList(background), care.refreshDetail(background)]); }
  useEffect(() => { if (!notice) return; const id = setTimeout(() => setNotice(""), 5000); return () => clearTimeout(id); }, [notice]);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 760px)");
    const update = () => setIsMobile(media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!isMobile || !mobileNav) return;
    const first = sidebarRef.current?.querySelector<HTMLButtonElement>("button");
    first?.focus();
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); setMobileNav(false); }
      if (event.key !== "Tab") return;
      const elements = sidebarRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]');
      if (!elements?.length) return;
      if (event.shiftKey && document.activeElement === elements[0]) { event.preventDefault(); elements[elements.length - 1].focus(); }
      else if (!event.shiftKey && document.activeElement === elements[elements.length - 1]) { event.preventDefault(); elements[0].focus(); }
    }
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); navToggleRef.current?.focus(); };
  }, [isMobile, mobileNav]);
  useEffect(() => {
    if (!Object.values(drafts).some(draft => draft.body.trim())) return;
    function beforeUnload(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = ""; }
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [drafts]);
  function navigate(next: View) { setView(next); setSelected(null); setFilter("all"); setSearch(""); setActionError(""); setDeleteConfirm(false); setMobileNav(false); }
  function start(category = "") { setCompose(category); }
  async function action(data: Record<string, unknown>) {
    if (!current || pendingRef.current.has(draftKey)) return;
    const target = current;
    const targetKey = draftKey;
    const targetContext = context;
    const submittedDraft = draftsRef.current[targetKey];
    pendingRef.current.add(targetKey); setPending(new Set(pendingRef.current)); setActionError("");
    try {
      const res = await fetch("/api/care", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data, id: target.id, inbox, version: target.version }) });
      const result = await res.json() as { error?: string };
      if (!res.ok) {
        if (res.status === 409) await load();
        throw new Error(result.error || "We couldn't save this update. Please try again.");
      }
      if (data.action === "reply") setDrafts(value => {
        if (!submittedDraft || value[targetKey]?.revision !== submittedDraft.revision) return value;
        const next = { ...value, [targetKey]: { body: "", revision: submittedDraft.revision + 1 } };
        draftsRef.current = next; return next;
      });
      if (data.action === "delete") {
        setDrafts(value => {
          const next = { ...value }; delete next[`member:${target.id}`]; delete next[`adviser:${target.id}`];
          draftsRef.current = next; return next;
        });
        if (contextRef.current === targetContext) { setSelected(null); setDeleteConfirm(false); setNotice("Conversation deleted."); }
      }
      if (contextRef.current === targetContext && data.action !== "delete") await care.refreshDetail();
      await care.refreshList();
    } catch (e) { if (contextRef.current === targetContext) setActionError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { pendingRef.current.delete(targetKey); setPending(new Set(pendingRef.current)); }
  }
  const visible = threads;

  return <div className="app-shell">
    <button ref={navToggleRef} className="mobile-toggle icon-button" aria-label={mobileNav ? "Close navigation" : "Open navigation"} aria-expanded={mobileNav} aria-controls="main-navigation" onClick={() => setMobileNav(!mobileNav)}><Menu size={22}/></button>
    {mobileNav && <div className="nav-scrim" onClick={() => setMobileNav(false)}/>}
    <aside id="main-navigation" ref={sidebarRef} className={`sidebar ${mobileNav ? "mobile-open" : ""}`} inert={isMobile && !mobileNav} role={isMobile && mobileNav ? "dialog" : undefined} aria-modal={isMobile && mobileNav ? true : undefined} aria-label="Main navigation">
      <button className="brand" onClick={() => navigate("home")} aria-label="4Christ home"><span className="brand-mark">✝</span><span>4Christ<span className="brand-dot">.</span></span></button>
      <p className="sidebar-tagline">Faith. Hope. A listening ear.</p>
      <p className="nav-label">YOUR SPACE</p>
      <nav>
        <button className={view === "home" ? "nav-item active" : "nav-item"} onClick={() => navigate("home")}><House size={19}/> Home</button>
        <button className={view === "conversations" ? "nav-item active" : "nav-item"} onClick={() => navigate("conversations")}><MessagesSquare size={19}/> My conversations</button>
        <button className={view === "guide" ? "nav-item active" : "nav-item"} onClick={() => navigate("guide")}><BookOpen size={19}/> How it works</button>
        {isAdviser && <><p className="nav-label adviser-label">CARE TEAM</p><button className={inbox ? "nav-item active" : "nav-item"} onClick={() => navigate("adviser")}><Inbox size={19}/> Adviser inbox</button></>}
        {isAdmin && <button className={view === "admin" ? "nav-item active" : "nav-item"} onClick={() => navigate("admin")}><ShieldCheck size={19}/> Admin dashboard</button>}
      </nav>
      <div className="sidebar-bottom">
        <div className="little-card"><span className="tiny-leaf"><Leaf size={21}/></span><h3>A little reminder</h3><p>You are seen. You are loved.<br/>You belong here.</p><span className="little-line"/></div>
        <button className="nav-item subtle" onClick={() => { setMobileNav(false); setInfo("privacy"); }}><ShieldCheck size={18}/> Privacy & trust</button>
        <button className="nav-item subtle" onClick={() => { setMobileNav(false); setInfo("help"); }}><CircleHelp size={18}/> Need urgent help?</button>
        <div className="sidebar-footer">ROOTED IN LOVE · GALATIANS 6:2</div>
      </div>
    </aside>
    <div className="main-shell" inert={isMobile && mobileNav}>
      <header className="topbar"><div><span className="topbar-title">A place to be heard</span><span className="topbar-divider"/><span className="topbar-subtitle">Come as you are.</span></div><div className="account"><span className="private-label"><LockKeyhole size={14}/> Your private space</span>{signedIn ? <a className="account-button" href="/signout" target="_top" aria-label="Sign out"><UserRound size={18}/><LogOut size={15}/></a> : <a className="signin" href="/signin" target="_top">Sign in</a>}</div></header>
      <main>
        {view === "admin" && isAdmin && <AdminDashboard manageConversations={() => navigate("adviser")} />}
        {view === "home" && <>
          <div className="page-intro"><div><p className="eyebrow">A LITTLE FAITH. A LITTLE COURAGE. A FRESH START.</p><h1>Welcome, friend <span className="welcome-leaf"><Leaf size={27}/></span></h1><p>Whatever this season holds, you don't have to walk through it alone.</p></div><span className="intro-emblem"><HandHeart size={27}/></span></div>
          <section className="hero"><div className="hero-copy"><span className="hero-kicker"><span/> GRACE FOR EVERY SEASON</span><h2>You don't have to<br/>carry it <em>alone.</em></h2><p>Share what's on your heart. Find a listening ear,<br className="desktop-break"/> Christ-centered encouragement, and a next step.</p><button className="button primary" onClick={() => start()}><Plus size={18}/> Start a conversation</button><span className="hero-footnote"><LockKeyhole size={13}/> Share by name or stay anonymous to your adviser</span></div><Landscape/></section>
          <div className="home-columns"><div className="home-main"><section className="topics-section"><div className="section-heading"><div><h2>What's on your heart?</h2><p>There's room for all of it here.</p></div><span className="small-muted">A place to start</span></div><div className="topic-grid">{topics.map(t => <button className="topic-card" key={t.name} onClick={() => start(t.name)}><span className={`topic-icon ${t.color}`}><t.icon size={22} strokeWidth={1.65}/></span><strong>{t.name}</strong><span>{t.caption}</span><ChevronRight className="topic-chevron" size={17}/></button>)}</div></section>
          <section className="recent-section"><div className="section-heading"><h2>Your conversations</h2><button className="text-button" onClick={() => navigate("conversations")}>View all</button></div>{loading ? <div className="empty-compact">Loading your conversations…</div> : threads.length > 0 ? threads.slice(0, 2).map(t => <button className="conversation-row" key={t.id} onClick={() => { navigate("conversations"); setSelected(t.id); }}><span className="row-icon"><MessagesSquare size={20}/></span><span><strong>{t.title}</strong><small>{t.category} · {date(t.updatedAt)}</small></span><span className={`status ${t.status}`}>{statusText[t.status]}</span><ChevronRight size={17}/></button>) : <div className="empty-compact"><MessagesSquare size={24}/><div><strong>Your first step can be a small one.</strong><p>When you're ready, your conversations will live here.</p></div><button className="text-button" onClick={() => start()}>Let's talk</button></div>}</section></div>
          <aside className="home-aside"><section className="verse-card"><span className="quote-mark">“</span><p>Bear ye one another's<br/>burdens, and so fulfil<br/>the law of Christ.</p><span className="verse-ref">GALATIANS 6:2 · KJV</span><Leaf className="verse-leaf" size={71} strokeWidth={0.7}/></section><section className="trust-card"><span className="trust-icon"><ShieldCheck size={23}/></span><h3>Your story matters.<br/>Your privacy does, too.</h3><p>Choose what to share. Your conversation is visible only to you and the approved adviser team.</p><button className="text-button" onClick={() => { setMobileNav(false); setInfo("privacy"); }}>Our approach to privacy <ChevronRight size={14}/></button></section></aside></div>
          <div className="bottom-note"><HandHeart size={17}/><p>A human connection, rooted in faith. No judgment. Just a place to begin.</p></div>
        </>}

        {(view === "conversations" || inbox) && <>
          <div className="page-intro"><div><p className="eyebrow">{inbox ? "LISTEN WITH COMPASSION. RESPOND WITH CARE." : "ONE CONVERSATION AT A TIME"}</p><h1>{inbox ? "Adviser inbox" : "Your conversations"}</h1><p>{inbox ? "A shared space for the approved care team. Take a conversation before replying." : "A private place to share, be heard, and take your next step."}</p></div>{!inbox && <button className="button primary" onClick={() => start()}><Plus size={18}/> New conversation</button>}</div>
          {!signedIn ? <div className="large-empty"><span className="empty-icon"><LockKeyhole size={32}/></span><h2>Your conversations stay with you.</h2><p>Sign in to start a private conversation and return to your replies.<br/>You can still keep your name hidden from advisers.</p><a className="button primary" href="/signin" target="_top">Sign in to continue</a></div> : <>
          <div className="inbox-toolbar"><div className="tabs">{(inbox ? [["all", "All"], ["unassigned", "Unassigned"], ["mine", "Assigned to me"], ["closed", "Closed"]] : [["all", "All conversations"], ["awaiting", "Awaiting reply"], ["replied", "Replied"], ["closed", "Closed"]]).map(([key, label]) => <button key={key} className={filter === key ? "tab selected" : "tab"} onClick={() => setFilter(key)}>{label}</button>)}</div><button className="icon-button" aria-label="Refresh conversations" onClick={() => void load()}><RefreshCw size={18} className={loading ? "spin" : ""}/></button></div>
          <div className="conversation-layout"><section className="thread-list"><label className="search"><Search size={17}/><input placeholder="Find a conversation" aria-label="Find a conversation" value={search} onChange={e => setSearch(e.target.value)}/></label>{loading ? <p className="list-empty">Loading conversations…</p> : visible.length === 0 ? <div className="list-empty"><MessagesSquare size={28}/><h3>{(search || filter !== "all") ? "No matches here" : "A place for your story"}</h3><p>{(search || filter !== "all") ? "Try another filter or search." : inbox ? "New member conversations will appear here." : "Start whenever you're ready."}</p></div> : visible.map(t => <button key={t.id} className={`thread-preview ${selected === t.id ? "chosen" : ""}`} onClick={() => { setSelected(t.id); setDeleteConfirm(false); setActionError(""); }}><div><span className={`status ${t.status}`}>{statusText[t.status]}</span><small>{date(t.updatedAt)}</small></div><h3>{t.title}</h3><p>{t.lastMessage?.body}</p><span className="thread-meta">{t.name ? <UserRound size={13}/> : <EyeOff size={13}/>} {t.name || "Anonymous"} · {t.category}</span>{inbox && <small className="assignment">{t.assignedToMe ? "Assigned to you" : t.assigned ? "Assigned to another adviser" : "Unassigned"}{t.isOwn ? " · Your own conversation" : ""}</small>}</button>)}{care.nextCursor && <button className="text-button pagination-button" disabled={care.loadingMore} onClick={() => void care.loadMore()}>{care.loadingMore ? "Loading older conversations..." : "Load older conversations"}</button>}</section>
          <section className="thread-panel" aria-busy={care.loadingThread}>{care.loadingThread && !current ? <div className="select-thread" role="status">Loading conversation...</div> : !current ? <div className="select-thread"><span className="empty-icon"><MessagesSquare size={32}/></span><h2>A listening ear is a beginning.</h2><p>Choose a conversation to read and reply.</p></div> : <><div className="thread-header"><span className="eyebrow">{current.category}</span><h2>{current.title}</h2><div className="thread-header-meta"><span>{current.name ? <UserRound size={14}/> : <EyeOff size={14}/>} {current.name || "Anonymous"}</span><span className={`status ${current.status}`}>{statusText[current.status]}</span></div></div><div className="message-list">{care.olderCursor && <button className="text-button pagination-button" disabled={care.loadingOlder} onClick={() => void care.loadOlder()}>{care.loadingOlder ? "Loading older messages..." : "Load older messages"}</button>}{current.messages.map(m => <article className={`message ${m.role}`} key={m.id}><div><strong>{m.role === "adviser" ? "Christian adviser" : inbox ? current.name || "Anonymous member" : "You"}</strong><time>{date(m.createdAt)} · {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time></div><p>{m.body}</p></article>)}{current.status === "awaiting" && <p className="waiting-note"><HandHeart size={16}/> {inbox ? "This member is waiting for a thoughtful reply." : "Your message is waiting for an adviser. Replies are not immediate."}</p>}</div><div className="reply-area">{inbox && (current.isOwn || (!isAdmin && !current.assignedToMe)) ? <div className="claim-panel"><p>{current.isOwn ? "Another adviser needs to respond to your own conversation." : current.assigned ? "Another adviser is caring for this conversation." : "Take this conversation to follow up with this member."}</p>{!current.assigned && !current.isOwn && <button className="button primary" disabled={busy} onClick={() => void action({ action: "claim" })}>Take conversation</button>}</div> : <>{current.status !== "closed" && <form onSubmit={e => { e.preventDefault(); void action({ action: "reply", body: reply }); }}><label htmlFor="reply">{inbox ? "Your reply" : "Continue the conversation"}</label><textarea id="reply" placeholder={inbox ? "Listen first. Offer encouragement and a thoughtful next step…" : "Write what's on your heart…"} value={reply} onChange={e => setReply(e.target.value)} required maxLength={6000} rows={3}/><p className="draft-note">Your draft stays here while you switch conversations.</p><div className="reply-footer"><span><LockKeyhole size={13}/> Only you and the care team</span><button className="button primary small" disabled={busy || !reply.trim()}><Send size={15}/>{busy ? "Sending…" : "Send reply"}</button></div></form>}<div className="thread-actions"><button className="text-button" disabled={busy} onClick={() => void action({ action: "status", status: current.status === "closed" ? "awaiting" : "closed" })}><CheckCircle2 size={15}/>{current.status === "closed" ? "Reopen conversation" : "Close conversation"}</button>{!inbox && <button className="text-button danger" onClick={() => setDeleteConfirm(true)}><Trash2 size={15}/> Delete</button>}</div></>}{inbox && isAdmin && <div className="thread-actions admin-thread-actions"><span className="admin-role-label"><ShieldCheck size={14}/> Admin controls</span>{!current.isOwn && !current.assignedToMe && <button className="text-button" disabled={busy} onClick={() => void action({ action: "claim" })}>Take over conversation</button>}{current.assigned && <button className="text-button" disabled={busy} onClick={() => void action({ action: "release" })}>Release to team</button>}{current.isOwn && <button className="text-button" disabled={busy} onClick={() => void action({ action: "status", status: current.status === "closed" ? "awaiting" : "closed" })}>{current.status === "closed" ? "Reopen conversation" : "Close conversation"}</button>}<button className="text-button danger" onClick={() => setDeleteConfirm(true)}><Trash2 size={15}/> Delete conversation</button></div>}{deleteConfirm && <div className="delete-confirm"><p>Delete this conversation and all its messages? This cannot be undone.</p><button className="button danger-button small" disabled={busy} onClick={() => void action({ action: "delete" })}>Delete permanently</button><button className="text-button" onClick={() => setDeleteConfirm(false)}>Keep conversation</button></div>}</div></>}</section></div></>}
        </>}

        {view === "guide" && <><div className="page-intro"><div><p className="eyebrow">A SIMPLE STEP TOWARD SUPPORT</p><h1>A listening ear. A little hope.</h1><p>You don't need the perfect words. You just need a place to start.</p></div></div><section className="guide-grid">{[{ icon: Heart, title: "Share what's on your heart", text: "Choose a topic and tell us what you're walking through. Share your name or keep it hidden from the adviser team." }, { icon: HandHeart, title: "Be met with compassion", text: "An approved Christian adviser reads your message and responds with personal encouragement and thoughtful guidance." }, { icon: MessagesSquare, title: "Keep the conversation going", text: "Return to your private inbox to read replies, ask questions, and take the next step at your own pace." }].map(g => <article key={g.title} className="guide-card"><span className="topic-icon sage"><g.icon size={26}/></span><h2>{g.title}</h2><p>{g.text}</p></article>)}</section><section className="expectations"><h2>A few things to know</h2><details open><summary>Who will read my message?</summary><p>Only you and the approved adviser team can read your conversation. The inbox is shared across the team, and one adviser takes responsibility for replying. Messages are never posted to a public feed.</p></details><details><summary>How does anonymous sharing work?</summary><p>You sign in so you can return to your conversation. When you choose anonymous sharing, your account name and email are not shown to advisers. Your conversation remains linked to an account in our system. Avoid names, locations, or other identifying details in the message if you want to remain anonymous to the care team.</p></details><details><summary>When will I hear back?</summary><p>Replies are written by people and are not immediate. There is no guaranteed response time. Your inbox refreshes while you're here; return to it to check for a reply. Email notifications are not available yet.</p></details><details><summary>What kind of support is this?</summary><p>This is a place for Christian encouragement and spiritual support. Advisers are not represented as licensed clinicians. This service does not provide emergency, medical, or legal care. If you're in immediate danger, contact your local emergency services.</p></details><button className="button primary" onClick={() => start()}><Plus size={18}/> Start a conversation</button></section></>}
        {error && <div className="error-banner" role="alert">{error}<button className="text-button" onClick={() => { setActionError(""); void load(); }}>Try again</button></div>}
        <footer className="page-footer"><span>4Christ · A little hope goes a long way.</span><button onClick={() => { setMobileNav(false); setInfo("privacy"); }}>Privacy & trust</button></footer>
      </main>
    </div>
    {notice && <div className="toast" role="status"><Check size={18}/>{notice}</div>}
    {compose !== null && <ComposeModal category={compose} signedIn={signedIn} close={() => setCompose(null)} saved={async id => { setCompose(null); navigate("conversations"); setSelected(id); setNotice("Your conversation has been shared with the care team."); setReload(value => value + 1); }}/ >}
    {info && <Modal title={info === "privacy" ? "Your story is yours to share." : "When you need help right now"} close={() => setInfo(null)}><span className="topic-icon sage">{info === "privacy" ? <ShieldCheck size={25}/> : <HandHeart size={25}/>}</span>{info === "privacy" ? <div className="info-copy"><p>Your conversations are private to you and the approved Christian adviser team. They are not shared with other members or published online.</p><h3>Anonymous to your advisers</h3><p>Anonymous sharing hides your account name and email from the adviser inbox. Your messages are still linked to your signed-in account in our system. Details you include in a message may identify you.</p><h3>You're in control</h3><p>You can close a conversation or delete it and its messages from your inbox. Keep personal contact, financial, or other sensitive details out of messages unless needed.</p><h3>Before you share</h3><p>This is an early version of 4Christ. Messages are stored by the hosting service; this is not an end-to-end encrypted messenger. The approved adviser team has not been independently credentialed by this platform.</p></div> : <div className="info-copy"><p>4Christ is not monitored continuously and cannot provide emergency support.</p><p>If you or someone else is in immediate danger, contact local emergency services or go to the nearest emergency department. If you can, reach out to someone you trust who can stay with you.</p><p>For ongoing concerns, a qualified local professional can help alongside spiritual support.</p></div>}<button className="button primary" onClick={() => setInfo(null)}>Got it</button></Modal>}
  </div>;
}

function Modal({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow; document.body.style.overflow = "hidden";
    ref.current?.focus();
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab") {
        const elements = ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), textarea, select, [tabindex="0"]');
        if (!elements?.length) return;
        const first = elements[0], last = elements[elements.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener("keydown", key);
    return () => { document.body.style.overflow = oldOverflow; document.removeEventListener("keydown", key); previous?.focus(); };
  }, []);
  return <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" ref={ref} tabIndex={-1}><div className="modal-heading"><h2 id="modal-title">{title}</h2><button className="icon-button" onClick={close} aria-label="Close dialog"><X size={21}/></button></div>{children}</div></div>;
}

function ComposeModal({ category, signedIn, close, saved }: { category: string; signedIn: boolean; close: () => void; saved: (id: string) => Promise<void> }) {
  const [anonymous, setAnonymous] = useState(true);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  const safeClose = useCallback(() => { if (busy) return; if (body.trim()) setConfirmClose(true); else close(); }, [body, busy, close]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError("");
    const form = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/care", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "create", category: form.get("category"), title: form.get("title"), name: form.get("name"), anonymous, body }) });
      const data = await res.json() as { id: string; error?: string }; if (!res.ok) throw new Error(data.error); await saved(data.id);
    } catch (e) { setError(e instanceof Error ? e.message : "We couldn't send your message. Please try again."); }
    finally { setBusy(false); }
  }
  return <Modal title="What's on your heart?" close={safeClose}>{!signedIn ? <div className="signin-prompt"><span className="empty-icon"><LockKeyhole size={30}/></span><h3>A private conversation starts here.</h3><p>Sign in to save your conversation and return to replies. You can choose to remain anonymous to the adviser team.</p><a className="button primary" href="/signin" target="_top">Sign in to continue</a></div> : <form onSubmit={submit} className="compose-form"><p className="modal-description">You don't need the perfect words. Start with where you are.</p><fieldset disabled={busy}><legend>How would you like to share?</legend><div className="identity-options"><label className={anonymous ? "identity-option selected" : "identity-option"}><input type="radio" name="identity" checked={anonymous} onChange={() => setAnonymous(true)}/><EyeOff size={21}/><strong>Stay anonymous</strong><span>Your name stays hidden</span></label><label className={!anonymous ? "identity-option selected" : "identity-option"}><input type="radio" name="identity" checked={!anonymous} onChange={() => setAnonymous(false)}/><UserRound size={21}/><strong>Share by name</strong><span>A more personal connection</span></label></div>{!anonymous && <label>Your name<input name="name" required maxLength={80} autoComplete="off" placeholder="The name you'd like your adviser to use"/></label>}<label>What is this about?<select name="category" defaultValue={category} required><option value="" disabled>Choose a topic</option>{topics.map(t => <option key={t.name}>{t.name}</option>)}</select></label><label>A few words to describe it<input name="title" placeholder="Give your conversation a short title" minLength={3} maxLength={120} required/></label><label>Your message<textarea name="body" placeholder="What have you been walking through? What kind of support would help?" minLength={10} maxLength={6000} required rows={5} value={body} onChange={e => setBody(e.target.value)}/></label><div className="character-count">{body.length.toLocaleString()} / 6,000</div><p className="privacy-note"><LockKeyhole size={15}/>{anonymous ? "Your account name and email are hidden from advisers. Avoid identifying details in your message." : "Your chosen name and message will be visible to the approved adviser team."}</p><label className="consent"><input type="checkbox" required/><span>I understand this is private Christian support, replies are not immediate, and this is not an emergency service.</span></label></fieldset>{error && <p className="form-error" role="alert">{error}</p>}{confirmClose && <div className="delete-confirm"><p>Discard your unsent message?</p><button type="button" className="text-button danger" onClick={close}>Discard message</button><button type="button" className="text-button" onClick={() => setConfirmClose(false)}>Keep writing</button></div>}<button className="button primary send-message" disabled={busy}><Send size={17}/>{busy ? "Sharing…" : "Share with an adviser"}</button></form>}</Modal>;
}
