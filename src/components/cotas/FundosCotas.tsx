import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { consultarCotas, editarFundoCotas } from "@/lib/cotas-serie.functions";
import { hojeSaoPaulo } from "@/lib/cotas";
import { VISOES_COTAS, type FundoCotas } from "@/lib/cotas-importacao";
import { CabecalhoCotas } from "./AcessoCotas";
import { SeletorVisao } from "./ControlesCotas";

export function FundosCotas() {
  const qc = useQueryClient(), consultar = useServerFn(consultarCotas), editar = useServerFn(editarFundoCotas);
  const [busca, setBusca] = useState(""), [msg, setMsg] = useState<string | null>(null), [salvando, setSalvando] = useState<string | null>(null);
  const lista = useQuery({ queryKey: ["cotas", "fundos"], queryFn: () => { const data = hojeSaoPaulo(); return consultar({ data: { inicio: data, fim: data } }); } });
  async function salvar(fundo: FundoCotas, visao: string, esperado: boolean) {
    const valida = VISOES_COTAS.find((v) => v === visao); if (!valida) return;
    setSalvando(fundo.id); setMsg(null);
    try { await editar({ data: { id: fundo.id, visao_butia: valida, esperado_diario: esperado } }); setMsg(`${fundo.cod_carteira}: alteração salva.`); await qc.invalidateQueries({ queryKey: ["cotas"] }); }
    catch { setMsg("Não foi possível salvar a alteração. Tente novamente."); } finally { setSalvando(null); }
  }
  return <div className="mx-auto max-w-screen-xl p-4 sm:p-6"><CabecalhoCotas titulo="Fundos" /><Input aria-label="Buscar fundo" className="mb-4 max-w-sm" placeholder="Buscar fundo ou CNPJ" value={busca} onChange={(e) => setBusca(e.target.value)} />{msg && <p role="status" className="mb-4 text-sm text-muted-foreground">{msg}</p>}{lista.isPending && <p className="py-4 text-muted-foreground">Carregando fundos...</p>}{lista.isError && <p role="alert">Não foi possível carregar o cadastro. <Button variant="link" onClick={() => void lista.refetch()}>Tentar novamente</Button></p>}<div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><thead className="bg-primary text-primary-foreground text-left"><tr>{["Carteira", "Código do arquivo", "CNPJ", "Classificação CVM", "Exclusivo", "Visão Butiá", "Esperado diário"].map((h) => <th key={h} className="whitespace-nowrap px-3 py-3">{h}</th>)}</tr></thead><tbody>{lista.data?.fundos.filter((f) => `${f.cod_carteira} ${f.cod_arquivo} ${f.cnpj}`.toLowerCase().includes(busca.toLowerCase())).map((f) => <tr key={f.id} className="border-t"><td className="whitespace-nowrap px-3 py-3 font-medium">{f.cod_carteira}</td><td className="px-3 py-3 text-xs text-muted-foreground">{f.cod_arquivo || "—"}</td><td className="whitespace-nowrap px-3 py-3 tabular-nums">{f.cnpj}</td><td className="px-3 py-3">{f.classificacao_cvm}</td><td className="px-3 py-3">{f.excl ? "Sim" : "Não"}</td><td className="px-3 py-3"><SeletorVisao label={`Visão de ${f.cod_carteira}`} todas={false} valor={f.visao_butia} disabled={salvando !== null} alterar={(v) => void salvar(f, v, f.esperado_diario)} /></td><td className="px-3 py-3"><div className="flex items-center gap-2"><Switch aria-label={`Esperado diário de ${f.cod_carteira}`} checked={f.esperado_diario} disabled={salvando !== null} onCheckedChange={(v) => void salvar(f, f.visao_butia, v)} /><span className="text-xs text-muted-foreground">{f.esperado_diario ? "Sim" : "Não"}</span></div></td></tr>)}</tbody></table></div></div>;
}
