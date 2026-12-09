/* OL GESTOR V2.1C — piloto online, com Supabase Auth + RLS.
   Operações de ESCRITA habilitadas: clientes, serviços, agendamentos.
   Demais tabelas: leitura autorizada, SEM escrita direta e sem simular transações.
   Não serve para produção com dados reais sem auditoria e testes de segurança.
*/
(() => {
'use strict';
const root = document.getElementById('app');
const toast = document.getElementById('toast');
const STORAGE = 'ol_gestor_supabase_public_settings_v2_1b';
const COMPANY_CHOICE = 'ol_gestor_selected_company_v2_1b';
const CFG = window.OL_GESTOR_CONFIG || {};
const $ = s => document.querySelector(s);
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const money = n => Number(n||0).toLocaleString('pt-BR',{style:'currency', currency:'BRL'});
const dt = value => { if(!value) return '—'; const d=new Date(value);return isNaN(d.getTime())?'—':d.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});};
const dateOnly = value => value ? new Date(value+'T12:00:00').toLocaleDateString('pt-BR') : '—';
const localDatetime = value => { if(!value)return '';const d=new Date(value);const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;};
const roleNames = {platform:'Administrador OL Empresarial',owner:'Dono / administrador',finance:'Financeiro',staff:'Funcionário'};
const modeNav = { platform:[['Empresas','🏢','companies'],['Informações','ⓘ','about'],['Minha conta','🔐','account']], owner:[['Visão geral','▦','dashboard'],['Clientes','👥','clients'],['Serviços','🧰','services'],['Agenda','🗓️','appointments'],['Ordens de serviço','🧾','orders'],['Produtos e estoque','📦','products'],['Financeiro','💳','financial'],['Minha conta','🔐','account'],['Informações','ⓘ','about']],finance:[['Visão geral','▦','dashboard'],['Clientes','👥','clients'],['Serviços','🧰','services'],['Agenda','🗓️','appointments'],['Ordens de serviço','🧾','orders'],['Financeiro','💳','financial'],['Minha conta','🔐','account'],['Informações','ⓘ','about']],staff:[['Visão geral','▦','dashboard'],['Clientes','👥','clients'],['Serviços','🧰','services'],['Agenda','🗓️','appointments'],['Ordens de serviço','🧾','orders'],['Produtos e estoque','📦','products'],['Minha conta','🔐','account'],['Informações','ⓘ','about']] };
const state = { sdk:null, user:null, role:null, isPlatform:false, members:[], allCompanies:[], company:null, data:{}, mode:'boot', view:'dashboard', message:'', error:'', busy:false, editing:null, isRecovery:false, mobile:false, loading:false, loggingOut:false, publicConfig:null };
let bootNumber = 0, loadingNumber = 0, toastTimer, authSubscription;
let recoveryEmail = '', callbackPending = false, initializingClient = false;
const RECOVERY_MARKER='ol_gestor_recovering_v2_1c';
function recoveryMarker(id){
 try{
  if(id===undefined)return sessionStorage.getItem(RECOVERY_MARKER);
  if(id===null)sessionStorage.removeItem(RECOVERY_MARKER);else sessionStorage.setItem(RECOVERY_MARKER,id);
 }catch(_){return null;}
}
const recoveryRetry = 'Não foi possível confirmar o link. Solicite um novo e abra no mesmo navegador e aparelho em que fez o pedido.';
function callbackInfo(){
 const url=new URL(window.location.href), fragment=new URLSearchParams(url.hash.slice(1));
 const has=k=>url.searchParams.has(k)||fragment.has(k);
 return {present:['code','access_token','error','error_code'].some(has),failed:has('error')||has('error_code')};
}
function cleanCallback(){
 const url=new URL(window.location.href), fragment=new URLSearchParams(url.hash.slice(1));
 const keys=['code','error','error_code','error_description','type','access_token','refresh_token','expires_at','expires_in','token_type'];
 for(const k of keys)url.searchParams.delete(k);
 if(keys.some(k=>fragment.has(k)))url.hash='';
 try{window.history.replaceState(window.history.state,'',url.pathname+url.search+url.hash);}catch(_){}
}
function retryRecovery(){
 ++loadingNumber;
 state.isRecovery=false;state.user=null;state.role=null;state.company=null;state.data={};
 state.mode='forgot';recoveryMarker(null);cleanCallback();setMessage(recoveryRetry,true);
}
function authError(err,kind){
 const code=err?.code;
 if(['over_email_send_rate_limit','over_request_rate_limit'].includes(code)||Number(err?.status)===429)return 'Aguarde alguns minutos antes de tentar novamente.';
 if(kind==='login'&&code==='invalid_credentials')return 'E-mail ou senha inválidos. Confira os dados e tente novamente.';
 if(kind==='update'&&code==='same_password')return 'Escolha uma senha diferente da atual.';
 if(kind==='update'&&code==='weak_password')return 'O Supabase não aceitou esta senha. Escolha uma senha mais forte.';
 return {login:'Não foi possível entrar agora. Confira os dados e tente novamente.',forgot:'Não foi possível pedir a recuperação agora. Tente novamente em alguns minutos.',update:'Não foi possível atualizar a senha agora. Tente novamente.'}[kind];
}
function flash(msg){toast.textContent=msg;toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('show'),3600);}
function setMessage(msg, error=false){state.message=error?'':msg;state.error=error?msg:'';render();}
function envConfig(){let local={};try{local=JSON.parse(localStorage.getItem(STORAGE)||'{}')||{};}catch(_){}
 return {url:((CFG.publishableKey?CFG.projectUrl:(local.url||CFG.projectUrl))||'').trim(),key:(CFG.publishableKey||local.key||'').trim()};}
function validSettings(url,key){
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url))return 'Informe a URL HTTPS do projeto Supabase (*.supabase.co).';
 if(!/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(key))return 'Informe somente a Publishable Key pública (sb_publishable_...). Nunca use secret/service_role.';
 return '';
}
function brand(){return '<div class="brand"><span class="brand-symbol">OL</span><span class="brand-word">OL <span>Gestor</span></span></div>';}
function notices(){return `${state.error?`<div class="error-msg" role="alert">${esc(state.error)}</div>`:''}${state.message?`<div class="success-msg" role="status">${esc(state.message)}</div>`:''}`;}
function loginFrame(inner){root.innerHTML=`<div class="auth-page"><aside class="auth-left"><div>${brand()}<div class="eyebrow">OL Empresarial • V2.1C online</div><h1>Gestão para quem <em>faz acontecer.</em></h1><p>Clientes, serviços e agendamentos em um único ambiente de testes. Autenticação pelo Supabase e permissão vinculada à empresa.</p><div class="auth-tags"><span>Climatização</span><span>Beleza</span><span>Serviços</span><span>Comércio</span></div></div><div class="auth-footer">Ambiente piloto • Dados fictícios • Sem emissão fiscal • Sem DRE definitiva</div></aside><section class="auth-right"><div class="auth-box">${inner}</div></section></div>`;}
function loginPage(){
 const mode=state.mode;
 let content='';
 if(mode==='setup'){
  const cfg=envConfig();content=`<div class="eyebrow">Configuração inicial</div><h2>Conectar ao Supabase</h2><p>Use a URL do projeto e a chave pública. Não informe senha do banco ou chave secreta.</p>${notices()}<form data-form="setup"><label class="label">URL pública do projeto<input name="url" class="input" required value="${esc(cfg.url)}" spellcheck="false"></label><label class="label">Publishable Key (sb_publishable_...)<input name="key" class="input" required type="text" autocomplete="off" placeholder="sb_publishable_..." value="${esc(cfg.key)}" spellcheck="false"></label><button class="btn full" type="submit">Conectar banco de testes</button></form><div class="online-login-details">A Publishable Key é pública, mas deve ser usada com RLS. Não cole senhas, tokens de sessão, chave <code>service_role</code> ou <code>sb_secret_</code>.</div><div class="auth-links"><a href="./demo.html">Abrir demonstração local antiga</a></div>`;
 }else if(mode==='forgot'){
  content=`<div class="eyebrow">Segurança da conta</div><h2>Recuperar senha</h2><p>Enviaremos um link para o e-mail cadastrado. A mensagem pode levar alguns minutos. Abra o link no mesmo navegador e aparelho usados neste pedido.</p>${notices()}<form data-form="forgot"><label class="label">E-mail da conta<input class="input" required name="email" type="email" autocomplete="email" value="${esc(recoveryEmail)}"></label><button class="btn full" type="submit" ${state.busy?'disabled':''}>${state.busy?'Enviando…':'Enviar link de recuperação'}</button></form><div class="auth-links"><button data-action="go-login">Voltar ao login</button></div>`;
 }else if(mode==='recovery'){
  content=`<div class="eyebrow">Recuperação confirmada</div><h2>Defina uma nova senha</h2><p>Você entrou pelo link de recuperação. Escolha uma senha forte que ainda não tenha utilizado.</p>${notices()}<form data-form="recover"><label class="label">Nova senha<input class="input" required name="password" type="password" minlength="10" autocomplete="new-password"></label><label class="label">Confirme a nova senha<input class="input" required name="confirm" type="password" minlength="10" autocomplete="new-password"></label><button class="btn full" type="submit" ${state.busy?'disabled':''}>${state.busy?'Salvando…':'Salvar nova senha'}</button></form>`;
 }else if(mode==='boot'){
  content='<div class="eyebrow">Conectando</div><h2>Carregando o OL Gestor...</h2><p>Aguardando autenticação segura.</p>';
 }else{
  content=`<div class="eyebrow">Acesso seguro • Ambiente de testes</div><h2>Entre na sua conta</h2><p>Use o e-mail e a senha que você cadastrou em Authentication → Users no Supabase.</p>${notices()}<form data-form="login"><label class="label">E-mail<input class="input" required name="email" type="email" autocomplete="email" placeholder="seuemail@exemplo.com"></label><label class="label">Senha<input class="input" required name="password" type="password" autocomplete="current-password" placeholder="Sua senha"></label><button class="btn full" type="submit" ${state.busy?'disabled':''}>${state.busy?'Entrando...':'Entrar no OL Gestor'}</button></form><div class="auth-links"><button data-action="go-forgot">Esqueci minha senha</button><button data-action="reset-config">Configurar conexão</button><a href="./demo.html">Abrir V2 demonstrativa</a></div><div class="auth-callout">Ainda não criamos cadastro público de empresas ou funcionários. Os dois usuários configurados no painel Supabase já são suficientes para os testes.</div>`;
 }
 loginFrame(content);
}
async function connect(url,key){
 const reason=validSettings(url,key);if(reason){state.mode='setup';setMessage(reason,true);return;}
 if(!window.supabase||!window.supabase.createClient){state.mode='setup';setMessage('Biblioteca do Supabase não carregou. Confira a internet e recarregue a página.',true);return;}
 const token=++bootNumber, callback=callbackInfo();
 callbackPending=callback.present;initializingClient=true;
 ++loadingNumber;authSubscription?.unsubscribe();
 state.isRecovery=false;state.user=null;state.role=null;state.company=null;state.data={};state.editing=null;
 try{
  const s=window.supabase.createClient(url.replace(/\/$/,''),key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce'}});
  state.sdk=s;state.publicConfig={url,key};state.mode='boot';render();
  const watch=s.auth.onAuthStateChange((event,session)=>{
    // Mantenha consultas do SDK fora do callback.
    if(token!==bootNumber)return;
    if(event==='PASSWORD_RECOVERY'&&session?.user){
      if(!callbackPending&&!initializingClient)return;
      ++loadingNumber;state.isRecovery=true;state.mode='recovery';state.user=session.user;state.role=null;state.company=null;state.data={};recoveryMarker(session.user.id);clearMessages();
      setTimeout(()=>{if(token===bootNumber&&state.isRecovery)render();},0);return;
    }
    if(event==='SIGNED_OUT'){
      if(state.loggingOut||initializingClient||callbackPending)return;
      ++loadingNumber;state.user=null;state.role=null;state.company=null;state.data={};state.isRecovery=false;state.mode='login';recoveryMarker(null);
      setTimeout(()=>{if(token===bootNumber)render();},0);return;
    }
    if((event==='SIGNED_IN'||event==='USER_UPDATED')&&!state.busy&&!initializingClient&&!callbackPending){
      setTimeout(()=>{if(token===bootNumber&&!state.isRecovery&&!state.busy)void syncAuth();},0);
    }
  });
  authSubscription=watch?.data?.subscription;
  if(callback.failed){retryRecovery();return;}
  const init=callback.present&&typeof s.auth.initialize==='function'?await s.auth.initialize():null;
  if(token!==bootNumber)return;
  if(init?.error){retryRecovery();return;}
  const {data,error}=await s.auth.getSession();
  if(token!==bootNumber)return;
  if(error){if(callback.present){retryRecovery();return;}throw error;}
  if(callback.present){
    // PASSWORD_RECOVERY pode ser emitido na fila seguinte à inicialização.
    if(!state.isRecovery)await new Promise(resolve=>setTimeout(resolve,250));
    if(token!==bootNumber)return;
    if(state.isRecovery){cleanCallback();render();return;}
    retryRecovery();return;
  }
  if(state.isRecovery){cleanCallback();render();return;}
  const markedUser=recoveryMarker();
  if(markedUser&&markedUser===data?.session?.user?.id){
   state.isRecovery=true;state.user=data.session.user;state.mode='recovery';render();return;
  }
  if(markedUser){retryRecovery();return;}
  if(data?.session)await syncAuth();else {state.mode='login';state.user=null;render();}
 }catch(err){
  if(token!==bootNumber)return;
  if(callback.present)retryRecovery();else {state.mode='setup';setMessage('Não foi possível iniciar a conexão. Confira a configuração e tente novamente.',true);}
 }finally{
  if(token===bootNumber){initializingClient=false;callbackPending=false;}
 }
}
function messageError(err){const val=String(err?.message||err||'Erro desconhecido');return val.length>220?val.slice(0,220)+'…':val;}
async function syncAuth(){
 const ref=++loadingNumber;const s=state.sdk;if(!s||state.isRecovery)return;
 state.mode='boot';render();
 try{
  const {data:userRes,error:uErr}=await s.auth.getUser();if(uErr||!userRes.user)throw uErr||new Error('Sessão expirada');
  const user=userRes.user;
  const [p,m]=await Promise.all([
    s.from('ol_platform_admins').select('user_id').eq('user_id',user.id).maybeSingle(),
    s.from('ol_memberships').select('company_id,user_id,role,is_active').eq('user_id',user.id).eq('is_active',true)
  ]);
  if(p.error)throw p.error;if(m.error)throw m.error;
  let companies=[];
  if(p.data){const c=await s.from('ol_companies').select('id,name,business_size,segment,is_active,created_at').order('created_at',{ascending:false});if(c.error)throw c.error;companies=c.data||[];}
  else if((m.data||[]).length){const c=await s.from('ol_companies').select('id,name,business_size,segment,is_active').in('id',m.data.map(x=>x.company_id));if(c.error)throw c.error;companies=c.data||[];}
  if(ref!==loadingNumber)return;
  state.user=user;state.isPlatform=!!p.data;state.members=(m.data||[]).filter(x=>x.is_active);state.allCompanies=companies;
  if(state.isPlatform){state.role='platform';state.company=null;state.data={};state.view='companies';state.mode='ready';render();return;}
  let companyId=sessionStorage.getItem(COMPANY_CHOICE);
  let member=state.members.find(x=>x.company_id===companyId&&companies.some(c=>c.id===companyId&&c.is_active))||state.members.find(x=>companies.some(c=>c.id===x.company_id&&c.is_active));
  if(!member){state.role=null;state.company=null;state.mode='no-access';render();return;}
  state.role=member.role;state.company=companies.find(c=>c.id===member.company_id);
  sessionStorage.setItem(COMPANY_CHOICE,member.company_id);
  if(!modeNav[state.role])throw new Error('Perfil desconhecido ou não autorizado.');
  if(!modeNav[state.role].some(x=>x[2]===state.view))state.view='dashboard';
  await refreshData(ref);
  if(ref!==loadingNumber)return;
  state.mode='ready';render();
 }catch(err){if(ref!==loadingNumber)return;state.mode='login';state.role=null;state.company=null;state.error='Não foi possível carregar o perfil: '+messageError(err);render();}
}
async function refreshData(ref=null){
 if(!state.company)return;
 const s=state.sdk, companyId=state.company.id;
 const specs=[['clients','ol_clients','created_at'],['services','ol_services','created_at'],['appointments','ol_appointments','scheduled_at'],['orders','ol_service_orders','created_at'],['products','ol_products','created_at'],['sales','ol_sales','sold_at']];
 if(state.role==='owner'||state.role==='finance')specs.push(['financial','ol_financial_entries','competence_date']);
 const rows=await Promise.all(specs.map(async ([key,table,sort])=>{const res=await s.from(table).select('*').eq('company_id',companyId).order(sort,{ascending:false}).limit(300);if(res.error)throw new Error(`${table}: ${res.error.message}`);return [key,res.data||[]];}));
 if(ref!==null&&ref!==loadingNumber)return;
 state.data=Object.fromEntries(rows);
}
function authorized(name){return state.role==='platform' ? name==='companies'||name==='account'||name==='about' : !!modeNav[state.role]?.some(x=>x[2]===name);}
function canEdit(kind){if(kind==='client'||kind==='appointment')return state.role==='owner'||state.role==='staff';if(kind==='service')return state.role==='owner';return false;}
function navItems(){return modeNav[state.role]||[];}
function drawSidebar(){return `<aside class="sidebar" id="sidebar" data-open="${state.mobile?'yes':'no'}">${brand()}<div class="org-mini"><b>${esc(state.company?.name||'OL Empresarial')}</b><small>${esc(roleNames[state.role]||'Sem perfil')}</small></div><nav class="nav-list" aria-label="Módulos">${navItems().map(([title,icon,key])=>`<button class="nav-item ${key===state.view?'active':''}" type="button" data-nav="${key}"><span class="ni" aria-hidden="true">${icon}</span><span>${esc(title)}</span></button>`).join('')}</nav><div class="sidenav-footer"><small>V2.1C • Piloto online</small><button data-action="logout">Sair da conta ↗</button><a style="color:#9bc8b9;font-size:11px" href="./demo.html">V2 demonstrativa offline</a></div></aside>`;}
function renderApp(){
 const title=navItems().find(x=>x[2]===state.view)?.[0]||'OL Gestor';
 root.innerHTML=`<div class="app-shell">${drawSidebar()}<main class="main"><header class="header"><div><button class="btn ghost sm mobile-menu" data-action="toggle-menu">☰ Menu</button><div class="eyebrow">${esc(state.company?.name||'OL Empresarial')} • online</div><h1>${esc(title)}</h1></div><div class="header-right"><span class="top-status">● Supabase conectado</span><div class="account"><span class="avatar">${esc(state.user?.email?.slice(0,1)?.toUpperCase()||'U')}</span><div><b class="small">${esc(roleNames[state.role])}</b><span class="muted user-tag">${esc(state.user?.email||'')}</span></div></div></div></header>${notices()}${state.company&&state.members.length>1?`<div class="panel" style="margin-bottom:15px"><label class="label">Empresa ativa<select class="select" data-choice="company">${state.members.filter(m=>state.allCompanies.some(c=>c.id===m.company_id&&c.is_active)).map(m=>`<option value="${m.company_id}" ${m.company_id===state.company.id?'selected':''}>${esc(state.allCompanies.find(c=>c.id===m.company_id)?.name||m.company_id)} — ${esc(roleNames[m.role])}</option>`).join('')}</select></label></div>`:''}${content()}<p class="online-hint" style="margin-top:25px">Ambiente piloto, com dados fictícios. Ainda não é um ERP pronto para operar com clientes reais, emitir notas ou fechar a DRE.</p></main></div>`;
}
function table(head,rows){return rows.length?`<div class="online-table-list"><table class="data-table"><thead><tr>${head.map(v=>`<th>${esc(v)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`:'<div class="empty"><span class="emoji">📭</span><b>Nenhum registro encontrado</b><p>Esse ambiente ainda não possui dados nessa categoria.</p></div>';}
function pill(value){return `<span class="pill ${value==='Concluído'||value==='Concluída'||value==='paid'?'green':value==='Cancelado'||value==='Cancelada'?'red':'yellow'}">${esc(value||'—')}</span>`;}
function count(key){return state.data[key]?.length||0;}
function dashboard(){return `<div class="hero"><div class="hero-content"><div class="eyebrow">OL Gestor • operação conectada</div><h2>Seu negócio em um único lugar</h2><p>Este piloto usa autenticação real e grava clientes, serviços e agendamentos no PostgreSQL. As demais operações continuam bloqueadas para alterações, aguardando transações seguras.</p><button class="btn" data-nav="clients">Começar pelos clientes</button></div></div><div class="stat-grid">${[['Clientes','clients','👥'],['Serviços','services','🧰'],['Agendamentos','appointments','🗓️'],['OS cadastradas','orders','🧾']].map(([title,key,ico])=>`<div class="stat"><div class="stat-top"><span class="muted">${title}</span><span class="stat-icon">${ico}</span></div><div class="value">${count(key)}</div><div class="extra">Registros visíveis nesta empresa (limite de 300 por tabela)</div></div>`).join('')}</div><div class="grid-two"><div class="panel"><div class="panel-head"><h2>Próximos agendamentos</h2><button class="link-button" data-nav="appointments">Ver agenda</button></div>${(state.data.appointments||[]).slice().filter(a=>new Date(a.scheduled_at)>=new Date()&&a.status!=='Cancelado').sort((a,b)=>new Date(a.scheduled_at)-new Date(b.scheduled_at)).slice(0,5).map(a=>`<div class="feed-row"><span class="feed-ico">🗓️</span><div class="feed-main"><b>${esc(byId('clients',a.client_id)?.name||'Cliente')}</b><p>${esc(byId('services',a.service_id)?.name||'Serviço')} · ${esc(a.staff_name||'Sem responsável')}</p></div><div class="right small">${dt(a.scheduled_at)}</div></div>`).join('')||'<p class="muted">Sem próximos agendamentos.</p>'}</div><div class="panel"><h2>Regras de acesso</h2><div class="step"><span class="stepnum">✓</span><div><b>Login real</b><p>O Supabase identifica o usuário por e-mail e senha.</p></div></div><div class="step"><span class="stepnum">✓</span><div><b>Vínculo com a empresa</b><p>Os registros operacionais exigem vínculo ativo e passam pelas políticas RLS.</p></div></div><div class="step"><span class="stepnum">!</span><div><b>Transações em evolução</b><p>Venda, estoque, ordem de serviço e financeiro estão apenas para consulta.</p></div></div></div></div>`;}
function byId(type,id){return (state.data[type]||[]).find(x=>x.id===id);}
function listClients(){const rows=(state.data.clients||[]).map(c=>`<tr><td><b>${esc(c.name)}</b><span class="muted">${esc(c.notes||'')}</span></td><td>${esc(c.phone||'—')}</td><td>${dateOnly(String(c.created_at).slice(0,10))}</td><td>${canEdit('client')?`<button class="btn sm light" data-edit="client" data-id="${esc(c.id)}">Editar</button>`:'<span class="muted">Leitura</span>'}</td></tr>`);
 return `<div class="toolbar"><span class="muted">Clientes cadastrados no banco de testes</span><span class="spacer"></span>${canEdit('client')?'<button class="btn" data-edit="client">＋ Novo cliente</button>':''}</div>${editForm('client')}<div class="panel">${table(['Cliente','Telefone','Cadastro','Ação'],rows)}</div>`;}
function listServices(){const rows=(state.data.services||[]).map(c=>`<tr><td><b>${esc(c.name)}</b></td><td>${money(c.price)}</td><td>${money(c.estimated_cost)}</td><td>${esc(c.duration_minutes)} min</td><td>${pill(c.is_active?'Ativo':'Inativo')}</td><td>${canEdit('service')?`<button class="btn sm light" data-edit="service" data-id="${esc(c.id)}">Editar</button>`:'<span class="muted">Leitura</span>'}</td></tr>`);
 return `<div class="toolbar"><span class="muted">Catálogo de serviços da empresa</span><span class="spacer"></span>${canEdit('service')?'<button class="btn" data-edit="service">＋ Novo serviço</button>':''}</div>${editForm('service')}<div class="panel">${table(['Serviço','Preço','Custo estimado','Duração','Situação','Ação'],rows)}</div>`;}
function listAppointments(){const rows=(state.data.appointments||[]).map(a=>`<tr><td><b>${dt(a.scheduled_at)}</b></td><td>${esc(byId('clients',a.client_id)?.name||'—')}</td><td>${esc(byId('services',a.service_id)?.name||'—')}</td><td>${esc(a.staff_name||'—')}</td><td>${pill(a.status)}</td><td>${canEdit('appointment')?`<button class="btn sm light" data-edit="appointment" data-id="${esc(a.id)}">Editar</button>`:'<span class="muted">Leitura</span>'}</td></tr>`);
 return `<div class="toolbar"><span class="muted">Agendamentos no banco online</span><span class="spacer"></span>${canEdit('appointment')?'<button class="btn" data-edit="appointment">＋ Novo agendamento</button>':''}</div>${editForm('appointment')}<div class="panel">${table(['Quando','Cliente','Serviço','Responsável','Status','Ação'],rows)}</div><div class="help-block section">Ainda não existe bloqueio de choque de horários nem geração automática de OS a partir do agendamento.</div>`;}
function listOrders(){const rows=(state.data.orders||[]).map(o=>`<tr><td><code>${esc(String(o.id).slice(0,8))}</code></td><td>${esc(byId('clients',o.client_id)?.name||'—')}</td><td>${esc(byId('services',o.service_id)?.name||'—')}</td><td>${pill(o.status)}</td><td>${money(o.agreed_price)}</td></tr>`);
 return `<div class="notice">Somente consulta: cadastrar, concluir ou cancelar OS exigirá uma função transacional no servidor para evitar receitas/estoque inconsistentes.</div><div class="panel">${table(['OS','Cliente','Serviço','Status','Valor acordado'],rows)}</div>`;}
function listProducts(){const rows=(state.data.products||[]).map(p=>`<tr><td><b>${esc(p.name)}</b></td><td>${money(p.price)}</td><td>${money(p.unit_cost)}</td><td>${esc(p.quantity)}</td><td>${esc(p.minimum_quantity)}</td></tr>`);
 return `<div class="notice">Somente consulta: alterações de estoque, vendas e compras precisam de operações atômicas e registro de auditoria.</div><div class="panel">${table(['Produto','Preço','Custo','Quantidade','Mínimo'],rows)}</div>`;}
function listFinancial(){const rows=(state.data.financial||[]).map(f=>`<tr><td>${dateOnly(f.competence_date)}</td><td><b>${esc(f.description)}</b><span class="muted">${esc(f.category)}</span></td><td>${esc(f.entry_type==='income'?'Receita':'Despesa')}</td><td>${money(f.amount)}</td><td>${pill(f.status)}</td></tr>`);
 return `<div class="notice">Somente consulta. O financeiro ainda não permite registrar pagamentos, receitas ou editar lançamentos. A DRE completa será definida com a planilha da sócia.</div><div class="panel">${table(['Competência','Descrição / categoria','Tipo','Valor','Status'],rows)}</div>`;}
function listCompanies(){const rows=state.allCompanies.map(c=>`<tr><td><b>${esc(c.name)}</b></td><td>${esc(c.business_size)}</td><td>${esc(c.segment)}</td><td>${pill(c.is_active?'Ativa':'Suspensa')}</td><td><code>${esc(c.id.slice(0,8))}…</code></td></tr>`);
 return `<div class="hero"><div class="hero-content"><div class="eyebrow">Administração • OL Empresarial</div><h2>Empresas cadastradas no Supabase</h2><p>Você visualiza apenas dados cadastrais das empresas. O perfil da plataforma não ganha acesso automático ao financeiro, serviços ou clientes delas.</p></div></div><div class="stat-grid"><div class="stat"><div class="stat-top"><span class="muted">Total de empresas</span><span class="stat-icon">🏢</span></div><div class="value">${state.allCompanies.length}</div><div class="extra">Metadados, sem dados operacionais</div></div></div><div class="panel">${table(['Empresa','Porte','Segmento','Situação','Identificador'],rows)}</div><div class="help-block section">Novas empresas, mudanças de papel e convites de usuários continuam pelo painel seguro/SQL Editor até termos um backend de administração.</div>`;}
function myAccount(){return `<div class="panel online-narrow"><div class="eyebrow">Conta autenticada</div><h2>Credenciais e segurança</h2><p class="online-hint">Sua conta está vinculada ao Supabase Auth e as permissões são consultadas no banco.</p><div class="role-box"><b>${esc(state.user?.email||'—')}</b><p>UID: <code>${esc(state.user?.id||'—')}</code></p><p>Perfil: ${esc(roleNames[state.role]||'—')}</p></div><h3 style="margin-top:25px">Alterar senha</h3><form data-form="change-password" class="col"><label class="label">Nova senha<input class="input" type="password" name="password" minlength="10" required autocomplete="new-password"></label><label class="label">Confirmar nova senha<input class="input" type="password" name="confirm" minlength="10" required autocomplete="new-password"></label><button class="btn" type="submit">Atualizar senha</button></form><div class="online-login-details">Para contas que perderam a senha, utilize “Esqueci minha senha” na tela de acesso. O Supabase pode exigir reautenticação conforme suas configurações de segurança.</div></div>`;}
function about(){return `<div class="panel online-narrow"><div class="eyebrow">Escopo desta entrega</div><h2>V2.1C — Login e cadastros online</h2><p class="online-hint">Construímos esta etapa sobre as tabelas existentes e as políticas RLS já implantadas. É uma integração incremental, não a migração final de todo o ERP.</p><div class="step"><span class="stepnum">✓</span><div><b>Autenticação real</b><p>E-mail e senha, recuperação e alteração de senha.</p></div></div><div class="step"><span class="stepnum">✓</span><div><b>Empresas e perfis</b><p>Administrador da OL, dono, financeiro e funcionário, com vínculos no banco.</p></div></div><div class="step"><span class="stepnum">✓</span><div><b>Cadastros online</b><p>Clientes, catálogo de serviços e agendamentos, com escrita limitada por papel.</p></div></div><div class="step"><span class="stepnum">!</span><div><b>Futuras etapas</b><p>Transações de OS, estoque, financeiro, convites e DRE; testes de segurança e disponibilização comercial.</p></div></div><p><a href="./demo.html">Abrir a versão V2 demonstrativa local</a> — ela ainda contém os fluxos simulados de venda e financeiro e não envia dados ao Supabase.</p></div>`;}
function editForm(kind){if(state.editing?.kind!==kind||!canEdit(kind))return '';
 const data=state.editing?.id?byId(kind==='appointment'?'appointments':kind==='service'?'services':'clients',state.editing.id):null;
 const fields={
  client:()=>`<label class="label">Nome do cliente<input class="input" required maxlength="160" name="name" value="${esc(data?.name||'')}"></label><label class="label">Telefone<input class="input" maxlength="40" name="phone" value="${esc(data?.phone||'')}"></label><label class="label full">Observações<textarea class="textarea" name="notes" maxlength="1200">${esc(data?.notes||'')}</textarea></label>`,
  service:()=>`<label class="label">Nome do serviço<input class="input" required maxlength="160" name="name" value="${esc(data?.name||'')}"></label><label class="label">Preço (R$)<input class="input" required min="0" step="0.01" name="price" type="number" value="${esc(data?.price??0)}"></label><label class="label">Custo estimado (R$)<input class="input" required min="0" step="0.01" name="estimated_cost" type="number" value="${esc(data?.estimated_cost??0)}"></label><label class="label">Duração prevista (min)<input class="input" required min="1" max="1440" step="1" name="duration_minutes" type="number" value="${esc(data?.duration_minutes??30)}"></label><label class="label full">Ativo?<select class="select" name="is_active"><option value="true" ${data?.is_active!==false?'selected':''}>Sim</option><option value="false" ${data?.is_active===false?'selected':''}>Não</option></select></label>`,
  appointment:()=>`<label class="label">Cliente<select class="select" required name="client_id"><option value="">Selecione</option>${(state.data.clients||[]).map(c=>`<option value="${esc(c.id)}" ${c.id===data?.client_id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label><label class="label">Serviço<select class="select" required name="service_id"><option value="">Selecione</option>${(state.data.services||[]).filter(s=>s.is_active||s.id===data?.service_id).map(s=>`<option value="${esc(s.id)}" ${s.id===data?.service_id?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label><label class="label">Data e hora<input class="input" type="datetime-local" required name="scheduled_at" value="${esc(localDatetime(data?.scheduled_at||new Date(Date.now()+86400000)))}"></label><label class="label">Responsável<input class="input" maxlength="120" name="staff_name" value="${esc(data?.staff_name||'')}"></label><label class="label">Status<select class="select" name="status">${['Agendado','Confirmado','Concluído','Cancelado'].map(s=>`<option value="${s}" ${data?.status===s?'selected':''}>${s}</option>`).join('')}</select></label><label class="label full">Observações<textarea class="textarea" name="notes" maxlength="1200">${esc(data?.notes||'')}</textarea></label>`
 };
 return `<div class="panel form-panel"><div class="panel-head"><h2>${data?'Editar':'Novo'} ${kind==='client'?'cliente':kind==='service'?'serviço':'agendamento'}</h2><button type="button" class="btn sm ghost" data-action="cancel-edit">Cancelar</button></div><form data-form="save-${kind}" data-id="${esc(data?.id||'')}"><div class="form-grid">${fields[kind]()}</div><div class="form-actions"><button type="submit" class="btn" ${state.busy?'disabled':''}>${state.busy?'Salvando...':'Salvar no Supabase'}</button></div></form></div>`;
}
function content(){switch(state.view){case 'companies':return listCompanies();case 'dashboard':return dashboard();case 'clients':return listClients();case 'services':return listServices();case 'appointments':return listAppointments();case 'orders':return listOrders();case 'products':return listProducts();case 'financial':return listFinancial();case 'account':return myAccount();case 'about':return about();default:return about();}}
function noAccess(){loginFrame(`<div class="eyebrow">Acesso pendente</div><h2>Conta sem empresa ativa</h2><p>Sua autenticação foi confirmada, mas não encontramos um vínculo ativo em <code>ol_memberships</code> nem um registro de administrador da OL.</p>${notices()}<div class="auth-callout">Vincule o UID da conta a uma empresa pelo SQL Editor, como fizemos com a Climatização Teste.</div><div class="auth-links"><button data-action="reload-profile">Verificar novamente</button><button data-action="logout">Sair da conta</button></div>`);}
function render(){if(state.mode==='ready'){if(!state.role){noAccess();return;}renderApp();}else if(state.mode==='no-access')noAccess();else loginPage();}
function clearMessages(){state.error='';state.message='';}
async function loginSubmit(fd){
 const email=String(fd.get('email')||'').trim(),password=String(fd.get('password')||'');
 if(!state.sdk||state.isRecovery)return;
 state.busy=true;clearMessages();render();
 try{
  const {error}=await state.sdk.auth.signInWithPassword({email,password});
  if(error)throw error;
  await syncAuth();
 }catch(err){state.mode='login';state.error=authError(err,'login');}
 finally{state.busy=false;render();}
}
async function forgotSubmit(fd){
 const email=String(fd.get('email')||'').trim();
 if(!state.sdk||state.isRecovery||!email)return;
 const u=new URL(window.location.href);
 if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname))){
  setMessage('Abra o OL Gestor no endereço HTTPS publicado para pedir a recuperação.',true);return;
 }
 recoveryEmail=email;state.busy=true;clearMessages();render();
 try{
  const {error}=await state.sdk.auth.resetPasswordForEmail(email,{redirectTo:u.origin+u.pathname});
  if(error&&error.code!=='user_not_found')throw error;
  state.message='Se o e-mail estiver cadastrado, você receberá um link. Abra-o neste mesmo navegador e aparelho. Confira também o spam.';recoveryEmail='';
 }catch(err){state.error=authError(err,'forgot');}
 finally{state.busy=false;render();}
}
async function changePassword(fd,fromRecovery){
 if(!state.sdk||(fromRecovery?(!state.isRecovery||state.mode!=='recovery'||!state.user):(state.mode!=='ready'||state.isRecovery||!state.user)))return;
 const p=String(fd.get('password')||''),confirm=String(fd.get('confirm')||'');
 if(p!==confirm){setMessage('As senhas não coincidem.',true);return;}
 if(p.length<10){setMessage('Use uma senha com pelo menos 10 caracteres.',true);return;}
 state.busy=true;clearMessages();render();
 try{
  const {error}=await state.sdk.auth.updateUser({password:p});if(error)throw error;
  if(fromRecovery){
   state.isRecovery=false;recoveryMarker(null);cleanCallback();clearMessages();flash('Senha atualizada.');await syncAuth();
  }else state.message='Senha atualizada com sucesso.';
 }catch(err){
  if(fromRecovery&&['session_not_found','session_expired','otp_expired','flow_state_expired','flow_state_not_found'].includes(err?.code))retryRecovery();
  else state.error=authError(err,'update');
 }finally{state.busy=false;render();}
}
const from=(fd,name)=>String(fd.get(name)||'').trim();
async function saveRecord(kind,form){
 if(!canEdit(kind)||!state.company){setMessage('Você não tem permissão para esta ação.',true);return;}
 const fd=new FormData(form),id=form.dataset.id||null, company_id=state.company.id;let payload={},table='';
 if(kind==='client'){
  table='ol_clients';payload={name:from(fd,'name'),phone:from(fd,'phone')||null,notes:from(fd,'notes')||null};if(!payload.name)throw new Error('Informe o nome do cliente.');
 }else if(kind==='service'){
  table='ol_services';payload={name:from(fd,'name'),price:Number(fd.get('price')),estimated_cost:Number(fd.get('estimated_cost')),duration_minutes:Number(fd.get('duration_minutes')),is_active:from(fd,'is_active')==='true'};
  if(!payload.name||![payload.price,payload.estimated_cost,payload.duration_minutes].every(Number.isFinite)||payload.price<0||payload.estimated_cost<0||!Number.isInteger(payload.duration_minutes)||payload.duration_minutes<1||payload.duration_minutes>1440)throw new Error('Confira preços e duração do serviço.');
 }else if(kind==='appointment'){
  table='ol_appointments';const client_id=from(fd,'client_id'),service_id=from(fd,'service_id');if(!byId('clients',client_id)||!byId('services',service_id))throw new Error('Selecione cliente e serviço cadastrados nesta empresa.');
  const when=from(fd,'scheduled_at'),date=new Date(when);if(!when||!Number.isFinite(date.getTime()))throw new Error('Informe data e horário válidos.');
  const status=from(fd,'status');if(!['Agendado','Confirmado','Concluído','Cancelado'].includes(status))throw new Error('Status inválido.');
  payload={client_id,service_id,scheduled_at:date.toISOString(),staff_name:from(fd,'staff_name')||null,status,notes:from(fd,'notes')||null};
 }
 state.busy=true;try{
  const query=id?state.sdk.from(table).update(payload).eq('id',id).eq('company_id',company_id).select('id'):state.sdk.from(table).insert({...payload,company_id}).select('id');
  const {data,error}=await query;if(error)throw error;if(!data?.length)throw new Error('O servidor não autorizou essa alteração.');
  state.editing=null;await refreshData();clearMessages();flash('Registro salvo no banco online.');render();
 }catch(err){state.error=messageError(err);render();}finally{state.busy=false;}
}
async function submitForm(e){const form=e.target.closest('form[data-form]');if(!form)return;e.preventDefault();if(state.busy)return;const action=form.dataset.form;const fd=new FormData(form);
 try{
  if(action==='setup'){
   const url=from(fd,'url').replace(/\/$/,''),key=from(fd,'key');const msg=validSettings(url,key);if(msg){setMessage(msg,true);return;}
   localStorage.setItem(STORAGE,JSON.stringify({url,key}));clearMessages();await connect(url,key);
  }else if(action==='login')await loginSubmit(fd);
  else if(action==='forgot')await forgotSubmit(fd);
  else if(action==='recover')await changePassword(fd,true);
  else if(action==='change-password')await changePassword(fd,false);
  else if(action.startsWith('save-'))await saveRecord(action.slice(5),form);
 }catch(err){setMessage(messageError(err),true);}
}
async function click(e){
 const nav=e.target.closest('[data-nav]');if(nav){const name=nav.dataset.nav;if(!authorized(name)){flash('Área indisponível para este perfil.');return;}state.view=name;state.editing=null;state.mobile=false;clearMessages();render();window.scrollTo(0,0);return;}
 const edit=e.target.closest('[data-edit]');if(edit){const kind=edit.dataset.edit;if(!canEdit(kind)){flash('Sem permissão.');return;}state.editing={kind,id:edit.dataset.id||null};clearMessages();render();window.scrollTo({top:0,behavior:'smooth'});return;}
 const act=e.target.closest('[data-action]');if(!act||state.busy)return;
 switch(act.dataset.action){
 case 'go-forgot':recoveryEmail='';state.mode='forgot';clearMessages();render();break;
 case 'go-login':recoveryEmail='';state.mode='login';clearMessages();render();break;
 case 'reset-config':state.mode='setup';clearMessages();render();break;
 case 'cancel-edit':state.editing=null;clearMessages();render();break;
 case 'toggle-menu':state.mobile=!state.mobile;render();break;
 case 'reload-profile':await syncAuth();break;
 case 'logout':{state.loggingOut=true;state.mode='boot';render();if(state.sdk){const {error}=await state.sdk.auth.signOut();if(error){state.loggingOut=false;flash('Não foi possível encerrar a sessão: '+messageError(error));await syncAuth();return;}}state.loggingOut=false;state.mode='login';state.user=null;state.isRecovery=false;state.company=null;state.role=null;render();break;}
 }
}
async function selectCompany(e){const chosen=e.target.value;const mem=state.members.find(m=>m.company_id===chosen&&state.allCompanies.some(c=>c.id===chosen&&c.is_active));if(!mem)return;sessionStorage.setItem(COMPANY_CHOICE,chosen);state.editing=null;await syncAuth();}
async function start(){
 document.addEventListener('submit',e=>{void submitForm(e)});
 document.addEventListener('click',e=>{void click(e)});
 document.addEventListener('change',e=>{if(e.target.matches('[data-choice="company"]'))void selectCompany(e)});
 const cfg=envConfig();if(validSettings(cfg.url,cfg.key)){state.mode='setup';render();return;}await connect(cfg.url,cfg.key);
}
void start();
})();
