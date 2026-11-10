import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarHeader, SidebarMenu,
  SidebarMenuButton, SidebarMenuItem, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem, useSidebar,
} from "@/components/ui/sidebar";
import { MODULOS, type Modulo } from "@/config/modulos";
import { manifestQuery } from "@/lib/laminas";

function ItemModulo({ m }: { m: Modulo }) {
  const { state, isMobile, setOpenMobile } = useSidebar();
  const loc = useRouterState({ select: (r) => r.location });
  const ativo = loc.pathname.startsWith(m.prefixo);
  const [aberto, setAberto] = useState(ativo);
  useEffect(() => { if (ativo) setAberto(true); }, [ativo]);
  const { data: manifest } = useQuery({ ...manifestQuery(), enabled: !!m.subitens });
  const mes = (loc.search as { mes?: string }).mes;
  const comp = manifest && mes && manifest.competencias.some((c) => c.id === mes) ? mes : manifest?.competencia_mais_recente;
  const subs = m.subitens && manifest && comp ? m.subitens({ manifest, comp }) : [];
  const fechar = () => isMobile && setOpenMobile(false);
  const Icone = m.icone;

  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild={!subs.length} isActive={ativo} tooltip={m.titulo} onClick={() => subs.length && setAberto((v) => !v)}>
        {subs.length ? (
          <>
            <Icone className="h-4 w-4" />
            <span>{m.titulo}</span>
            <ChevronDown className={`ml-auto h-4 w-4 transition-transform ${aberto ? "" : "-rotate-90"}`} />
          </>
        ) : (
          <Link to={m.to as never} params={m.params as never} onClick={fechar}>
            <Icone className="h-4 w-4" />
            <span>{m.titulo}</span>
          </Link>
        )}
      </SidebarMenuButton>
      {subs.length > 0 && aberto && state !== "collapsed" && (
        <SidebarMenuSub>
          {subs.map((s) => {
            const href = s.to.replace("$grupo", s.params?.["grupo"] ?? "");
            return (
              <SidebarMenuSubItem key={s.id}>
                <SidebarMenuSubButton asChild isActive={loc.pathname === href}>
                  <Link to={s.to as never} params={s.params as never} search={(mes ? { mes } : {}) as never} onClick={fechar}>
                    <span>{s.titulo}</span>
                  </Link>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            );
          })}
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  );
}

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <Link to="/" className="flex h-10 items-center gap-2 px-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <span className="font-display text-xl font-bold lowercase text-sidebar-primary group-data-[collapsible=icon]:text-base">butiá</span>
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-sidebar-foreground/70 group-data-[collapsible=icon]:hidden">Ops</span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {MODULOS.map((m) => <ItemModulo key={m.id} m={m} />)}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
