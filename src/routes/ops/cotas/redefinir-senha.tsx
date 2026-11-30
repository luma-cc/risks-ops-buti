import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CabecalhoCotas } from "@/components/cotas/AcessoCotas";
import { ROTA_COTAS } from "@/config/rotas";
import { headCotas } from "@/lib/cotas-importacao";

export const Route = createFileRoute("/ops/cotas/redefinir-senha")({ head: () => headCotas("Definir senha", "Definição de senha para o acesso restrito ao módulo Cotas."), component: Senha });

function Senha() {
  const nav = useNavigate();
  const [s1, setS1] = useState(""); const [s2, setS2] = useState(""); const [msg, setMsg] = useState<string | null>(null);
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (s1.length < 8) return setMsg("A senha precisa ter pelo menos 8 caracteres.");
    if (s1 !== s2) return setMsg("As senhas não conferem.");
    const { error } = await supabase.auth.updateUser({ password: s1 });
    if (error) return setMsg(/pwned|leak|weak/i.test(error.message) ? "Essa senha é fraca ou já vazou em outros sites. Escolha outra." : "Não foi possível salvar a senha. Peça um novo link.");
    nav({ to: ROTA_COTAS });
  };
  return (
    <div className="mx-auto max-w-md p-6">
      <CabecalhoCotas titulo="Definir senha" />
      <form onSubmit={salvar} className="space-y-3">
        <div className="space-y-1"><Label htmlFor="s1">Nova senha</Label><Input id="s1" type="password" autoComplete="new-password" value={s1} onChange={(e) => setS1(e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="s2">Repita a senha</Label><Input id="s2" type="password" autoComplete="new-password" value={s2} onChange={(e) => setS2(e.target.value)} /></div>
        <Button type="submit">Salvar senha</Button>
        {msg && <p className="text-sm text-destructive">{msg}</p>}
      </form>
    </div>
  );
}
