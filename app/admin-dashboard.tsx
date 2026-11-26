"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ShieldCheck, Users, MessagesSquare, RefreshCw } from "lucide-react";

type Person = { email: string; role: string; protected: boolean; isYou: boolean };
type Dashboard = { team: Person[]; counts: Record<string, number>; error?: string };
export default function AdminDashboard({ manageConversations }: { manageConversations: () => void }) {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("adviser");
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin", { cache: "no-store" });
      const data = await res.json() as Dashboard;
      if (!res.ok) throw new Error(data.error);
      setDashboard(data); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load the dashboard."); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function save(targetEmail: string, targetRole: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const res = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: targetEmail, role: targetRole }) });
      const data = await res.json() as { error?: string };
      if (!res.ok) throw new Error(data.error);
      setNotice("Team permissions updated. Changes apply on the next request.");
      setEmail(""); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update permissions."); }
    finally { setBusy(false); }
  }
  function add(e: FormEvent<HTMLFormElement>) { e.preventDefault(); void save(email, role); }
  return <>
    <div className="page-intro"><div><p className="eyebrow">PLATFORM ADMINISTRATION</p><h1>Admin dashboard</h1><p>Manage your care team and oversee every conversation.</p></div><button className="button primary" onClick={manageConversations}><MessagesSquare size={18}/> Manage conversations</button></div>
    <section className="admin-stats" aria-label="Conversation overview">{[["awaiting", "Awaiting reply"], ["replied", "Adviser replied"], ["closed", "Closed conversations"]].map(([key, label]) => <article key={key}><span>{label}</span><strong>{dashboard ? dashboard.counts[key] ?? 0 : "—"}</strong></article>)}</section>
    <section className="admin-team"><div className="section-heading"><div><h2><Users size={21}/> Care team</h2><p>Approve advisers, grant admin access, or disable team permissions.</p></div><button className="icon-button" aria-label="Refresh team" onClick={() => void load()}><RefreshCw size={18}/></button></div>
    <form className="admin-add" onSubmit={add}><label>Email address<input type="email" autoComplete="off" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} placeholder="person@example.com" disabled={busy}/></label><label>Role<select value={role} onChange={e => setRole(e.target.value)} disabled={busy}><option value="adviser">Adviser</option><option value="admin">Admin</option></select></label><button className="button primary" disabled={busy}>{busy ? "Saving…" : "Add team member"}</button></form>
    <p className="admin-permission-note">Admins can manage team roles, take over or release conversations, reply, close, reopen, and delete conversations. Anonymous members' account details stay hidden.</p>
    <div className="team-table">{dashboard?.team.map(person => <TeamRow key={`${person.email}-${person.role}`} person={person} busy={busy} save={save}/>)}{!dashboard && !error && <p>Loading your care team…</p>}</div>
    <div className="admin-access-note"><ShieldCheck size={20}/><p>Team roles apply immediately after a member signs in with their approved Google email. Your platform admin role is protected from removal here.</p></div>
    {notice && <p className="admin-success" role="status">{notice}</p>}{error && <div className="error-banner" role="alert">{error}<button className="text-button" onClick={() => void load()}>Try again</button></div>}</section>
  </>;
}
function TeamRow({ person, busy, save }: { person: Person; busy: boolean; save: (email: string, role: string) => Promise<void> }) {
  const [role, setRole] = useState(person.role);
  return <div className="team-row"><div><strong>{person.email}</strong><span>{person.protected ? "Platform admin" : person.role === "disabled" ? "Team permissions disabled" : person.role === "admin" ? "Administrator" : "Approved adviser"}{person.isYou ? " · You" : ""}</span></div>{person.protected || person.isYou ? <span className="status replied">Admin</span> : <form onSubmit={e => { e.preventDefault(); void save(person.email, role); }}><select aria-label={`Role for ${person.email}`} value={role} onChange={e => setRole(e.target.value)} disabled={busy}><option value="adviser">Adviser</option><option value="admin">Admin</option><option value="disabled">Disabled</option></select><button className="button primary small" disabled={busy || role === person.role}>Save role</button></form>}</div>;
}
