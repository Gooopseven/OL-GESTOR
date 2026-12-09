// Node 18+. Simula apenas o SDK e a camada de eventos; não usa Supabase nem envia e-mail.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'online.js'),'utf8');
const delay=(ms=15)=>new Promise(resolve=>setTimeout(resolve,ms));
const user={id:'usuario-testes',email:'teste@example.test'};
const cache=()=>new Map();
function setup({path='/app/index.html',preexisting=false,recovery=false,initError=null,storage=cache()}={}){
 const root={innerHTML:''};
 const toast={textContent:'',classList:{add(){},remove(){}}};
 const wrap=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)});
 const url={href:'https://teste.example'+path};
 const handlers={};let cb, session=preexisting?{user}:null, resolveRequest;
 const call={requests:[],login:[],passwords:[],profiles:0};
 const auth={
  onAuthStateChange(f){cb=f;return {data:{subscription:{unsubscribe(){}}}};},
  async initialize(){
   if(recovery)setTimeout(()=>{session={user};cb('PASSWORD_RECOVERY',session);},5);
   return {error:initError};
  },
  async getSession(){return {data:{session}};},
  async getUser(){call.profiles++;return {data:{user:session?.user}};},
  async signInWithPassword(input){call.login.push(input.email);if(input.password==='incorreta')return {error:{code:'invalid_credentials'}};session={user};cb('SIGNED_IN',session);return {error:null};},
  resetPasswordForEmail(email,opts){call.requests.push({email,...opts});return new Promise(res=>{resolveRequest=res;});},
  async updateUser({password}){call.passwords.push(password);return {error:null};}
 };
 const q={select(){return q},eq(){return q},maybeSingle(){return {data:{user_id:user.id}}},order(){return Promise.resolve({data:[]})},then(resolve){return Promise.resolve({data:[]}).then(resolve)}};
 const window={OL_GESTOR_CONFIG:{projectUrl:'https://projeto-teste.supabase.co',publishableKey:'sb_publishable_apenas_teste_local'},location:url,history:{replaceState(_s,_t,p){url.href=new URL(p,url.href).href;}},supabase:{createClient(){return {auth,from(){return q;}}}}};
 const document={getElementById:id=>id==='app'?root:toast,querySelector:()=>null,addEventListener:(e,f)=>handlers[e]=f};
 const localTimers=new Set();
 const t=(f,ms)=>{const id=setTimeout(()=>{localTimers.delete(id);f()},ms>1000?1:ms);localTimers.add(id);return id;};
 vm.runInNewContext(source,{URL,URLSearchParams,document,window,sessionStorage:wrap(storage),localStorage:wrap(cache()),FormData:class{constructor(form){this.values=form.values}get(k){return this.values[k]}},setTimeout:t,clearTimeout,console});
 function click(action){handlers.click({target:{closest(q){return q==='[data-action]'?{dataset:{action}}:null;}}});}
 function submit(form,values){handlers.submit({target:{closest(){return {dataset:{form},values};}},preventDefault(){}});}
 return {html:()=>root.innerHTML,call,click,submit,storage,url,finishRequest:(error=null)=>resolveRequest({error})};
}
(async()=>{
 let c=setup();await delay();assert.match(c.html(),/Entre na sua conta/);
 c.submit('login',{email:'teste@example.test',password:'incorreta'});await delay();
 assert.match(c.html(),/E-mail ou senha inválidos/);
 assert.doesNotMatch(c.html(),/disabled>Entrando/);
 c.click('go-forgot');
 c.submit('forgot',{email:'teste@example.test'});
 c.submit('forgot',{email:'teste@example.test'});
 assert.equal(c.call.requests.length,1);
 assert.match(c.html(),/Enviando/);
 assert.equal(c.call.requests[0].redirectTo,'https://teste.example/app/index.html');
 c.finishRequest({code:'user_not_found'});await delay();
 assert.match(c.html(),/Se o e-mail estiver cadastrado/);
 c.submit('forgot',{email:'teste@example.test'});c.finishRequest({code:'over_email_send_rate_limit'});await delay();
 assert.match(c.html(),/Aguarde alguns minutos/);
 c.click('go-login');c.submit('login',{email:'teste@example.test',password:'senha fictícia correta'});await delay();
 assert.match(c.html(),/Administrador OL Empresarial/);
 c=setup({path:'/app/index.html#error_code=otp_expired',preexisting:true});await delay();
 assert.match(c.html(),/Solicite um novo/);
 assert.equal(c.call.profiles,0);
 assert.doesNotMatch(c.url.href,/otp_expired/);
 c=setup({path:'/app/index.html?code=simulacao',preexisting:true,initError:{code:'flow_state_not_found'}});await delay();
 assert.match(c.html(),/mesmo navegador/);assert.equal(c.call.profiles,0);
 c=setup({path:'/app/index.html?code=simulacao',recovery:true});await delay(280);
 assert.match(c.html(),/Defina uma nova senha/);assert.equal(c.call.profiles,0);assert.doesNotMatch(c.url.href,/\?code/);
 c=setup({preexisting:true,storage:c.storage});await delay();
 assert.match(c.html(),/Defina uma nova senha/);
 c.submit('recover',{password:'senha fictícia nova',confirm:'diferente'});await delay();
 assert.match(c.html(),/não coincidem/);
 assert.equal(c.call.passwords.length,0);
 c.submit('recover',{password:'senha fictícia nova',confirm:'senha fictícia nova'});await delay();
 assert.equal(c.call.passwords.length,1);
 assert.match(c.html(),/Administrador OL Empresarial/);
 assert.equal(c.storage.has('ol_gestor_recovering_v2_1c'),false);
 console.log('OK: login e nova tentativa, recuperação sem duplicar, limite de envio, link vencido, navegador sem verificador, redefinição, recarga e volta ao painel.');
})().catch(e=>{console.error(e);process.exitCode=1});
