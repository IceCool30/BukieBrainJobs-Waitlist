import { useEffect, useMemo, useRef, useState } from "react";
import { supabase, WaitlistEntry, HeroEmailEntry } from "@/supabase";
import { Download, LogIn, LogOut, Mail, MapPin, RefreshCw, Search, ShieldCheck, Users } from "lucide-react";

const GREEN = "#0D3B2E";
const ROLE_LABELS: Record<string, string> = {
  local_worker: "Local Worker",
  remote_freelancer: "Remote Freelancer",
  hire_talent: "Client (Hiring)",
};

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return <div className="bg-white rounded-2xl border border-black/[0.06] p-5 flex items-center gap-4 shadow-sm"><div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: `${GREEN}18` }}>{icon}</div><div><p className="text-xs font-bold uppercase tracking-widest text-slate-400">{label}</p><p className="text-2xl font-black text-[#0B1D3D]">{value}</p></div></div>;
}

export default function AdminPage() {
  const isResetRoute = typeof window !== "undefined" && window.location.pathname.replace(/\/$/, "") === "/reset-password";
  const [sessionReady, setSessionReady] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [recoveryError, setRecoveryError] = useState(() => {
    if (typeof window === "undefined") return "";
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    const code = hash.get("error_code") || query.get("error_code");
    if (!code) return "";
    return code === "otp_expired"
      ? "That reset link has expired. Request a fresh one below."
      : "That reset link is not valid. Request a fresh one below.";
  });
  const [authError, setAuthError] = useState("");
  const [authNotice, setAuthNotice] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [entries, setEntries] = useState<WaitlistEntry[]>([]);
  const [heroEmails, setHeroEmails] = useState<HeroEmailEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const recoveryHandled = useRef(false);

  useEffect(() => {
    let mounted = true;
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    const isRecoveryLink = hash.get("type") === "recovery" || query.get("type") === "recovery" || Boolean(query.get("code")) || Boolean(query.get("token_hash"));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      setUserEmail(session?.user.email ?? null);
      if (event === "PASSWORD_RECOVERY" || (isRecoveryLink && session)) setRecoveryReady(true);
      setSessionReady(true);
    });

    const settle = async () => {
      const code = query.get("code");
      const tokenHash = query.get("token_hash");
      if ((code || tokenHash) && !recoveryHandled.current) {
        recoveryHandled.current = true;
        const result = code
          ? await supabase.auth.exchangeCodeForSession(code)
          : await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash as string });
        if (!mounted) return;
        if (result.error) {
          setRecoveryError("That reset link has expired or is not valid. Request a fresh one below.");
        } else {
          setUserEmail(result.data.session?.user.email ?? null);
          setRecoveryReady(true);
        }
        setSessionReady(true);
        return;
      }
      const { data: { session } } = await supabase.auth.getSession();
      if (!mounted) return;
      setUserEmail(session?.user.email ?? null);
      if (session && (isRecoveryLink || isResetRoute)) setRecoveryReady(true);
      setSessionReady(true);
    };
    void settle();
    return () => { mounted = false; subscription.unsubscribe(); };
  }, [isResetRoute]);

  useEffect(() => {
    if (recoveryReady && window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [recoveryReady]);

  const showReset = recoveryReady || isResetRoute;
  const isAuthenticated = Boolean(userEmail) && !showReset;

  const login = async () => {
    setAuthError("");
    setAuthNotice("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) { setAuthError("Enter your admin email and password."); return; }
    setAuthBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
    setAuthBusy(false);
    if (error) { setAuthError("Sign-in failed. Check your email and password."); return; }
    setPassword("");
  };

  const sendResetLink = async () => {
    setAuthError("");
    setAuthNotice("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) { setAuthError("Enter your admin email first, then request a reset link."); return; }
    setAuthBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setAuthBusy(false);
    if (error) { setAuthError("Reset email could not be sent. Wait a moment and try again."); return; }
    setRecoveryError("");
    setAuthNotice("Reset link sent. Open your email and use the newest link. It expires in 60 minutes.");
  };

  const saveNewPassword = async () => {
    setAuthError("");
    setAuthNotice("");
    if (newPassword.length < 8) { setAuthError("Use at least 8 characters for the new password."); return; }
    if (newPassword !== confirmPassword) { setAuthError("The two passwords do not match."); return; }
    setAuthBusy(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setAuthBusy(false);
      setAuthError("Password could not be saved. Request a fresh reset link and try again.");
      return;
    }
    await supabase.auth.signOut();
    setAuthBusy(false);
    setNewPassword("");
    setConfirmPassword("");
    setPassword("");
    setRecoveryReady(false);
    setUserEmail(null);
    window.history.replaceState(null, "", "/admin");
    setAuthNotice("Password updated. Sign in with your new password.");
  };

  const logout = async () => { await supabase.auth.signOut(); setEntries([]); setHeroEmails([]); };

  const fetchData = async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setAuthError("");
    const [{ data: wl, error: wlErr }, { data: he, error: heErr }] = await Promise.all([
      supabase.from("waitlist").select("*").order("created_at", { ascending: false }),
      supabase.from("hero_emails").select("*").order("created_at", { ascending: false }),
    ]);
    if (wlErr) { console.error(wlErr); setEntries([]); setAuthError("Unable to load waitlist data. Your account may not have the admin role."); }
    else setEntries(wl ?? []);
    if (heErr) { console.error(heErr); setHeroEmails([]); }
    else setHeroEmails(he ?? []);
    setLoading(false);
  };

  useEffect(() => { if (isAuthenticated) void fetchData(); }, [isAuthenticated]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(e => [e.full_name, e.email, e.phone, e.location, e.role].some(v => v?.toLowerCase().includes(q)));
  }, [entries, search]);

  const exportCSV = () => {
    const headers = ["Name", "Email", "Phone", "Role", "Location", "Cities", "Trade/Specialty", "Referral Code", "Referred By", "Date"];
    const rows = filtered.map(e => [e.full_name, e.email, e.phone, ROLE_LABELS[e.role] ?? e.role, e.location, (e.preferred_cities ?? []).join("; "), e.trade ?? e.specialty ?? e.help_needed ?? "", e.referral_code ?? "", e.referred_by ?? "", e.created_at?.slice(0, 10) ?? ""].map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","));
    const blob = new Blob([[headers.join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = `bukiebrain-waitlist-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url);
  };

  if (!sessionReady) return <div className="min-h-screen bg-[#FFF8EE] flex items-center justify-center text-sm font-semibold text-[#6B635C]">Checking secure session…</div>;

  const inputClass = "w-full px-4 rounded-[14px] border-[1.5px] border-[#E8E0D3] bg-[#FFF8EE] outline-none text-sm font-semibold text-[#171412] placeholder:font-semibold placeholder:text-[#6B635C] focus:border-[#171412]";
  const labelClass = "block text-xs font-extrabold uppercase tracking-widest text-[#171412] mb-1.5";
  const primaryClass = "w-full h-14 rounded-full text-base font-black text-white flex items-center justify-center gap-2 bg-[#FF5C38] hover:bg-[#E84A2B] active:scale-[0.97] transition disabled:opacity-60";

  if (showReset) return (
    <div className="min-h-screen bg-[#FFF8EE] flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md bg-white rounded-[32px] shadow-xl border-[1.5px] border-[#E8E0D3] p-8">
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4 bg-[#D9CFFF]"><ShieldCheck className="w-7 h-7 text-[#171412]" /></div>
          <h1 className="text-2xl font-black text-[#171412]">Reset admin password</h1>
          <p className="text-sm font-semibold text-[#6B635C] mt-1">BukieBrainJobs Waitlist</p>
        </div>
        {recoveryReady ? (
          <form className="space-y-4" onSubmit={e => { e.preventDefault(); void saveNewPassword(); }}>
            <div><label htmlFor="new-password" className={labelClass}>New password</label><input id="new-password" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={newPassword} onChange={e => setNewPassword(e.target.value)} className={`${inputClass} h-[50px]`} /></div>
            <div><label htmlFor="confirm-password" className={labelClass}>Confirm new password</label><input id="confirm-password" type="password" autoComplete="new-password" placeholder="Enter it again" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className={`${inputClass} h-[50px]`} /></div>
            {authError && <p role="alert" className="text-sm font-semibold text-[#B3261E] text-center">{authError}</p>}
            {authNotice && <p role="status" className="text-sm font-semibold text-[#171412] text-center">{authNotice}</p>}
            <button type="submit" disabled={authBusy} className={primaryClass}>{authBusy ? "Saving…" : "Save new password"}</button>
          </form>
        ) : (
          <form className="space-y-4" onSubmit={e => { e.preventDefault(); void sendResetLink(); }}>
            {recoveryError && <p role="alert" className="text-sm font-semibold text-[#B3261E] text-center">{recoveryError}</p>}
            <div><label htmlFor="reset-email" className={labelClass}>Admin email</label><input id="reset-email" type="email" autoComplete="username" placeholder="Admin email" value={email} onChange={e => setEmail(e.target.value)} className={`${inputClass} h-[50px]`} /></div>
            {authError && <p role="alert" className="text-sm font-semibold text-[#B3261E] text-center">{authError}</p>}
            {authNotice && <p role="status" className="text-sm font-semibold text-[#171412] text-center">{authNotice}</p>}
            <button type="submit" disabled={authBusy} className={primaryClass}>{authBusy ? "Sending…" : "Email me a reset link"}</button>
            <p className="text-center"><a href="/admin" className="text-sm font-bold text-[#171412] underline underline-offset-4">Back to sign in</a></p>
          </form>
        )}
      </div>
    </div>
  );

  if (!isAuthenticated) return (
    <div className="min-h-screen bg-[#FFF8EE] flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md bg-white rounded-[32px] shadow-xl border-[1.5px] border-[#E8E0D3] p-8">
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4 bg-[#D9CFFF]"><ShieldCheck className="w-7 h-7 text-[#171412]" /></div>
          <h1 className="text-2xl font-black text-[#171412]">Secure Admin Sign In</h1>
          <p className="text-sm font-semibold text-[#6B635C] mt-1">BukieBrainJobs Waitlist</p>
        </div>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); void login(); }}>
          <div><label htmlFor="admin-email" className={labelClass}>Admin email</label><input id="admin-email" type="email" autoComplete="username" placeholder="Admin email" value={email} onChange={e => setEmail(e.target.value)} className={`${inputClass} h-[50px]`} /></div>
          <div><label htmlFor="admin-password" className={labelClass}>Password</label><input id="admin-password" type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} className={`${inputClass} h-[50px]`} /></div>
          {authError && <p role="alert" className="text-sm font-semibold text-[#B3261E] text-center">{authError}</p>}
          {authNotice && <p role="status" className="text-sm font-semibold text-[#171412] text-center">{authNotice}</p>}
          <button type="submit" disabled={authBusy} className={primaryClass}><LogIn className="w-4 h-4" />{authBusy ? "Signing in…" : "Sign In Securely"}</button>
          <p className="text-center"><button type="button" disabled={authBusy} onClick={() => void sendResetLink()} className="text-sm font-bold text-[#171412] underline underline-offset-4 disabled:opacity-60">Forgot password?</button></p>
        </form>
      </div>
    </div>
  );

  return <div className="min-h-screen bg-[#F7F9FF]"><header className="border-b border-black/[0.06] bg-white sticky top-0 z-10"><div className="max-w-7xl mx-auto px-5 md:px-10 h-16 flex items-center justify-between gap-4"><div><h1 className="font-black text-[#0B1D3D]">BukieBrain Admin</h1><p className="text-[11px] text-slate-400">Authenticated as {userEmail}</p></div><div className="flex items-center gap-2"><button onClick={() => void fetchData()} disabled={loading} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-slate-500 border border-slate-200 disabled:opacity-50"><RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />Refresh</button><button onClick={() => void logout()} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-slate-500 border border-slate-200"><LogOut className="w-3.5 h-3.5" />Sign Out</button></div></div></header><main className="max-w-7xl mx-auto px-5 md:px-10 py-8 space-y-6">{authError && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{authError}</div>}<div className="grid grid-cols-2 lg:grid-cols-4 gap-4"><StatCard icon={<Users className="w-5 h-5" style={{ color: GREEN }} />} label="Total Signups" value={entries.length} /><StatCard icon={<Mail className="w-5 h-5" style={{ color: GREEN }} />} label="Hero Emails" value={heroEmails.length} /><StatCard icon={<MapPin className="w-5 h-5" style={{ color: GREEN }} />} label="Locations" value={new Set(entries.map(e => e.location)).size} /><StatCard icon={<Users className="w-5 h-5" style={{ color: GREEN }} />} label="Via Referral" value={entries.filter(e => e.referred_by).length} /></div><section className="bg-white rounded-2xl border border-black/[0.06] shadow-sm overflow-hidden"><div className="p-5 border-b border-black/[0.06] flex flex-col md:flex-row md:items-center justify-between gap-3"><div><h2 className="font-black text-[#0B1D3D]">Waitlist</h2><p className="text-xs text-slate-400">Protected by Supabase Auth and database RLS.</p></div><div className="flex gap-2"><div className="relative"><Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search…" className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-[#0D3B2E]" /></div><button onClick={exportCSV} className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"><Download className="w-4 h-4" />Export</button></div></div><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-400"><tr><th className="px-5 py-3">Name</th><th className="px-5 py-3">Email</th><th className="px-5 py-3">Phone</th><th className="px-5 py-3">Role</th><th className="px-5 py-3">Location</th><th className="px-5 py-3">Joined</th></tr></thead><tbody className="divide-y divide-slate-100">{filtered.map(e => <tr key={e.id}><td className="px-5 py-3 font-semibold text-[#0B1D3D]">{e.full_name}</td><td className="px-5 py-3 text-slate-600">{e.email}</td><td className="px-5 py-3 text-slate-600">{e.phone}</td><td className="px-5 py-3 text-slate-600">{ROLE_LABELS[e.role] ?? e.role}</td><td className="px-5 py-3 text-slate-600">{e.location}</td><td className="px-5 py-3 text-slate-500">{e.created_at?.slice(0, 10)}</td></tr>)}{filtered.length === 0 && <tr><td colSpan={6} className="px-5 py-12 text-center text-slate-400">No waitlist entries found.</td></tr>}</tbody></table></div></section></main></div>;
}
