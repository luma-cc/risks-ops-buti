import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu,
  SidebarMenuAction, SidebarMenuButton, SidebarMenuItem, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem, SidebarSeparator, useSidebar,
} from "@/components/ui/sidebar";
import { MENU_OPS, subitemAtivo, type ItemMenu } from "@/config/menuOps";
import { MENU_RISK } from "@/config/menuRisk";

function Item({ m }: { m: ItemMenu }) {
  const { state, isMobile, setOpenMobile, setOpen } = useSidebar();
  const loc = useRouterState({ select: (r) => r.location });
  const ativo = loc.pathname.startsWith(m.prefixo);
  const [aberto, setAberto] = useState(ativo);
  useEffect(() => { if (ativo) setAberto(true); }, [ativo]);
  const subs = m.subitens ?? [];
  const mes = (loc.search as { mes?: string }).mes;
  const fechar = () => isMobile && setOpenMobile(false);
  const abrirCotas = () => {
    setAberto(true);
    if (!isMobile && state === "collapsed") setOpen(true);
  };
  const Icone = m.icone;
  const subAtivo = subitemAtivo(loc.pathname, subs);
  const conteudo = <><Icone className="h-4 w-4" /><span>{m.titulo}</span></>;

  return (
    <SidebarMenuItem>
      {m.id === "cotas" ? (
        <>
          <SidebarMenuButton asChild isActive={ativo} tooltip={m.titulo}>
            <Link to={m.to as never} params={m.params as never} onClick={abrirCotas}>{conteudo}</Link>
          </SidebarMenuButton>
          <SidebarMenuAction
            type="button"
            aria-label={`${aberto ? "Recolher" : "Expandir"} ${m.titulo}`}
            aria-expanded={aberto}
            onClick={() => setAberto((v) => !v)}
          >
            <ChevronDown className={`transition-transform ${aberto ? "" : "-rotate-90"}`} />
          </SidebarMenuAction>
        </>
      ) : (
        <SidebarMenuButton asChild={!subs.length} isActive={ativo} tooltip={m.titulo} onClick={() => subs.length && setAberto((v) => !v)}>
          {subs.length ? (
            <>
              {conteudo}
              <ChevronDown className={`ml-auto h-4 w-4 transition-transform ${aberto ? "" : "-rotate-90"}`} />
            </>
          ) : (
            <Link to={m.to as never} params={m.params as never} onClick={fechar}>{conteudo}</Link>
          )}
        </SidebarMenuButton>
      )}
      {subs.length > 0 && aberto && state !== "collapsed" && (
        <SidebarMenuSub>
          {subs.map((s) => {
            return (
              <SidebarMenuSubItem key={s.id}>
                <SidebarMenuSubButton asChild isActive={subAtivo === s.id}>
                  <Link to={s.to as never} params={s.params as never} search={(s.params ? { mes } : {}) as never} onClick={fechar}><span>{s.titulo}</span></Link>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            );
          })}
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  );
}

function Area({ rotulo, itens }: { rotulo: string; itens: ItemMenu[] }) {
  return (
    <SidebarGroup>
      <SidebarGroupLabel className="uppercase tracking-[0.15em]">{rotulo}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>{itens.map((m) => <Item key={m.id} m={m} />)}</SidebarMenu>
        {itens.length === 0 && <p className="px-2 py-2 text-xs text-sidebar-foreground/50 group-data-[collapsible=icon]:hidden">Em breve</p>}
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <Link to="/" className="flex h-10 items-center gap-2 px-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <span className="font-display text-xl font-bold lowercase text-sidebar-primary group-data-[collapsible=icon]:text-base">butiá</span>
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-sidebar-foreground/70 group-data-[collapsible=icon]:hidden whitespace-nowrap">Ops &amp; Risks</span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <Area rotulo="Ops" itens={MENU_OPS} />
        <SidebarSeparator />
        <Area rotulo="Risks" itens={MENU_RISK} />
      </SidebarContent>
    </Sidebar>
  );
}
