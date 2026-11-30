import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { CabecalhoCotas, SoAdmin, useAcessoCotas } from "@/components/cotas/AcessoCotas";
import { incluirUsuarioCotas } from "@/lib/cotas.functions";
import { PAPEIS_COTAS, DOMINIO_COTAS, type PapelCotas } from "@/lib/cotas";
import { headCotas } from "@/lib/cotas-importacao";

export const Route = createFileRoute("/ops/cotas/usuarios")({ head: () => headCotas("Usuários", "Administração de acesso ao módulo Cotas da Butiá."), component: () => <SoAdmin><Usuarios /></SoAdmin> });

const ROTULO: Record<PapelCotas, string> = { admin: "Administrador", operador: "Operador", leitor: "Leitor" };

function Usuarios() {
  const qc = useQueryClient(); const eu = useAcessoCotas();
  const lista = useQuery({ queryKey: ["cotas", "usuarios"], queryFn: async () => {
    const { data, error } = await supabase.from("cotas_usuarios").select("id,email,nome,papel,ativo").order("nome");
    if (error) throw error; return data;
  } });
  const [form, setForm] = useState({ email: "", nome: "", papel: "leitor" as PapelCotas });
  const [msg, setMsg] = useState<string | null>(null);
  const incluir = useServerFn(incluirUsuarioCotas);
  const mIncluir = useMutation({
    mutationFn: () => incluir({ data: form }),
    onSuccess: (r) => {
      if (!r.ok) return setMsg(r.erro);
      setMsg(r.convite === "enviado" ? "Usuário incluído. Ele vai receber um e-mail para criar a senha." : r.convite === "ja-tem-conta" ? "Usuário incluído. Ele já tinha conta e pode entrar com a senha dele." : "Usuário incluído, mas o e-mail de convite falhou. Ele pode usar \"Primeiro acesso\" na tela de entrada.");
      setForm({ email: "", nome: "", papel: "leitor" }); qc.invalidateQueries({ queryKey: ["cotas", "usuarios"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message.replace(/^.*?"message":\s*"([^"]+)".*$/s, "$1") : "Não foi possível incluir."),
  });
  const mAlterar = useMutation({
    mutationFn: async (v: { id: string; papel?: PapelCotas; ativo?: boolean }) => {
      const { id, ...campos } = v;
      const { error } = await supabase.from("cotas_usuarios").update(campos).eq("id", id);
      if (error) throw new Error("Não foi possível salvar a alteração.");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["cotas"] }),
    onError: (e) => setMsg(e.message),
  });

  return (
    <div className="mx-auto max-w-5xl p-6">
      <CabecalhoCotas titulo="Usuários" subtitulo="Quem pode entrar no módulo Cotas e com qual papel." />
      <form onSubmit={(e) => { e.preventDefault(); setMsg(null); mIncluir.mutate(); }} className="mb-6 grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-[2fr_2fr_1fr_auto] sm:items-end">
        <div className="space-y-1"><Label htmlFor="u-email">E-mail</Label><Input id="u-email" type="email" placeholder={`nome@${DOMINIO_COTAS}`} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div>
        <div className="space-y-1"><Label htmlFor="u-nome">Nome</Label><Input id="u-nome" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} required /></div>
        <div className="space-y-1"><Label htmlFor="u-papel">Papel</Label>
          <select id="u-papel" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={form.papel} onChange={(e) => setForm({ ...form, papel: e.target.value as PapelCotas })}>
            {PAPEIS_COTAS.map((p) => <option key={p} value={p}>{ROTULO[p]}</option>)}
          </select></div>
        <Button type="submit" disabled={mIncluir.isPending}>{mIncluir.isPending ? "Incluindo..." : "Incluir"}</Button>
      </form>
      {msg && <p className="mb-4 text-sm text-muted-foreground">{msg}</p>}
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-primary text-primary-foreground"><tr><th className="px-3 py-2 text-left">Nome</th><th className="px-3 py-2 text-left">E-mail</th><th className="px-3 py-2 text-left">Papel</th><th className="px-3 py-2 text-left">Ativo</th></tr></thead>
          <tbody>
            {lista.data?.map((u) => {
              const souEu = u.email === eu?.email.toLowerCase();
              return (
                <tr key={u.id} className={`border-t ${u.ativo ? "" : "text-muted-foreground"}`}>
                  <td className="px-3 py-2">{u.nome}</td><td className="px-3 py-2">{u.email}</td>
                  <td className="px-3 py-2">
                    <select aria-label={`Papel de ${u.nome}`} disabled={souEu} className="h-8 rounded-md border bg-background px-2" value={u.papel} onChange={(e) => mAlterar.mutate({ id: u.id, papel: e.target.value as PapelCotas })}>
                      {PAPEIS_COTAS.map((p) => <option key={p} value={p}>{ROTULO[p]}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-2"><Switch aria-label={`Ativo: ${u.nome}`} disabled={souEu} checked={u.ativo} onCheckedChange={(v) => mAlterar.mutate({ id: u.id, ativo: v })} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {lista.isPending && <p className="p-3 text-sm text-muted-foreground">Carregando…</p>}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Você não pode desativar nem rebaixar a si mesmo, para o módulo nunca ficar sem administrador.</p>
    </div>
  );
}
