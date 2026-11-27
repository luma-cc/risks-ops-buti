import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { montarAbasExcel, nomeArquivoExcel } from "@/lib/atribuicao-excel";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TabelaAtribuicao } from "@/components/atribuicao/TabelaAtribuicao";
import { CascatasAtribuicao } from "@/components/atribuicao/CascatasAtribuicao";
import { AvisosProcessamento } from "@/components/atribuicao/AvisosProcessamento";
import { categoriasQuery, nomeGrupo } from "@/lib/visoes";
import { CLASSES_PERFORMANCE, GRUPO_BUTIA, FUNDOS_PERFORMANCE, type ClassePerformance } from "@/config/performanceFundos";
import { atribuicaoQuery, janelasQuery, linhasTabela, manifestPerfQuery } from "@/lib/atribuicao";

export const Route = createFileRoute("/ops/atribuicao-performance")({
  validateSearch: zodValidator(z.object({
    mes: fallback(z.string(), "").optional(),
    classe: fallback(z.string(), "").optional(),
    fundo: fallback(z.string(), "").optional(),
  })),
  head: () => ({
    meta: [
      { title: "Atribuição de performance — Butiá Ops & Risks" },
      { name: "description", content: "Contribuição de cada categoria para o retorno dos fundos Butiá por janela." },
      { property: "og:title", content: "Atribuição de performance — Butiá Ops & Risks" },
      { property: "og:description", content: "Atribuição de performance dos fundos Butiá." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Pagina,
});

const Discreto = ({ children }: { children: React.ReactNode }) => <p className="px-4 py-10 text-center text-sm text-muted-foreground">{children}</p>;

function Pagina() {
  const [gerando, setGerando] = useState(false);
  const [erroExcel, setErroExcel] = useState("");
  const s = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const mq = useQuery(manifestPerfQuery());
  const cq = useQuery(categoriasQuery());
  const rotuloClasse = (c: ClassePerformance) => nomeGrupo(cq.data, "butia", GRUPO_BUTIA[c]) ?? c;
  const meses = (mq.data?.meses ?? []).map((m) => m.mes).sort();
  const mes = s.mes && meses.includes(s.mes) ? s.mes : meses[meses.length - 1] ?? "";
  const classe: ClassePerformance = (CLASSES_PERFORMANCE as readonly string[]).includes(s.classe ?? "") ? (s.classe as ClassePerformance) : "RF";
  const fundos = FUNDOS_PERFORMANCE.filter((f) => f.classe === classe);
  const fundo = fundos.find((f) => f.tag === s.fundo) ?? fundos[0];
  const jq = useQuery(janelasQuery(mes));
  const aq = useQuery(atribuicaoQuery(mes));
  const master = fundo?.blocos.find((b) => b.rotulo === "MASTER");
  const dadosMaster = master ? jq.data?.fundos[master.tag] : undefined;
  const ordemMaster = dadosMaster ? linhasTabela(dadosMaster) : [];
  const ir = (p: Partial<typeof s>) => navigate({ search: (a) => ({ ...a, ...p }) });
  const exportarExcel = async () => {
    if (!jq.data || gerando) return;
    setGerando(true);
    setErroExcel("");
    try {
      const abas = montarAbasExcel(fundos, jq.data, rotuloClasse(classe), mes);
      const { baixarExcelAtribuicao } = await import("@/lib/atribuicao-excel-download");
      await baixarExcelAtribuicao(abas, nomeArquivoExcel(rotuloClasse(classe), mes));
    } catch {
      setErroExcel("Não foi possível gerar o Excel. Tente novamente.");
    } finally { setGerando(false); }
  };

  if (mq.isPending) return <Discreto>Carregando…</Discreto>;
  if (mq.isError || !mq.data) return <Discreto>Não foi possível carregar a lista de meses.</Discreto>;

  return (
    <div>
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur sm:px-6">
        <h1 className="mr-auto font-display text-xl font-semibold text-primary">Atribuição de performance</h1>
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Período</span>
          <div className="flex items-center gap-1">
          <Select value={mes} onValueChange={(v) => ir({ mes: v })}>
            <SelectTrigger className="w-32" aria-label="Mês"><SelectValue /></SelectTrigger>
            <SelectContent>{[...meses].reverse().map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
          </Select>
          <AvisosProcessamento avisos={aq.data?.avisos ?? []} erros={aq.data?.erros ?? []} />
          </div>
        </div>
        <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">Classe</span>
        <Select value={classe} onValueChange={(v) => ir({ classe: v, fundo: undefined })}>
          <SelectTrigger className="w-40" aria-label="Classe"><SelectValue>{rotuloClasse(classe)}</SelectValue></SelectTrigger>
          <SelectContent>{CLASSES_PERFORMANCE.map((c) => <SelectItem key={c} value={c}>{rotuloClasse(c)}</SelectItem>)}</SelectContent>
        </Select>
        </div>
        <Button className="self-end" variant="outline" disabled={gerando || !jq.data || jq.isPending || cq.isPending} onClick={exportarExcel}>
          {gerando ? <Loader2 className="animate-spin" /> : <Download />}{gerando ? "Gerando..." : "Exportar Excel"}
        </Button>
      </div>
      {erroExcel && <p role="alert" className="px-4 pt-3 text-sm text-destructive sm:px-6">{erroExcel}</p>}
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <nav className="flex flex-wrap gap-1 border-b" role="tablist">
          {fundos.map((f) => {
            const ativo = f.tag === fundo?.tag;
            return (
              <button key={f.tag} role="tab" aria-selected={ativo} onClick={() => ir({ fundo: f.tag })}
                className={`-mb-px border-b-2 px-3 py-2 font-display text-sm font-semibold transition-colors ${ativo ? "border-accent text-primary" : "border-transparent text-primary/60 hover:text-primary"}`}>
                {f.nome}
              </button>
            );
          })}
        </nav>
        {jq.isPending ? <Discreto>Carregando…</Discreto>
          : jq.isError ? <Discreto>Não foi possível carregar os dados do mês.</Discreto>
          : fundo?.blocos.map((bloco) => {
            const dados = jq.data?.fundos?.[bloco.tag];
            return (
              <section key={bloco.tag} aria-label={bloco.rotulo ?? fundo.nome}>
                {bloco.rotulo && <h2 className="mb-2 bg-muted/60 px-3 py-1.5 text-xs font-medium text-muted-foreground">{bloco.rotulo}</h2>}
                {dados ? <TabelaAtribuicao j={dados} ordemMaster={bloco.tag === master?.tag ? [] : ordemMaster} /> : <Discreto>Em atualização: dados deste mês ainda não disponíveis</Discreto>}
                {dados && <CascatasAtribuicao j={dados} tag={bloco.tag} feeder={bloco.rotulo === "CIC" || bloco.rotulo === "ICATU"} />}
              </section>
            );
          })}
      </main>
    </div>
  );
}
