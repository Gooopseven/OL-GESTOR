"""Testes de interface com mock. NÃO verificam integração real nem RLS do Supabase."""
from playwright.sync_api import sync_playwright
from pathlib import Path
BASE=Path(__file__).resolve().parent
mock=r'''
window.supabase={createClient:(url,key)=>{
  let current=null, cb=null;
  const owner={id:'ba4d5150-f814-4ddd-bc26-ddd6b4b1fc79',email:'dono@teste.com'};
  const platform={id:'5ff7d236-1609-4c87-ab03-8a29a2e2afb5',email:'ol@teste.com'};
  const co='3484f3ff-328b-42bb-8761-8e22270453e0';
  const tables={ol_platform_admins:[{user_id:platform.id}],ol_memberships:[{company_id:co,user_id:owner.id,role:'owner',is_active:true}],ol_companies:[{id:co,name:'Climatização Teste',business_size:'ME',segment:'ar_condicionado',is_active:true}],ol_clients:[],ol_services:[],ol_appointments:[],ol_service_orders:[],ol_products:[],ol_sales:[],ol_financial_entries:[]};
  window.__mockTables=tables;
  function query(table){let filters=[],selectFields='*',pendingType='read',pendingObj=null,sort=null;
    const q={
    select(f){selectFields=f;return q},
    eq(field,val){filters.push(x=>x[field]===val);return q},
    in(field,vals){filters.push(x=>vals.includes(x[field]));return q},
    order(field,o){sort=[field,o];return q},limit(){return q},
    maybeSingle(){return Promise.resolve({data:(tables[table]||[]).filter(x=>filters.every(f=>f(x)))[0]||null,error:null})},
    insert(obj){pendingType='insert';pendingObj=obj;return q},
    update(obj){pendingType='update';pendingObj=obj;return q},
    then(resolve,reject){
      let data=(tables[table]||[]).filter(x=>filters.every(f=>f(x)));
      if(pendingType==='insert'){let r={...pendingObj,id:'c'+Math.random().toString(36).slice(2),created_at:new Date().toISOString()};tables[table].push(r);data=[r];}
      if(pendingType==='update'){for(let r of data)Object.assign(r,pendingObj);}
      if(sort&&sort[1]?.ascending===false)data=data.slice().reverse();
      if(selectFields==='id')data=data.map(x=>({id:x.id}));
      return Promise.resolve({data,error:null}).then(resolve,reject);
    }
   };return q;}
  return {auth:{onAuthStateChange:(f)=>{cb=f;return {data:{subscription:{unsubscribe(){}}}}},getSession:async()=>({data:{session:current?{user:current}:null},error:null}),getUser:async()=>({data:{user:current},error:null}),
  signInWithPassword:async ({email,password})=>{if(!password)return {error:new Error('Senha vazia')};current=email.includes('ol@')?platform:owner;if(cb)cb('SIGNED_IN',{user:current});return {error:null}},
  resetPasswordForEmail:async ()=>({error:null}),updateUser:async ()=>({error:null}),signOut:async()=>{current=null;if(cb)cb('SIGNED_OUT',null);return {error:null}}},from:query};
}};
'''
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox'])
  for viewport in [{'width':1365,'height':850},{'width':390,'height':844}]:
   page=browser.new_page(viewport=viewport)
   errors=[]
   page.on('pageerror',lambda error:errors.append(str(error)))
   html=(BASE/'index.html').read_text()
   import re
   html=re.sub(r'<script[^>]*>.*?</script>','',html,flags=re.S)
   html=re.sub(r'<link[^>]*>', '', html)
   page.set_content(html,wait_until='domcontentloaded')
   page.add_style_tag(content=(BASE/'styles.css').read_text())
   page.add_style_tag(content=(BASE/'online.css').read_text())
   page.evaluate("""() => {
      const l = new Map(), s = new Map();
      Object.defineProperty(window,'localStorage',{value:{getItem:k=>l.get(k)||null,setItem:(k,v)=>l.set(k,v),removeItem:k=>l.delete(k)}});
      Object.defineProperty(window,'sessionStorage',{value:{getItem:k=>s.get(k)||null,setItem:(k,v)=>s.set(k,v),removeItem:k=>s.delete(k)}});
   }""")
   page.add_script_tag(content="window.OL_GESTOR_CONFIG={projectUrl:'https://ijcujgmpezrzjqygsvnr.supabase.co',publishableKey:'sb_publishable_abcdefghijklmnopqrstuvwxyz123456'};")
   page.add_script_tag(content=mock)
   page.add_script_tag(content=(BASE/'online.js').read_text())
   page.get_by_text('Entre na sua conta').wait_for(timeout=8000)
   page.screenshot(path=str(BASE/('preview_login_mobile.png' if viewport['width']<500 else 'preview_login_desktop.png')),full_page=True)
   page.locator('input[name=email]').fill('dono@teste.com')
   page.locator('input[name=password]').fill('MINHASENHATESTESegura')
   page.get_by_role('button',name='Entrar no OL Gestor').click()
   page.get_by_text('Climatização Teste').first.wait_for(timeout=9000)
   page.screenshot(path=str(BASE/('preview_dashboard_mobile.png' if viewport['width']<500 else 'preview_dashboard_desktop.png')),full_page=True)
   if viewport['width']>500:
    page.get_by_role('button',name='Clientes',exact=True).click()
    page.get_by_role('button',name='＋ Novo cliente').click()
    page.locator('input[name=name]').fill('Cliente Exemplo')
    page.get_by_role('button',name='Salvar no Supabase').click()
    page.get_by_text('Cliente Exemplo').wait_for(timeout=9000)
    page.get_by_role('button',name='Serviços',exact=True).click()
    page.get_by_role('button',name='＋ Novo serviço').click()
    page.locator('input[name=name]').fill('Limpeza de ar-condicionado')
    page.locator('input[name=price]').fill('180')
    page.get_by_role('button',name='Salvar no Supabase').click()
    page.get_by_text('Limpeza de ar-condicionado').first.wait_for(timeout=9000)
    page.get_by_role('button',name='Agenda',exact=True).click()
    page.get_by_role('button',name='＋ Novo agendamento').click()
    page.locator('select[name=client_id]').select_option(label='Cliente Exemplo')
    page.locator('select[name=service_id]').select_option(label='Limpeza de ar-condicionado')
    page.get_by_role('button',name='Salvar no Supabase').click()
    page.get_by_text('Cliente Exemplo').first.wait_for(timeout=9000)
    # Verifica perfil do administrador da plataforma no mesmo navegador
    page.get_by_role('button', name='Sair da conta').click()
    page.get_by_text('Entre na sua conta').wait_for(timeout=9000)
    page.locator('input[name=email]').fill('ol@teste.com')
    page.locator('input[name=password]').fill('SENHAPLATAFORMATESTE')
    page.get_by_role('button',name='Entrar no OL Gestor').click()
    page.get_by_text('Empresas cadastradas no Supabase').wait_for(timeout=9000)
    # Perfil staff: sem financeiro nem edição de catálogo
    page.get_by_role('button',name='Sair da conta').click()
    page.get_by_text('Entre na sua conta').wait_for(timeout=9000)
    page.evaluate("window.__mockTables.ol_memberships[0].role='staff'")
    page.locator('input[name=email]').fill('dono@teste.com')
    page.locator('input[name=password]').fill('SENHASTAFFTESTE')
    page.get_by_role('button',name='Entrar no OL Gestor').click()
    page.get_by_text('Climatização Teste').first.wait_for(timeout=9000)
    assert page.get_by_role('button',name='Financeiro',exact=True).count()==0
    page.get_by_role('button',name='Serviços',exact=True).click()
    assert page.get_by_role('button',name='＋ Novo serviço').count()==0
   print('PASS',viewport,'errors:',errors)
   page.close()
  browser.close()
finally:
 pass
