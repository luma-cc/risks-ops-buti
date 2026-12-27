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
   await page.goto('http://localhost:8080/ops/cadastro',wait_until='domcontentloaded')
   await expect(page.get_by_text('18 ativos · 7 encerrados',exact=True)).to_be_visible()
   await expect(page.get_by_role('link',name='Cadastro',exact=True)).to_be_visible()
   await expect(page.get_by_role('link',name='Fundos',exact=True)).to_have_count(0)
   await expect(page.get_by_role('combobox',name='Situação',exact=True)).to_have_text('Ativos')
   await expect(page.get_by_role('combobox',name='Administrador',exact=True)).to_be_visible()
   table=page.get_by_role('table',name='Cadastro de fundos',exact=True)
   assert (await table.get_by_role('columnheader').all_text_contents())[0]=='cod arquivo'
   await expect(table.get_by_role('cell',name='07.865.739/0001-05',exact=True)).to_have_count(1)
   await page.get_by_label('Buscar',exact=True).fill('Vila_FIM_CP')
   await expect(page.get_by_text('1 fundos no filtro',exact=True)).to_be_visible()
   await page.get_by_label('Buscar',exact=True).fill('')
   await page.get_by_role('button',name='cod carteira',exact=True).click()
   await expect(table.get_by_role('columnheader',name='cod carteira',exact=True)).to_have_attribute('aria-sort','ascending')
   await page.get_by_role('combobox',name='Situação',exact=True).click()
   await page.get_by_role('option',name='Encerrados',exact=True).click()
   await expect(page.get_by_text('7 fundos no filtro',exact=True)).to_be_visible()
   await expect(table.get_by_role('row')).to_have_count(8)
   for codigo in ['Long_Biased_FIAx','Multicap_FIA','Multicap_CIC','PLUS_CP_RFx','EAGLE_1_FIA','EUPAR_FIM_CP','VILA_II_FIM_CP']:
    await expect(table.get_by_role('cell',name=codigo,exact=True)).to_have_count(1)
   await page.get_by_role('button',name='Validação do cadastro',exact=True).click()
   await expect(page.get_by_text('Avisos informativos: não bloqueiam consultas, recargas ou cálculos.',exact=True)).to_be_visible()
   await page.screenshot(path=str(Path(__file__).parent/'encerrados.png'))
   await page.get_by_role('button',name='Recarregar da support',exact=True).click()
   await expect(page.get_by_role('heading',name='Comparação com a support',exact=True)).to_be_visible()
   await expect(page.get_by_text('Sem alterações em relação ao cadastro vigente.',exact=True)).to_be_visible()
   await expect(page.get_by_role('button',name='Confirmar recarga',exact=True)).to_be_enabled()
   await page.get_by_role('button',name='Fechar comparação',exact=True).click()
   await page.goto('http://localhost:8080/ops/cotas/fundos',wait_until='domcontentloaded')
   await expect(page.get_by_role('heading',name='Cadastro',exact=True)).to_be_visible()
   assert '/ops/cadastro' in page.url
   await page.goto('http://localhost:8080/ops/cotas/movimentacoes',wait_until='domcontentloaded')
   await expect(page.get_by_label('Fundo',exact=True)).to_be_visible()
   await page.get_by_label('Fundo',exact=True).click()
   await expect(page.get_by_role('dialog').get_by_role('checkbox')).to_have_count(18)
   await expect(page.get_by_role('dialog').get_by_role('checkbox',name='Multicap_CIC',exact=True)).to_have_count(0)
   await page.keyboard.press('Escape')
   total=page.get_by_role('row').filter(has=page.get_by_role('cell',name='Total',exact=True))
   await expect(total).to_be_visible()
   valor_total=await total.text_content()
   await page.get_by_role('switch',name='Incluir encerrados',exact=True).click()
   await expect(total).to_have_text(valor_total)
   await page.get_by_label('Fundo',exact=True).click()
   await expect(page.get_by_role('dialog').get_by_role('checkbox')).to_have_count(25)
   await expect(page.get_by_role('dialog').get_by_role('checkbox',name='Multicap_CIC',exact=True)).to_have_count(1)
   await page.keyboard.press('Escape')
   await page.get_by_label('Visão Butiá',exact=True).click()
   await expect(page.get_by_role('dialog').get_by_text('Sem classificação',exact=True)).to_have_count(0)
   await page.keyboard.press('Escape')
   await page.goto('http://localhost:8080/ops/cotas/historico',wait_until='domcontentloaded')
   await expect(page.get_by_role('combobox',name='Fundo',exact=True)).to_be_visible()
   await page.get_by_role('combobox',name='Fundo',exact=True).click()
   await expect(page.get_by_role('option')).to_have_count(19)
   await page.keyboard.press('Escape')
   await page.get_by_role('switch',name='Incluir encerrados',exact=True).click()
   await page.get_by_role('combobox',name='Fundo',exact=True).click()
   await expect(page.get_by_role('option')).to_have_count(26)
   await page.keyboard.press('Escape')
   await page.goto('http://localhost:8080/ops/cotas',wait_until='domcontentloaded')
   await expect(page.get_by_role('switch',name='Incluir encerrados',exact=True)).not_to_be_checked()
   await page.get_by_role('switch',name='Incluir encerrados',exact=True).click()
   await expect(page.get_by_role('switch',name='Incluir encerrados',exact=True)).to_be_checked()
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
   print('OK: Cadastro, busca, ordenação, CNPJ, 18 ativos e 7 encerrados; filtros 18/25, totais preservados e AuM dos Multicap correto.')
  except Exception:
   print('FAILED at',page.url); print(await page.locator('body').aria_snapshot()); await page.screenshot(path=str(Path(__file__).parent / 'failure.png')); raise
  await browser.close()
asyncio.run(main())
