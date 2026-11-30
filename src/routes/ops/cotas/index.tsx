import { createFileRoute, Link } from "@tanstack/react-router";
import { CabecalhoCotas, useAcessoCotas } from "@/components/cotas/AcessoCotas";
import { ROTA_COTAS_DIAGNOSTICO, ROTA_COTAS_USUARIOS } from "@/config/rotas";

export const Route = createFileRoute("/ops/cotas/")({ component: Inicio });

function Inicio() {
  const a = useAcessoCotas();
  return (
    <div className="mx-auto max-w-5xl p-6">
      <CabecalhoCotas titulo="Cotas" subtitulo="Módulo em construção. As carteiras diárias dos fundos vão aparecer aqui." />
      {a?.papel === "admin" && (
        <div className="flex flex-wrap gap-3 text-sm">
          <Link to={ROTA_COTAS_DIAGNOSTICO} className="rounded-md border bg-card px-4 py-3 hover:bg-accent">Diagnóstico do SharePoint</Link>
          <Link to={ROTA_COTAS_USUARIOS} className="rounded-md border bg-card px-4 py-3 hover:bg-accent">Usuários</Link>
        </div>
      )}
    </div>
  );
}
