import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CabecalhoCotas, SoAdmin } from "@/components/cotas/AcessoCotas";
import { lerCabecalho, listarCarteiras } from "@/lib/cotas.functions";
import { BIBLIOTECA_COTAS, brParaIso, hojeSaoPaulo, isoParaBr, ultimoDiaUtil } from "@/lib/cotas";
import { headCotas } from "@/lib/cotas-importacao";

export const Route = createFileRoute("/ops/cotas/diagnostico")({ head: () => headCotas("Diagnóstico", "Diagnóstico de leitura das carteiras no SharePoint da Butiá."), component: () => <SoAdmin><Diagnostico /></SoAdmin> });

const CAMPOS_DESTAQUE = ["dtposicao", "cnpj", "patliq", "vlcotasemitir", "vlcotasresgatar"] as const;
type PassoR = { ok: true; detalhe: string } | { ok: false; erro: { status: number; codigo: string; mensagem: string } | null; mensagem: string } | null;

function PassoView({ n, titulo, p }: { n: number; titulo: string; p: PassoR }) {
  const cor = !p ? "border-muted text-muted-foreground" : p.ok ? "border-emerald-300 bg-emerald-50" : "border-red-300 bg-red-50";
  return (
    <li className={`rounded-lg border p-3 text-sm ${cor}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
        <span className="min-w-0 font-medium">{n}. {titulo}</span>
        <span className={`shrink-0 font-semibold ${!p ? "" : p.ok ? "text-emerald-700" : "text-red-700"}`}>{!p ? "não verificado" : p.ok ? "OK" : "Erro"}</span>
      </div>
      {p?.ok && <p className="mt-1 break-words text-muted-foreground">{p.detalhe}</p>}
      {p && !p.ok && <>
        <p className="mt-1">{p.mensagem}</p>
        {p.erro && <p className="mt-1 break-words font-mono text-xs">Microsoft: {p.erro.codigo} (HTTP {p.erro.status}) — {p.erro.mensagem}</p>}
      </>}
    </li>
  );
}

const erroTexto = (e: unknown) => (e instanceof Error ? e.message : "Erro inesperado.");
const kb = (n: number) => `${(n / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} KB`;

function Diagnostico() {
  const [texto, setTexto] = useState(() => isoParaBr(ultimoDiaUtil(hojeSaoPaulo())));
  const [sel, setSel] = useState<string | null>(null);
  const listar = useServerFn(listarCarteiras); const ler = useServerFn(lerCabecalho);
  const iso = brParaIso(texto);
  const mLista = useMutation({ mutationFn: (d: string) => listar({ data: { data: d } }), onMutate: () => setSel(null) });
  const mCab = useMutation({ mutationFn: (v: { data: string; codigo: string }) => ler({ data: v }) });
  const r = mLista.data; const dataLida = mLista.variables;

  return (
    <div className="mx-auto max-w-5xl p-6">
      <CabecalhoCotas titulo="Diagnóstico do SharePoint" subtitulo="Confere se as carteiras do dia estão em Reportes/Cotas/AAAA/MM/DD." />
      <form onSubmit={(e) => { e.preventDefault(); if (iso) mLista.mutate(iso); }} className="mb-6 flex flex-wrap items-end gap-3">
        <div className="space-y-1"><Label htmlFor="d-data">Data</Label>
          <Input id="d-data" className="w-36" placeholder="dd/mm/aaaa" inputMode="numeric" value={texto} onChange={(e) => setTexto(e.target.value)} /></div>
        <Button type="submit" disabled={!iso || mLista.isPending}>{mLista.isPending ? "Listando..." : "Listar carteiras do dia"}</Button>
        {!iso && <p className="text-sm text-destructive">Data inválida. Use dd/mm/aaaa.</p>}
      </form>
      {mLista.isError && <p className="text-sm text-destructive">{erroTexto(mLista.error)}</p>}
      {r && (
        <ol className="mb-6 space-y-2">
          <PassoView n={1} titulo="Site raiz" p={r.site} />
          <PassoView n={2} titulo={`Biblioteca ${BIBLIOTECA_COTAS}`} p={r.biblioteca} />
          <PassoView n={3} titulo="Pasta Reportes/Cotas/AAAA/MM/DD" p={r.pasta} />
        </ol>
      )}
      {r && !r.pasta?.ok && r.bibliotecasVisiveis.length > 0 && (
        <div className="mb-6 rounded-lg border bg-card p-4 text-sm">
          <p className="font-medium">Bibliotecas que a conta enxerga no site raiz:</p>
          <ul className="mt-1 list-inside list-disc text-muted-foreground">{r.bibliotecasVisiveis.map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
      )}
      {r?.pasta?.ok && dataLida && (
        <>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-primary text-primary-foreground"><tr><th className="w-8" /><th className="px-3 py-2 text-left">Carteira</th><th className="px-3 py-2 text-right">Tamanho</th><th className="px-3 py-2 text-left">Modificado (Brasília)</th></tr></thead>
              <tbody>{r.arquivos.map((a) => (
                <tr key={a.codigo} className={`border-t ${sel === a.codigo ? "bg-accent" : ""}`}>
                  <td className="px-3 py-2"><input type="radio" name="carteira" aria-label={a.codigo} checked={sel === a.codigo} onChange={() => { setSel(a.codigo); mCab.reset(); }} /></td>
                  <td className="px-3 py-2 font-mono">{a.codigo}</td><td className="px-3 py-2 text-right">{kb(a.tamanho)}</td><td className="px-3 py-2">{a.modificado}</td>
                </tr>))}</tbody>
            </table>
            {r.arquivos.length === 0 && <p className="p-3 text-sm text-muted-foreground">A pasta existe, mas não tem arquivos .xml.</p>}
          </div>
          <Button className="mt-4" disabled={!sel || mCab.isPending} onClick={() => sel && mCab.mutate({ data: dataLida, codigo: sel })}>{mCab.isPending ? "Lendo..." : "Ler cabeçalho"}</Button>
          {mCab.isError && <p className="mt-2 text-sm text-destructive">{erroTexto(mCab.error)}</p>}
          {mCab.data && !mCab.data.ok && <p className="mt-2 text-sm text-destructive">{mCab.data.erro}</p>}
          {mCab.data?.ok && (
            <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1 rounded-lg border bg-card p-4 text-sm">
              {CAMPOS_DESTAQUE.map((c) => <div key={c} className="contents"><dt className="font-mono text-muted-foreground">{c}</dt><dd className="break-words">{mCab.data.ok ? mCab.data.cabecalho[c] ?? "—" : ""}</dd></div>)}
            </dl>
          )}
        </>
      )}
    </div>
  );
}
