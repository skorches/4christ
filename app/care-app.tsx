"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import AdminDashboard from "./admin-dashboard";
import { useCareData } from "./use-care-data";
import { ArrowLeft, Heart, House, MessagesSquare, BookOpen, ShieldCheck, Leaf, Plus, LockKeyhole, CircleHelp, X, Check, Send, HandHeart, Users, Sprout, Sun, ChevronRight, RefreshCw, LogOut, Menu, Inbox, EyeOff, UserRound, Trash2, CheckCircle2, Search } from "lucide-react";

type View = "home" | "conversations" | "guide" | "adviser" | "admin";
const topics = [
  { name: "Faith & doubt", caption: "Questions about God", icon: BookOpen, color: "sage" },
  { name: "Relationships", caption: "Friends, dating or marriage", icon: Heart, color: "rose" },
  { name: "Emotional wellbeing", caption: "Stress, grief or loneliness", icon: Sun, color: "gold" },
  { name: "Family", caption: "Parenting or family conflict", icon: Users, color: "blue" },
  { name: "Life & purpose", caption: "Work, calling or change", icon: Sprout, color: "lavender" },
  { name: "Something else", caption: "Anything on your mind", icon: MessagesSquare, color: "sand" },
];
const adviserFilters = [["all", "All"], ["unassigned", "Unassigned"], ["mine", "Assigned to me"], ["closed", "Closed"]];
const memberFilters = [["all", "All conversations"], ["awaiting", "Awaiting reply"], ["replied", "Replied"], ["closed", "Closed"]];
const statusText: Record<string, string> = { awaiting: "Awaiting reply", replied: "Adviser replied", closed: "Closed" };
function date(value: number) { return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" }); }

function useDraftWarning(hasDraft: boolean) {
  useEffect(() => {
    if (!hasDraft) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [hasDraft]);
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
  const listRef = useRef<HTMLElement>(null);
  const lastRow = useRef<HTMLButtonElement | null>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [reload, setReload] = useState(0);
  const inbox = view === "adviser";
  const care = useCareData({ signedIn, enabled: view === "home" || view === "conversations" || inbox, inbox, filter, search, selected, reload });
  const { threads, current, loading } = care;
  const showThread = isMobile && !!selected;
  const newestMessage = current?.messages.at(-1)?.id;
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
    const media = window.matchMedia("(max-width: 1000px)");
    const update = () => {
      setIsMobile(media.matches);
      if (!media.matches) setMobileNav(false);
    };
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useLayoutEffect(() => {
    if (!isMobile || !mobileNav) return;
    const first = sidebarRef.current?.querySelector<HTMLButtonElement>("button");
    first?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); setMobileNav(false); }
      if (event.key !== "Tab") return;
      const elements = sidebarRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]');
      if (!elements?.length) return;
      if (event.shiftKey && document.activeElement === elements[0]) { event.preventDefault(); elements[elements.length - 1].focus(); }
      else if (!event.shiftKey && document.activeElement === elements[elements.length - 1]) { event.preventDefault(); elements[0].focus(); }
    }
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", key);
      navToggleRef.current?.focus();
    };
  }, [isMobile, mobileNav]);
  useDraftWarning(Object.values(drafts).some(draft => draft.body.trim()));
  useLayoutEffect(() => {
    followLatest.current = true;
  }, [selected]);
  useLayoutEffect(() => {
    if (!showThread) return;
    window.scrollTo(0, 0);
    backRef.current?.focus({ preventScroll: true });
  }, [showThread, selected]);
  useLayoutEffect(() => {
    const list = messagesRef.current;
    if (list && followLatest.current) list.scrollTop = list.scrollHeight;
  }, [selected, newestMessage]);

  function backToList() {
    setSelected(null);
    setActionError("");
    setDeleteConfirm(false);
    requestAnimationFrame(() => {
      const row = lastRow.current;
      if (row?.isConnected) row.focus();
      else listRef.current?.querySelector("input")?.focus();
    });
  }
  function toggleStatus() {
    void action({ action: "status", status: current?.status === "closed" ? "awaiting" : "closed" });
  }
  function navigate(next: View) {
    window.scrollTo(0, 0);
    lastRow.current = null;
    setView(next);
    setSelected(null);
    setFilter("all");
    setSearch("");
    setActionError("");
    setDeleteConfirm(false);
    setMobileNav(false);
  }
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
      if (contextRef.current === targetContext && data.action !== "delete") {
        if (data.action === "reply") followLatest.current = true;
        await care.refreshDetail();
      }
      await care.refreshList();
    } catch (e) { if (contextRef.current === targetContext) setActionError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { pendingRef.current.delete(targetKey); setPending(new Set(pendingRef.current)); }
  }

  return <div className="app-shell">
    <button
      ref={navToggleRef}
      className="mobile-toggle icon-button"
      aria-label="Open navigation"
      aria-expanded={mobileNav}
      aria-controls="main-navigation"
      onClick={() => setMobileNav(true)}
    >
      <Menu size={23} />
    </button>
    {mobileNav && <div className="nav-scrim" onClick={() => setMobileNav(false)} />}
    <aside
      id="main-navigation"
      ref={sidebarRef}
      className={`sidebar ${mobileNav ? "mobile-open" : ""}`}
      inert={isMobile && !mobileNav}
      role={isMobile && mobileNav ? "dialog" : undefined}
      aria-modal={isMobile && mobileNav ? true : undefined}
      aria-label="Main navigation"
    >
      <div className="sidebar-header">
        <button className="brand" onClick={() => navigate("home")} aria-label="4Christ home">
          <span className="brand-mark" aria-hidden="true" />4Christ
        </button>
        <button className="icon-button mobile-close" onClick={() => setMobileNav(false)} aria-label="Close menu">
          <X size={22} />
        </button>
      </div>
      <nav aria-label="Your space">
        <button className="nav-item" aria-current={view === "home" ? "page" : undefined} onClick={() => navigate("home")}>
          <House size={20} /> Home
        </button>
        <button className="nav-item" aria-current={view === "conversations" ? "page" : undefined} onClick={() => navigate("conversations")}>
          <MessagesSquare size={20} /> My conversations
        </button>
        <button className="nav-item" aria-current={view === "guide" ? "page" : undefined} onClick={() => navigate("guide")}>
          <BookOpen size={20} /> How it works
        </button>
        {isAdviser && <>
          <p className="nav-label">Care team</p>
          <button className="nav-item" aria-current={inbox ? "page" : undefined} onClick={() => navigate("adviser")}>
            <Inbox size={20} /> Adviser inbox
          </button>
        </>}
        {isAdmin && (
          <button className="nav-item" aria-current={view === "admin" ? "page" : undefined} onClick={() => navigate("admin")}>
            <ShieldCheck size={20} /> Admin dashboard
          </button>
        )}
      </nav>
      <div className="sidebar-bottom">
        <button className="nav-item" onClick={() => { setMobileNav(false); setInfo("privacy"); }}>
          <ShieldCheck size={19} /> Privacy & trust
        </button>
        <button className="nav-item" onClick={() => { setMobileNav(false); setInfo("help"); }}>
          <CircleHelp size={19} /> Need urgent help?
        </button>
      </div>
    </aside>
    <div className="main-shell" inert={isMobile && mobileNav}>
      <header className="topbar">
        <span className="topbar-title">A place to be heard</span>
        <button className="brand mobile-brand" onClick={() => navigate("home")}>
          <span className="brand-mark" aria-hidden="true" />4Christ
        </button>
        <div className="account">
          <span className="private-label"><LockKeyhole size={16} /> Your private space</span>
          {signedIn ? (
            <a className="signin" href="/signout" target="_top"><LogOut size={16} /> Sign out</a>
          ) : <a className="signin" href="/signin" target="_top">Sign in</a>}
        </div>
      </header>
      <main>
        {notice && <div className="toast" role="status"><Check size={18} />{notice}</div>}
        {error && <div className="error-banner" role="alert">
          {error}
          <button className="text-button" onClick={() => { setActionError(""); void load(); }}>Try again</button>
        </div>}
        {view === "admin" && isAdmin && <AdminDashboard manageConversations={() => navigate("adviser")} />}
        {view === "home" && <>
          <section className="hero">
            <div className="hero-copy">
              <h1>Welcome, friend <Leaf size={20} aria-hidden="true" /></h1>
              <h2>You don't have to<br />carry it <em>alone.</em></h2>
              <p>Share what's on your heart in a private conversation with a Christian adviser.</p>
              <button className="button primary" onClick={() => start()}>
                <MessagesSquare size={19} /> Start a conversation
              </button>
              <span className="hero-footnote">
                <LockKeyhole size={15} /> Share by name or stay anonymous.
              </span>
            </div>
          </section>
          <section className="topics-section">
            <div className="section-heading">
              <h2>What's on your heart?</h2>
              <button className="text-button" onClick={() => navigate("guide")}>
                How it works <ChevronRight size={16} />
              </button>
            </div>
            <div className="home-columns">
              <div className="topic-grid">
                {topics.map(t => (
                  <button className="topic-card" key={t.name} onClick={() => start(t.name)}>
                    <span className={`topic-icon ${t.color}`}><t.icon size={23} strokeWidth={1.7} /></span>
                    <span className="topic-copy"><strong>{t.name}</strong><span>{t.caption}</span></span>
                    <ChevronRight className="topic-chevron" size={18} />
                  </button>
                ))}
              </div>
              <figure className="verse-card">
                <span className="quote-mark" aria-hidden="true">“</span>
                <blockquote>Bear ye one another's burdens, and so fulfil the law of Christ.</blockquote>
                <figcaption>Galatians 6:2 · KJV</figcaption>
                <Leaf className="verse-leaf" size={94} strokeWidth={0.8} aria-hidden="true" />
              </figure>
            </div>
          </section>
          {signedIn && (loading || threads.length > 0) && (
            <section className="recent-section">
              <div className="section-heading">
                <h2>Your conversations</h2>
                <button className="text-button" onClick={() => navigate("conversations")}>
                  View all <ChevronRight size={16} />
                </button>
              </div>
              {loading ? <p role="status">Loading your conversations…</p> : threads.slice(0, 2).map(t => (
                <button className="conversation-row" key={t.id} onClick={() => {
                  navigate("conversations");
                  setSelected(t.id);
                }}>
                  <span className="row-icon"><MessagesSquare size={20} /></span>
                  <span><strong>{t.title}</strong><small>{t.category} · {date(t.updatedAt)}</small></span>
                  <span className={`status ${t.status}`}>{statusText[t.status]}</span>
                  <ChevronRight size={17} />
                </button>
              ))}
            </section>
          )}
        </>}

        {(view === "conversations" || inbox) && <>
          {showThread ? (
            <button className="text-button back-to-list" ref={backRef} onClick={backToList}>
              <ArrowLeft size={18} /> {inbox ? "Back to adviser inbox" : "Back to conversations"}
            </button>
          ) : (
            <div className="page-intro">
              <div>
                <h1>{inbox ? "Adviser inbox" : "Your conversations"}</h1>
                <p>{inbox ? "Take a conversation before replying." : "Only you and the approved care team can read these conversations."}</p>
              </div>
              {!inbox && signedIn && (
                <button className="button primary" onClick={() => start()}>
                  <Plus size={18} /> New conversation
                </button>
              )}
            </div>
          )}
          {!signedIn ? (
            <div className="large-empty">
              <span className="empty-icon"><LockKeyhole size={32} /></span>
              <h2>Sign in to see your conversations</h2>
              <p>You can still keep your name hidden from advisers.</p>
              <a className="button primary" href="/signin" target="_top">Sign in to continue</a>
            </div>
          ) : <>
            {!showThread && (
              <div className="inbox-toolbar">
                <div className="tabs" role="group" aria-label="Filter conversations">
                  {(inbox ? adviserFilters : memberFilters).map(([key, label]) => (
                    <button key={key} className={filter === key ? "tab selected" : "tab"}
                      aria-pressed={filter === key} onClick={() => setFilter(key)}>
                      {label}
                    </button>
                  ))}
                </div>
                <button className="icon-button" aria-label="Refresh conversations" onClick={() => void load()}>
                  <RefreshCw size={18} className={loading ? "spin" : ""} />
                </button>
              </div>
            )}
            <div className={showThread ? "conversation-layout has-thread" : "conversation-layout"}>
              <section className="thread-list" aria-label="Conversations" ref={listRef}>
                <label className="search">
                  <Search size={18} />
                  <input type="search" placeholder="Find a conversation" aria-label="Find a conversation"
                    maxLength={200} value={search} onChange={e => setSearch(e.target.value)} />
                </label>
                {loading ? <p className="list-empty" role="status">Loading conversations…</p> : threads.length === 0 ? (
                  <div className="list-empty">
                    <MessagesSquare size={28} />
                    {search || filter !== "all" ? <>
                      <h3>No matching conversations</h3>
                      <button className="text-button" onClick={() => { setFilter("all"); setSearch(""); }}>
                        Clear search and filters
                      </button>
                    </> : <>
                      <h3>No conversations yet</h3>
                      <p>{inbox ? "New member conversations will appear here." : "Start a conversation when you're ready."}</p>
                    </>}
                  </div>
                ) : threads.map(t => (
                  <button key={t.id} className={selected === t.id ? "thread-preview chosen" : "thread-preview"}
                    aria-current={selected === t.id ? "true" : undefined}
                    onClick={event => {
                      lastRow.current = event.currentTarget;
                      setSelected(t.id);
                      setDeleteConfirm(false);
                      setActionError("");
                    }}>
                    <div>
                      <span className={`status ${t.status}`}>{statusText[t.status]}</span>
                      <small>{date(t.updatedAt)}</small>
                    </div>
                    <h3>{t.title}</h3>
                    <p>{t.lastMessage?.body}</p>
                    <span className="thread-meta">
                      {t.name ? <UserRound size={14} /> : <EyeOff size={14} />}
                      {t.name || "Anonymous"} · {t.category}
                    </span>
                    {inbox && <small className="assignment">
                      {t.assignedToMe ? "Assigned to you" : t.assigned ? "Assigned to another adviser" : "Unassigned"}
                      {t.isOwn ? " · Your own conversation" : ""}
                    </small>}
                  </button>
                ))}
                {care.nextCursor && (
                  <button className="text-button pagination-button" disabled={care.loadingMore} onClick={() => void care.loadMore()}>
                    {care.loadingMore ? "Loading older conversations…" : "Load older conversations"}
                  </button>
                )}
              </section>
              <section className="thread-panel" aria-busy={care.loadingThread} aria-label="Conversation">
                {care.loadingThread && !current ? (
                  <div className="select-thread" role="status">Loading conversation…</div>
                ) : !current ? (
                  <div className="select-thread">
                    <span className="empty-icon"><MessagesSquare size={32} /></span>
                    <h2>{selected ? "Conversation unavailable" : "Choose a conversation"}</h2>
                    {!selected && <p>Select a conversation to read and reply.</p>}
                  </div>
                ) : <>
                  <div className="thread-header">
                    <span className="eyebrow">{current.category}</span>
                    <h2>{current.title}</h2>
                    <div className="thread-header-meta">
                      <span>{current.name ? <UserRound size={16} /> : <EyeOff size={16} />}{current.name || "Anonymous"}</span>
                      <span className={`status ${current.status}`}>{statusText[current.status]}</span>
                    </div>
                  </div>
                  <div className="message-list" ref={messagesRef} tabIndex={0} role="region" aria-label="Messages"
                    onScroll={event => {
                      const list = event.currentTarget;
                      followLatest.current = list.scrollHeight - list.clientHeight - list.scrollTop < 48;
                    }}>
                    {care.olderCursor && (
                      <button className="text-button pagination-button" disabled={care.loadingOlder} onClick={() => void care.loadOlder()}>
                        {care.loadingOlder ? "Loading older messages…" : "Load older messages"}
                      </button>
                    )}
                    {current.messages.map(m => (
                      <article className={`message ${m.role}`} key={m.id}>
                        <div>
                          <strong>{m.role === "adviser" ? "Christian adviser" : inbox ? current.name || "Anonymous member" : "You"}</strong>
                          <time dateTime={new Date(m.createdAt).toISOString()}>
                            {date(m.createdAt)} · {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </time>
                        </div>
                        <p>{m.body}</p>
                      </article>
                    ))}
                    {current.status === "awaiting" && (
                      <p className="waiting-note">
                        <HandHeart size={16} /> {inbox ? "This member is waiting for a reply." : "Your message is waiting for an adviser. Replies take time."}
                      </p>
                    )}
                  </div>
                  <div className="reply-area">
                    {inbox && (current.isOwn || (!isAdmin && !current.assignedToMe)) ? (
                      <div className="claim-panel">
                        <p>{current.isOwn ? "Another adviser needs to respond to your own conversation." : current.assigned ? "Another adviser is caring for this conversation." : "Take this conversation to follow up with this member."}</p>
                        {!current.assigned && !current.isOwn && (
                          <button className="button primary" disabled={busy} onClick={() => void action({ action: "claim" })}>
                            Take conversation
                          </button>
                        )}
                      </div>
                    ) : <>
                      {current.status !== "closed" && (
                        <form onSubmit={e => { e.preventDefault(); void action({ action: "reply", body: reply }); }}>
                          <label htmlFor="reply">{inbox ? "Your reply" : "Continue the conversation"}</label>
                          <textarea id="reply" placeholder={inbox ? "Listen first. Offer encouragement and a thoughtful next step…" : "Write what's on your heart…"}
                            value={reply} onChange={e => setReply(e.target.value)} required maxLength={6000} rows={3} />
                          {reply.trim() && <p className="draft-note">Your draft stays here while you switch conversations.</p>}
                          <div className="reply-footer">
                            <span><LockKeyhole size={14} /> Only you and the care team</span>
                            <button className="button primary small" disabled={busy || !reply.trim()}>
                              <Send size={15} /> {busy ? "Sending…" : "Send reply"}
                            </button>
                          </div>
                        </form>
                      )}
                      <div className="thread-actions">
                        <button className="text-button" disabled={busy} onClick={toggleStatus}>
                          <CheckCircle2 size={15} /> {current.status === "closed" ? "Reopen conversation" : "Close conversation"}
                        </button>
                        {!inbox && <button className="text-button danger" onClick={() => setDeleteConfirm(true)}>
                          <Trash2 size={15} /> Delete
                        </button>}
                      </div>
                    </>}
                    {inbox && isAdmin && (
                      <div className="thread-actions admin-thread-actions">
                        <span className="admin-role-label"><ShieldCheck size={14} /> Admin controls</span>
                        {!current.isOwn && !current.assignedToMe && (
                          <button className="text-button" disabled={busy} onClick={() => void action({ action: "claim" })}>
                            Take over conversation
                          </button>
                        )}
                        {current.assigned && (
                          <button className="text-button" disabled={busy} onClick={() => void action({ action: "release" })}>
                            Release to team
                          </button>
                        )}
                        {current.isOwn && (
                          <button className="text-button" disabled={busy} onClick={toggleStatus}>
                            {current.status === "closed" ? "Reopen conversation" : "Close conversation"}
                          </button>
                        )}
                        <button className="text-button danger" onClick={() => setDeleteConfirm(true)}>
                          <Trash2 size={15} /> Delete conversation
                        </button>
                      </div>
                    )}
                    {deleteConfirm && (
                      <div className="delete-confirm">
                        <p>Delete this conversation and all its messages? This cannot be undone.</p>
                        <button className="button danger-button small" disabled={busy} onClick={() => void action({ action: "delete" })}>
                          Delete permanently
                        </button>
                        <button className="text-button" onClick={() => setDeleteConfirm(false)}>Keep conversation</button>
                      </div>
                    )}
                  </div>
                </>}
              </section>
            </div>
          </>}
        </>}

        {view === "guide" && <><div className="page-intro"><div><h1>How it works</h1><p>You don't need the perfect words. You just need a place to start.</p></div></div><section className="guide-grid">{[{ icon: Heart, title: "Share what's on your heart", text: "Choose a topic and tell us what you're walking through. Share your name or keep it hidden from the adviser team." }, { icon: HandHeart, title: "Be met with compassion", text: "An approved Christian adviser reads your message and responds with personal encouragement and thoughtful guidance." }, { icon: MessagesSquare, title: "Keep the conversation going", text: "Return to your private inbox to read replies, ask questions, and take the next step at your own pace." }].map(g => <article key={g.title} className="guide-card"><span className="topic-icon sage"><g.icon size={26}/></span><h2>{g.title}</h2><p>{g.text}</p></article>)}</section><section className="expectations"><h2>A few things to know</h2><details open><summary>Who will read my message?</summary><p>Only you and the approved adviser team can read your conversation. The inbox is shared across the team, and one adviser takes responsibility for replying. Messages are never posted to a public feed.</p></details><details><summary>How does anonymous sharing work?</summary><p>You sign in so you can return to your conversation. When you choose anonymous sharing, your account name and email are not shown to advisers. Your conversation remains linked to an account in our system. Avoid names, locations, or other identifying details in the message if you want to remain anonymous to the care team.</p></details><details><summary>When will I hear back?</summary><p>Replies are written by people and are not immediate. There is no guaranteed response time. Your inbox refreshes while you're here; return to it to check for a reply. Email notifications are not available yet.</p></details><details><summary>What kind of support is this?</summary><p>This is a place for Christian encouragement and spiritual support. Advisers are not represented as licensed clinicians. This service does not provide emergency, medical, or legal care. If you're in immediate danger, contact your local emergency services.</p></details><button className="button primary" onClick={() => start()}><Plus size={18}/> Start a conversation</button></section></>}

        <footer className="page-footer">
          <span>4Christ</span>
          <button onClick={() => setInfo("privacy")}>Privacy & trust</button>
        </footer>
      </main>
    </div>
    {compose !== null && (
      <ComposeModal category={compose} signedIn={signedIn} close={() => setCompose(null)} saved={id => {
        setCompose(null);
        navigate("conversations");
        setSelected(id);
        setNotice("Your conversation has been shared with the care team.");
        setReload(value => value + 1);
      }} />
    )}
    {info && <Modal title={info === "privacy" ? "Your story is yours to share." : "When you need help right now"} close={() => setInfo(null)}><span className="topic-icon sage">{info === "privacy" ? <ShieldCheck size={25}/> : <HandHeart size={25}/>}</span>{info === "privacy" ? <div className="info-copy"><p>Your conversations are private to you and the approved Christian adviser team. They are not shared with other members or published online.</p><h3>Anonymous to your advisers</h3><p>Anonymous sharing hides your account name and email from the adviser inbox. Your messages are still linked to your signed-in account in our system. Details you include in a message may identify you.</p><h3>You're in control</h3><p>You can close a conversation or delete it and its messages from your inbox. Keep personal contact, financial, or other sensitive details out of messages unless needed.</p><h3>Before you share</h3><p>This is an early version of 4Christ. Messages are stored by the hosting service; this is not an end-to-end encrypted messenger. The approved adviser team has not been independently credentialed by this platform.</p></div> : <div className="info-copy"><p>4Christ is not monitored continuously and cannot provide emergency support.</p><p>If you or someone else is in immediate danger, contact local emergency services or go to the nearest emergency department. If you can, reach out to someone you trust who can stay with you.</p><p>For ongoing concerns, a qualified local professional can help alongside spiritual support.</p></div>}<button className="button primary" onClick={() => setInfo(null)}>Got it</button></Modal>}
  </div>;
}

function Modal({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <dialog className="modal" aria-labelledby="modal-title" ref={ref}
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="modal-body">
        <div className="modal-heading">
          <h2 id="modal-title">{title}</h2>
          <button className="icon-button" onClick={close} aria-label="Close dialog"><X size={21} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function ComposeModal({ category, signedIn, close, saved }: { category: string; signedIn: boolean; close: () => void; saved: (id: string) => void }) {
  const [anonymous, setAnonymous] = useState(true);
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  const keepWritingRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const hasDraft = !!(name.trim() || title.trim() || body.trim());
  useDraftWarning(hasDraft);

  useLayoutEffect(() => {
    if (confirmClose) keepWritingRef.current?.focus();
    else previousFocus.current?.focus();
  }, [confirmClose]);

  function safeClose() {
    if (busy) return;
    if (confirmClose) {
      setConfirmClose(false);
    } else if (hasDraft) {
      previousFocus.current = document.activeElement as HTMLElement;
      setConfirmClose(true);
    } else {
      close();
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || confirmClose) return;
    setBusy(true);
    setError("");
    const form = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/care", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          category: form.get("category"),
          title,
          name: anonymous ? null : name,
          anonymous,
          body,
        }),
      });
      const data = await res.json() as { id: string; error?: string };
      if (!res.ok) throw new Error(data.error);
      saved(data.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't send your message. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={confirmClose ? "Discard your draft?" : "Start a conversation"} close={safeClose}>
      {!signedIn ? (
        <div className="signin-prompt">
          <span className="empty-icon"><LockKeyhole size={30} /></span>
          <h3>Sign in to share your message</h3>
          <p>Your account lets you return to replies. You can hide your name and email from the care team.</p>
          <a className="button primary" href="/signin" target="_top">Sign in to continue</a>
        </div>
      ) : (
        <form onSubmit={submit} className="compose-form" hidden={confirmClose}>
          <fieldset disabled={busy}>
            <legend>How would you like to share?</legend>
            <div className="identity-options">
              <label className={anonymous ? "identity-option selected" : "identity-option"}>
                <input type="radio" name="identity" checked={anonymous} onChange={() => setAnonymous(true)} />
                <EyeOff size={21} />
                <strong>Stay anonymous</strong>
                <span>Hide name and email</span>
              </label>
              <label className={!anonymous ? "identity-option selected" : "identity-option"}>
                <input type="radio" name="identity" checked={!anonymous} onChange={() => setAnonymous(false)} />
                <UserRound size={21} />
                <strong>Share by name</strong>
                <span>Use a chosen name</span>
              </label>
            </div>
            {!anonymous && (
              <label>Your name
                <input name="name" required maxLength={80} autoComplete="off"
                  placeholder="The name you'd like your adviser to use" value={name} onChange={e => setName(e.target.value)} />
              </label>
            )}
            <label>Topic
              <select name="category" defaultValue={category} required>
                <option value="" disabled>Choose a topic</option>
                {topics.map(t => <option key={t.name}>{t.name}</option>)}
              </select>
            </label>
            <label>Conversation title
              <input name="title" placeholder="A few words about your situation" minLength={3} maxLength={120}
                autoComplete="off" required value={title} onChange={e => setTitle(e.target.value)} />
            </label>
            <label>Your message
              <textarea name="body" placeholder="What's on your heart? What kind of support would help?"
                minLength={10} maxLength={6000} required rows={4} value={body} onChange={e => setBody(e.target.value)} />
            </label>
            <div className="character-count">{body.length.toLocaleString()} / 6,000</div>
            <p className="privacy-note">
              <LockKeyhole size={16} />
              {anonymous
                ? "The care team can see your title and message. Leave out identifying details to stay anonymous."
                : "The care team can see your chosen name, title and message. Your email stays hidden."}
            </p>
            <label className="consent">
              <input type="checkbox" required />
              <span>I understand that replies take time and 4Christ cannot provide emergency support.</span>
            </label>
          </fieldset>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button primary send-message" disabled={busy}>
            <Send size={17} /> {busy ? "Sharing…" : "Share with an adviser"}
          </button>
        </form>
      )}
      {confirmClose && (
        <div className="discard-prompt">
          <p>Your unsent conversation will be lost if you close this window.</p>
          <button className="button primary" ref={keepWritingRef} onClick={() => setConfirmClose(false)}>Keep writing</button>
          <button className="text-button danger" onClick={close}>Discard draft</button>
        </div>
      )}
    </Modal>
  );
}
