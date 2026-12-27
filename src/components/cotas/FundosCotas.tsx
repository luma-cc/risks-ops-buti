import { useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDown, ArrowUp, ChevronDown, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { listarCadastro, compararSupportCadastro, confirmarRecargaCadastro } from "@/lib/cadastro.functions";
import { exibirCnpj, validarCadastro, type RegistroCadastro } from "@/lib/cadastro";
import { visaoDoFundo } from "@/lib/cotas-fundos";
import { CabecalhoCotas, useAcessoCotas } from "./AcessoCotas";
import { isoParaBr } from "@/lib/cotas";
const rota = getRouteApi("/ops/cadastro");
const percentual = new Intl.NumberFormat("pt-BR", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 3 });
const colunas: { chave: keyof RegistroCadastro | "status"; titulo: string; valor: (f: RegistroCadastro) => string }[] = [
  { chave: "cod_arquivo", titulo: "cod arquivo", valor: f => f.cod_arquivo },
  { chave: "cod_carteira", titulo: "cod carteira", valor: f => f.cod_carteira },
  { chave: "estrutura", titulo: "Estrutura", valor: f => f.estrutura },
  { chave: "conta_btg", titulo: "Conta BTG", valor: f => f.conta_btg },
  { chave: "cnpj", titulo: "CNPJ da classe", valor: f => exibirCnpj(f.cnpj) },
  { chave: "inception", titulo: "Inception", valor: f => f.inception ? isoParaBr(f.inception) : "" },
  { chave: "classificacao_cvm", titulo: "Classificação CVM", valor: f => f.classificacao_cvm },
  { chave: "classificacao_anbima", titulo: "Classificação ANBIMA", valor: f => f.classificacao_anbima },
  { chave: "benchmark", titulo: "Benchmark", valor: f => f.benchmark },
  { chave: "feeder", titulo: "feeder", valor: f => f.feeder ? "Sim" : "Não" },
  { chave: "excl", titulo: "excl.", valor: f => f.excl ? "Sim" : "Não" },
  { chave: "single", titulo: "single", valor: f => f.single ? "Sim" : "Não" },
  { chave: "administrador", titulo: "administrador", valor: f => f.administrador },
  { chave: "encerramento", titulo: "encerramento", valor: f => f.encerramento ? isoParaBr(f.encerramento) : "" },
  { chave: "status", titulo: "Status", valor: f => f.encerramento ? "Encerrado" : "Ativo" },
  { chave: "nome", titulo: "Fundo", valor: f => f.nome },
  { chave: "apelido", titulo: "Apelido", valor: f => f.apelido },
  { chave: "cod_quantum", titulo: "Cod Quantum", valor: f => f.cod_quantum ?? "" },
  { chave: "cnpj_administrador", titulo: "CNPJ administrador", valor: f => exibirCnpj(f.cnpj_administrador) },
  { chave: "visao_butia", titulo: "Visão Butiá", valor: f => visaoDoFundo(f) },
  { chave: "taxa_adm", titulo: "Taxa adm", valor: f => f.taxa_adm === null ? "" : percentual.format(f.taxa_adm) },
];
export function FundosCotas() {
  const consultar = useServerFn(listarCadastro), comparar = useServerFn(compararSupportCadastro);
  const qc = useQueryClient(), confirmar = useServerFn(confirmarRecargaCadastro);
  const [mensagem, setMensagem] = useState("");
  const a = useAcessoCotas(), search = rota.useSearch(), navigate = rota.useNavigate();
  const [aberto, setAberto] = useState(false);
  const status = ["ativos", "encerrados", "todos"].includes(search.status ?? "") ? search.status ?? "ativos" : "ativos";
  const busca = search.busca ?? "", administrador = search.administrador ?? "Todos", visao = search.visao ?? "Todas";
  const atualizar = (valores: Partial<typeof search>) => void navigate({ search: prev => ({ ...prev, ...valores }), replace: true });
  const lista = useQuery({ queryKey: ["cotas", "cadastro"], queryFn: () => consultar({ data: {} }) });
  const recarga = useMutation({ mutationFn: () => comparar({ data: {} }), onSuccess: () => setAberto(true) });
  const gravar = useMutation({ mutationFn: (ultimaCarga: string | null) => confirmar({ data: { ultimaCarga } }), onSuccess: async r => { setMensagem(`Recarga confirmada: ${r.total} fundos atualizados. Nenhum fundo foi apagado.`); setAberto(false); await qc.invalidateQueries({ queryKey: ["cotas"] }); } });
  const fundos = lista.data?.fundos ?? [], encerrados = fundos.filter(f => f.encerramento).length;
  const avisos = validarCadastro(fundos);
  const administradores = [...new Set(fundos.map(f => f.administrador).filter(Boolean))].sort();
  const visoes = [...new Set(fundos.map(visaoDoFundo).filter(Boolean))].sort();
  const ordem = colunas.find(c => c.chave === search.ordem) ?? colunas[0]!;
  const filtrados = fundos.filter(f => (status === "todos" || (status === "encerrados" ? !!f.encerramento : !f.encerramento)) && (administrador === "Todos" || f.administrador === administrador) && (visao === "Todas" || visaoDoFundo(f) === visao) && colunas.some(c => c.valor(f).toLowerCase().includes(busca.trim().toLowerCase()))).sort((f, g) => {
    const k = ordem.chave;
    const v = k === "status" ? ordem.valor(f).localeCompare(ordem.valor(g), "pt-BR") : typeof f[k] === "number" && typeof g[k] === "number" ? Number(f[k]) - Number(g[k]) : String(f[k] ?? "").localeCompare(String(g[k] ?? ""), "pt-BR", { numeric: true });
    return v * (search.desc ? -1 : 1);
  });
  return <div className="mx-auto max-w-screen-2xl p-4 sm:p-6">
    <CabecalhoCotas modulo="OPS" titulo="Cadastro" subtitulo={`Somente leitura · support ${lista.data?.arquivo ?? "—"}`} />
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-medium">{fundos.length - encerrados} ativos · {encerrados} encerrados</p>{a?.papel === "admin" && <Button variant="outline" disabled={recarga.isPending || !lista.data} onClick={() => { gravar.reset(); setMensagem(""); recarga.mutate(); }}><RefreshCw className="mr-2 h-4 w-4" />{recarga.isPending ? "Comparando..." : "Recarregar da support"}</Button>}</div>
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(240px,1fr)_180px_180px_240px]">
      <div className="space-y-1"><Label htmlFor="cadastro-busca">Buscar</Label><Input id="cadastro-busca" placeholder="Buscar em todas as colunas" value={busca} onChange={e => atualizar({ busca: e.target.value })} /></div>
      <div className="space-y-1"><Label>Situação</Label><Select value={status} onValueChange={v => atualizar({ status: v })}><SelectTrigger aria-label="Situação"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ativos">Ativos</SelectItem><SelectItem value="encerrados">Encerrados</SelectItem><SelectItem value="todos">Todos</SelectItem></SelectContent></Select></div>
      <div className="space-y-1"><Label>Visão Butiá</Label><Select value={visao} onValueChange={v => atualizar({ visao: v })}><SelectTrigger aria-label="Visão Butiá"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Todas">Todas</SelectItem>{visoes.map(v => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent></Select></div>
      {administradores.length > 0 && <div className="space-y-1"><Label>Administrador</Label><Select value={administrador} onValueChange={v => atualizar({ administrador: v })}><SelectTrigger aria-label="Administrador"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Todos">Todos</SelectItem>{administradores.map(v => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent></Select></div>}
    </div>
    {mensagem && <p role="status" className="mb-4 text-sm text-primary">{mensagem}</p>}
    {lista.isPending && <p>Carregando cadastro...</p>}
    {lista.isError && <p role="alert">Não foi possível carregar o cadastro. <Button variant="link" onClick={() => void lista.refetch()}>Tentar novamente</Button></p>}
    {recarga.isError && <p role="alert" className="mb-4 text-sm text-destructive">Não foi possível comparar a support. Tente novamente.</p>}
    {lista.data && <><Collapsible className="mb-5 rounded-md border"><CollapsibleTrigger className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold">Validação do cadastro<ChevronDown className="h-4 w-4" /></CollapsibleTrigger><CollapsibleContent className="px-4 pb-4"><p className="mb-3 text-xs text-muted-foreground">Avisos informativos: não bloqueiam consultas, recargas ou cálculos.</p>{avisos.length ? <ul className="space-y-2 text-sm">{avisos.map((v, i) => <li key={`${v.fundo}/${i}`}><strong>{v.fundo}</strong> — {v.mensagem}{v.informativo ? " (informativo)" : ""}</li>)}</ul> : <p>Sem pendências.</p>}</CollapsibleContent></Collapsible>
    <p className="mb-3 text-sm text-muted-foreground">{filtrados.length} fundos no filtro</p>
    <div className="max-h-[70vh] overflow-auto rounded-md border" data-testid="tabela-cadastro"><table aria-label="Cadastro de fundos" className="w-full text-sm"><thead className="sticky top-0 z-20 bg-primary text-primary-foreground"><tr>{colunas.map((c, i) => <th key={c.chave} aria-sort={ordem.chave === c.chave ? search.desc ? "descending" : "ascending" : "none"} className={`whitespace-nowrap px-3 py-3 text-left ${i === 0 ? "sticky left-0 z-30 bg-primary" : ""}`}><button className="inline-flex items-center gap-1" onClick={() => atualizar({ ordem: c.chave, desc: search.ordem === c.chave ? !search.desc : false })}>{c.titulo}{ordem.chave === c.chave && (search.desc ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}</button></th>)}</tr></thead><tbody>{filtrados.map(f => <tr key={f.id} className="border-t align-top">{colunas.map((c, i) => <td key={c.chave} className={`whitespace-nowrap px-3 py-3 ${i === 0 ? "sticky left-0 z-10 border-r bg-background font-medium" : ""}`}>{c.valor(f) || "—"}</td>)}</tr>)}{!filtrados.length && <tr><td colSpan={colunas.length} className="px-3 py-8 text-center text-muted-foreground">Nenhum fundo corresponde aos filtros.</td></tr>}</tbody></table></div></>}
    <Dialog open={aberto} onOpenChange={setAberto}><DialogContent className="max-h-[85vh] max-w-3xl overflow-auto"><DialogHeader><DialogTitle>Comparação com a support</DialogTitle></DialogHeader>{recarga.data && <div className="space-y-4 text-sm"><p>{recarga.data.arquivo}</p><p className="font-medium">{recarga.data.novos.length} novos · {recarga.data.alterados.length} alterados · {recarga.data.removidos.length} ausentes da support</p>{recarga.data.novos.map(f => <p key={f.cod_carteira}>Novo: {f.cod_carteira}</p>)}{recarga.data.alterados.map(d => <section key={d.codigo}><h3 className="font-semibold">{d.codigo}</h3><ul>{d.campos.map(c => <li key={c.campo}>{c.campo}: {c.antes} → {c.depois}</li>)}</ul></section>)}{recarga.data.removidos.map(f => <p key={f.id}>Ausente: {f.cod_carteira}{f.encerramento ? " — encerrado preservado" : " — não será apagado"}</p>)}{!recarga.data.novos.length && !recarga.data.alterados.length && !recarga.data.removidos.length && <p>Sem alterações em relação ao cadastro vigente.</p>}<p className="rounded-md border bg-muted/40 p-3">Nenhum dado foi gravado ainda. Confirme abaixo para atualizar o cadastro atual. Fundos ausentes da support, inclusive encerrados, serão preservados.</p><div className="flex flex-wrap gap-3"><Button disabled={gravar.isPending} onClick={() => gravar.mutate(recarga.data!.ultimaCarga)}>{gravar.isPending ? "Gravando..." : "Confirmar recarga"}</Button><Button disabled={gravar.isPending} variant="outline" onClick={() => setAberto(false)}>Fechar comparação</Button></div>{gravar.isError && <p role="alert" className="text-destructive">Não foi possível confirmar. Compare novamente: o cadastro pode ter mudado.</p>}</div>}</DialogContent></Dialog>
  </div>;
}
