import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { listarFundosCotas } from "@/lib/cotas-serie.functions";
import { filtrarFundosCotas, situacaoFundo, visaoDoFundo, type FiltroStatusFundo } from "@/lib/cotas-fundos";
import { CabecalhoCotas } from "./AcessoCotas";
import { formatarCnpj } from "@/lib/cotas-movimentos";
import { SeletorVisao } from "./ControlesCotas";

const seletor = "h-10 rounded-md border border-input bg-background px-3 text-sm";
const percentual = new Intl.NumberFormat("pt-BR", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 3 });
const dataCarga = (valor: string | null) => valor ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" }).format(new Date(valor)) : "—";

export function FundosCotas() {
  const consultar = useServerFn(listarFundosCotas);
  const [busca, setBusca] = useState(""), [visao, setVisao] = useState("Todas"), [administrador, setAdministrador] = useState("Todos"), [status, setStatus] = useState<FiltroStatusFundo>("ativos");
  const lista = useQuery({ queryKey: ["cotas", "fundos", "cadastro"], queryFn: () => consultar({ data: {} }) });
  const fundos = lista.data?.fundos ?? [];
  const administradores = [...new Set(fundos.map((f) => f.administrador.trim()).filter(Boolean))].sort();
  const filtrados = filtrarFundosCotas(fundos, { busca, visao, administrador, status });
  return <div className="mx-auto max-w-screen-2xl p-4 sm:p-6">
    <CabecalhoCotas titulo="Fundos" subtitulo={`Cadastro único · somente leitura · última carga ${dataCarga(lista.data?.ultimaCarga ?? null)}`} />
    <div className="mb-4 flex flex-wrap items-end gap-3">
      <div className="min-w-64 flex-1 space-y-1"><Label htmlFor="fundos-busca">Buscar</Label><Input id="fundos-busca" placeholder="Nome, apelido, Quantum, arquivo ou CNPJ" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
      <SeletorVisao valor={visao} alterar={setVisao} />
      {administradores.length > 0 && <div className="space-y-1"><Label htmlFor="fundos-administrador">Administrador</Label><select id="fundos-administrador" className={seletor} value={administrador} onChange={(e) => setAdministrador(e.target.value)}><option>Todos</option>{administradores.map((a) => <option key={a}>{a}</option>)}</select></div>}
      <div className="space-y-1"><Label htmlFor="fundos-status">Situação</Label><select id="fundos-status" className={seletor} value={status} onChange={(e) => setStatus(e.target.value as FiltroStatusFundo)}><option value="ativos">Ativos</option><option value="inativos">Inativos</option><option value="encerrados">Encerrados</option><option value="todos">Todos</option></select></div>
    </div>
    {lista.isPending && <p className="py-4 text-muted-foreground">Carregando fundos...</p>}
    {lista.isError && <p role="alert">Não foi possível carregar o cadastro. <Button variant="link" onClick={() => void lista.refetch()}>Tentar novamente</Button></p>}
    {lista.data && <><p className="mb-3 text-sm text-muted-foreground">{filtrados.length} fundos · encerrado = data de encerramento preenchida; inativo = código do arquivo em branco</p><div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><thead className="bg-primary text-left text-primary-foreground"><tr>{["Fundo", "Apelido", "Cod Quantum", "Código do arquivo", "CNPJ", "Administrador", "CNPJ administrador", "Classificação CVM", "Visão Butiá", "Taxa adm", "Benchmark", "Feeder", "Encerramento", "Situação"].map((h) => <th key={h} className="whitespace-nowrap px-3 py-3">{h}</th>)}</tr></thead><tbody>{filtrados.map((f) => <tr key={f.id} className="border-t align-top"><td className="min-w-80 px-3 py-3"><div className="font-medium">{f.nome || "—"}</div><div className="text-xs text-muted-foreground">{f.cod_carteira}</div></td><td className="min-w-56 px-3 py-3">{f.apelido || "—"}</td><td className="min-w-64 px-3 py-3">{f.cod_quantum || "—"}</td><td className="px-3 py-3 text-xs text-muted-foreground">{f.cod_arquivo || "—"}</td><td className="whitespace-nowrap px-3 py-3 tabular-nums">{formatarCnpj(f.cnpj) || "—"}</td><td className="px-3 py-3">{f.administrador || "—"}</td><td className="whitespace-nowrap px-3 py-3 tabular-nums">{f.cnpj_administrador || "—"}</td><td className="whitespace-nowrap px-3 py-3">{f.classificacao_cvm}</td><td className="whitespace-nowrap px-3 py-3">{visaoDoFundo(f)}</td><td className="whitespace-nowrap px-3 py-3 text-right">{f.taxa_adm === null ? "—" : percentual.format(f.taxa_adm)}</td><td className="px-3 py-3">{f.benchmark || "—"}</td><td className="px-3 py-3">{f.feeder ? "Sim" : "Não"}</td><td className="whitespace-nowrap px-3 py-3">{f.encerramento ? f.encerramento.split("-").reverse().join("/") : "—"}</td><td className="whitespace-nowrap px-3 py-3">{situacaoFundo(f)}</td></tr>)}</tbody></table></div>{filtrados.length === 0 && <p className="py-6 text-sm text-muted-foreground">Nenhum fundo corresponde aos filtros.</p>}</>}
  </div>;
}
