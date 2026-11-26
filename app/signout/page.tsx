import { signOut } from "@/auth";
export default function SignOut() {
  return <main className="auth-page"><section className="large-empty"><h1>Ready to sign out?</h1><p>Your conversations will be here when you return.</p><form action={async () => { "use server"; await signOut({ redirectTo: "/" }); }}><button className="button primary">Sign out</button></form><a className="text-button" href="/">Stay here</a></section></main>;
}
