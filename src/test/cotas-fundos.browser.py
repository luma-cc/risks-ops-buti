# Regressão de leitura: executar uma cópia em /tmp/browser após lovable auth-session --json --self.
import asyncio
import os
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  context=await signed_in_context(browser,viewport={"width":1280,"height":1800})
  page=await context.new_page()
  page.on('pageerror',lambda e: print('PAGEERROR:',e))
  page.on('console',lambda m: m.type=='error' and print('CONSOLE ERROR:',m.text))
  try:
   await page.goto('http://localhost:8080/ops/cotas/fundos',wait_until='domcontentloaded')
   await expect(page.get_by_label('Situação',exact=True)).to_be_visible()
   await expect(page.get_by_text('18 fundos ·',exact=False)).to_be_visible()
   await expect(page.get_by_label('Administrador',exact=True)).to_be_visible()
   await page.get_by_label('Situação',exact=True).select_option('encerrados')
   await expect(page.get_by_text('6 fundos ·',exact=False)).to_be_visible()
   row=page.get_by_role('row').filter(has=page.get_by_text('Multicap_FIA',exact=True))
   await expect(row.get_by_role('cell',name='Não',exact=True)).to_be_visible()
   await expect(row.get_by_role('cell',name='02/03/2026',exact=True)).to_be_visible()
   await expect(row.get_by_role('cell',name='Encerrado',exact=True)).to_be_visible()
   row=page.get_by_role('row').filter(has=page.get_by_text('Multicap_CIC',exact=True))
   await expect(row.get_by_role('cell',name='Sim',exact=True)).to_be_visible()
   await page.screenshot(path=str(Path(__file__).parent / 'encerrados.png'))
   await page.get_by_label('Situação',exact=True).select_option('todos')
   await expect(page.get_by_text('24 fundos ·',exact=False)).to_be_visible()
   for data, presente in [('2026-03-02', True), ('2026-03-03', False)]:
    aum=await page.evaluate("""async ({url,data,publishableKey}) => {
      const k=Object.keys(localStorage).find(k=>k.startsWith('sb-') && k.endsWith('-auth-token'));
      if(!k) throw new Error('Sessão de teste ausente');
      const session=JSON.parse(localStorage.getItem(k));
      const response=await fetch(url+'/rest/v1/rpc/cotas_mov_aum', {method:'POST', headers:{'Content-Type':'application/json','apikey':publishableKey,'Authorization':'Bearer '+session.access_token},body:JSON.stringify({p_inicio:data,p_fim:data,p_gran:'day'})});
      if(!response.ok) throw new Error('Falha ao consultar AuM: '+response.status);
      return response.json();
    }""", {'url':os.environ['SUPABASE_URL'],'data':data,'publishableKey':os.environ['SUPABASE_PUBLISHABLE_KEY']})
    ponta={p['fundo']:p['pl'] for p in aum['ponta']}
    assert ('Multicap_CIC' in ponta)==presente, (data,ponta)
    assert 'Multicap_FIA' not in ponta, data
    print('OK AuM:',data,'Multicap CIC incluído' if presente else 'Multicap CIC excluído','master excluído')
   print('OK: 18 ativos, 6 encerrados, 24 no total; filtro administrador visível; Multicap master e feeder corretos.')
  except Exception:
   print('FAILED at',page.url); print(await page.locator('body').aria_snapshot()); await page.screenshot(path=str(Path(__file__).parent / 'failure.png')); raise
  await browser.close()
asyncio.run(main())
