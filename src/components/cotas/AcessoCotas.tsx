import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROTA_COTAS_SENHA } from "@/config/rotas";
import type { PapelCotas } from "@/lib/cotas";

interface Acesso { email: string; papel: PapelCotas; sair: () => Promise<void> }
const Ctx = createContext<Acesso | null>(null);
export const useAcessoCotas = () => useContext(Ctx);

function Cartao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="mx-auto mt-16 w-full max-w-sm rounded-lg border bg-card p-6 shadow-sm">
      <div className="mb-4 flex items-center gap-2"><Lock className="h-4 w-4 text-primary" /><h1 className="font-display text-lg font-semibold">{titulo}</h1></div>
      {children}
    </div>
  );
}

function Entrar() {
  const [email, setEmail] = useState(""); const [senha, setSenha] = useState("");
  const [msg, setMsg] = useState<string | null>(null); const [ocupado, setOcupado] = useState(false);
  const entrar = async (e: React.FormEvent) => {
    e.preventDefault(); setOcupado(true); setMsg(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha });
    setOcupado(false);
    if (error) setMsg("E-mail ou senha incorretos.");
  };
  const esqueci = async () => {
    if (!email.trim()) { setMsg("Digite seu e-mail acima e clique de novo."); return; }
    await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${window.location.origin}${ROTA_COTAS_SENHA}` });
    setMsg("Se o e-mail estiver cadastrado, você vai receber um link para criar ou trocar a senha.");
  };
  return (
    <Cartao titulo="Cotas — acesso restrito">
      <form onSubmit={entrar} className="space-y-3">
        <div className="space-y-1"><Label htmlFor="cotas-email">E-mail</Label><Input id="cotas-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
        <div className="space-y-1"><Label htmlFor="cotas-senha">Senha</Label><Input id="cotas-senha" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></div>
        <Button type="submit" className="w-full" disabled={ocupado}>{ocupado ? "Entrando..." : "Entrar"}</Button>
        <button type="button" onClick={esqueci} className="w-full text-center text-xs text-muted-foreground underline-offset-2 hover:underline">Primeiro acesso ou esqueci a senha</button>
        {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
      </form>
      <p className="mt-4 text-xs text-muted-foreground">Só entra quem um administrador do módulo cadastrou.</p>
    </Cartao>
  );
}

const sair = async () => { await supabase.auth.signOut(); };

/** Gate for the Cotas module only: signed in + active in the allow-list. */
export function PortaoCotas({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session));
    const { data } = supabase.auth.onAuthStateChange((ev, s) => {
      if (ev !== "SIGNED_IN" && ev !== "SIGNED_OUT" && ev !== "USER_UPDATED") return;
      setSessao(s);
      if (ev === "SIGNED_OUT") qc.removeQueries({ queryKey: ["cotas"] }); else qc.invalidateQueries({ queryKey: ["cotas"] });
    });
    return () => data.subscription.unsubscribe();
  }, [qc]);
  const uid = sessao?.user.id;
  const papel = useQuery({
    queryKey: ["cotas", "papel", uid], enabled: !!uid,
    queryFn: async () => { const { data, error } = await supabase.rpc("cotas_meu_papel"); if (error) throw error; return data as PapelCotas | null; },
  });
  if (sessao === undefined || (uid && papel.isPending)) return <p className="p-8 text-sm text-muted-foreground">Carregando…</p>;
  if (!sessao) return <Entrar />;
  if (!papel.data) return (
    <Cartao titulo="Sem acesso ao módulo Cotas">
      <p className="text-sm text-muted-foreground">O e-mail {sessao.user.email} não está autorizado ou foi desativado. Fale com um administrador.</p>
      <Button variant="outline" className="mt-4 w-full" onClick={sair}>Sair</Button>
    </Cartao>
  );
  return <Ctx.Provider value={{ email: sessao.user.email ?? "", papel: papel.data, sair }}>{children}</Ctx.Provider>;
}

export function SoAdmin({ children }: { children: ReactNode }) {
  const a = useAcessoCotas();
  if (a?.papel !== "admin") return <p className="p-8 text-sm text-muted-foreground">Sem permissão: esta página é só para administradores do módulo Cotas.</p>;
  return <>{children}</>;
}

export function CabecalhoCotas({ titulo, subtitulo, modulo = "Cotas" }: { titulo: string; subtitulo?: string; modulo?: string }) {
  const a = useAcessoCotas();
  return (
    <header className="mb-6 grid grid-cols-1 items-start gap-3 border-b pb-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-4">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">{modulo}</p>
        <h1 className="font-display text-2xl font-bold text-primary">{titulo}</h1>
        {subtitulo && <p className="mt-1 text-sm text-muted-foreground">{subtitulo}</p>}
      </div>
      {a && <div className="min-w-0 text-xs text-muted-foreground sm:text-right"><p className="break-all">{a.email} · {a.papel}</p><Button variant="link" onClick={a.sair} className="h-auto p-0 text-xs text-muted-foreground">Sair</Button></div>}
    </header>
  );
}
