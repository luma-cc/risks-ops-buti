import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CabecalhoCotas, SoAdmin } from "@/components/cotas/AcessoCotas";
import { lerCabecalho, listarCarteiras } from "@/lib/cotas.functions";
import { brParaIso, CAMPOS_CABECALHO, hojeSaoPaulo, isoParaBr, ultimoDiaUtil } from "@/lib/cotas";

export const Route = createFileRoute("/ops/cotas/diagnostico")({ component: () => <SoAdmin><Diagnostico /></SoAdmin> });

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
      {r && !r.ok && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
          <p className="font-medium">{r.motivo}</p>
          {r.chegouAte.length > 0 && <p className="mt-1">Chegou até: {r.chegouAte.join(" / ")}</p>}
          {r.nomesEncontrados.length > 0 && <><p className="mt-2">Nomes encontrados nesse nível:</p><ul className="mt-1 list-inside list-disc text-muted-foreground">{r.nomesEncontrados.map((n) => <li key={n}>{n}</li>)}</ul></>}
        </div>
      )}
      {r?.ok && dataLida && (
        <>
          <p className="mb-2 text-sm text-muted-foreground">{r.caminho} · {r.arquivos.length} arquivo(s) .xml</p>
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
              {CAMPOS_CABECALHO.map((c) => <div key={c} className="contents"><dt className="font-mono text-muted-foreground">{c}</dt><dd className="break-words">{mCab.data.ok ? mCab.data.cabecalho[c] ?? "—" : ""}</dd></div>)}
            </dl>
          )}
        </>
      )}
    </div>
  );
}
