import { signIn } from "@/auth";
import { ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";
export default function SignIn() {
  const configured = !!(process.env.AUTH_SECRET && process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
  return <main className="auth-page"><section className="large-empty"><span className="empty-icon"><ShieldCheck size={32}/></span><h1>Welcome to 4Christ.</h1><p>Sign in to start a private conversation and return to your replies.<br/>You can choose to stay anonymous to your adviser.</p>{configured ? <form action={async () => { "use server"; await signIn("google", { redirectTo: "/" }); }}><button className="button primary">Continue with Google</button></form> : <p className="auth-setup" role="status">Sign-in is being set up. Please come back soon.</p>}<a className="text-button" href="/">Back to 4Christ</a></section></main>;
}
