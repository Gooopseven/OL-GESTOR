# OL Gestor V2.1C — Login e primeiros cadastros ONLINE

Veja primeiro [as mudanças e os testes da V2.1C](NOTAS_V2_1C.md). Esta revisão não foi publicada.

## O que é esta entrega

É uma primeira integração **real de código** entre o site OL Gestor e o Supabase, baseada na estrutura das 12 tabelas que você já executou no SQL Editor. **Não execute novamente** o arquivo `REFERENCIA_SCHEMA_JA_EXECUTADO.sql`: ele está no pacote apenas para consulta da estrutura.

A V2.1C tem login com Supabase Auth, recuperação e alteração de senha, identificação do administrador da OL Empresarial e dos vínculos com cada empresa, além de CRUD limitado de clientes, serviços e agendamentos.

A V2 antiga está preservada em `demo.html` com `app.js`: nela o fluxo de venda/OS/financeiro é **demonstrativo/local** e não envia nada ao Supabase. No `index.html` novo, ordens de serviço, produtos, estoque e financeiro estão **somente para leitura** conforme RLS. Não há operações financeiras, emissão fiscal, gestão de assinaturas ou DRE integrada.

## 1. Publicar no GitHub Pages (mesmo repositório)

1. Faça backup da V2 anterior e dos dados locais antes de trocar os arquivos.
2. Entre no repositório já usado no GitHub.
3. Envie os arquivos `index.html`, `online.js`, `online.css`, `config.js`, `styles.css`, `icon.svg`, `manifest.webmanifest`, `sw.js`, `demo.html` e `app.js`, mantendo o `index.html` na pasta publicada pelo GitHub Pages.
4. Se o GitHub Pages já estiver configurado, o endereço do sistema continua o mesmo após a atualização.
5. Abra o endereço do site e recarregue. A tela deverá solicitar a conexão pública ao Supabase ou mostrar o login, caso você já tenha salvo as configurações no navegador.

**Não cole** informações sensíveis no repositório: sem senha de banco, sem `service_role`, sem `sb_secret_...`, sem senha dos usuários.

## 2. Copiar somente a chave PÚBLICA

1. No Supabase Dashboard, abra o projeto **OL Gestor**.
2. Procure **Project Settings → API Keys** (ou seção **API Keys** do projeto).
3. Copie somente a chave **Publishable** que começa com `sb_publishable_`.
4. A URL pública do projeto foi pré-preenchida como `https://ijcujgmpezrzjqygsvnr.supabase.co`, extraída das capturas de tela do projeto. Confira com o painel; caso seja diferente, ajuste na tela de conexão.
5. Na tela inicial do OL Gestor publicada no GitHub Pages, cole a chave `sb_publishable_...` e clique **Conectar banco de testes**.
6. A chave pública/URL ficam salvas **somente neste navegador**. Se abrir em outro celular, configure novamente. Se quiser que ambos os navegadores já venham configurados, no futuro preencha a mesma Publishable Key pública em `config.js` e publique. A chave é destinada a uso público, mas **RLS é obrigatória**.

## 3. Configurar recuperação de senha

O fluxo `Esqueci minha senha` envia um e-mail via Supabase Auth e usa o **endereço do próprio site** como retorno.

1. No painel Supabase, abra **Authentication → URL Configuration**.
2. Em **Site URL**, informe o URL do GitHub Pages que está usando (por exemplo, `https://SEU-USUARIO.github.io/SEU-REPOSITORIO/`).
3. Em **Redirect URLs**, adicione o endereço exato de retorno da página, geralmente `https://SEU-USUARIO.github.io/SEU-REPOSITORIO/index.html`. Se necessário, inclua também a URL com `/` final.
4. Salve.
5. No OL Gestor: **Esqueci minha senha → informe seu e-mail → abra a mensagem no mesmo navegador e aparelho → defina a nova senha**. Não compartilhe o link nem a senha.

Se o e-mail não chegar, verifique a caixa de spam, as configurações de envio e os limites de e-mail do Supabase. Não há garantia de entrega instantânea no plano gratuito. Se o Supabase solicitar reautenticação, siga as instruções exibidas.

Documentação oficial: https://supabase.com/docs/guides/auth/passwords

## 4. Testar com as duas contas que você já criou

**Conta 1 (administrador OL):** entra em painel de empresas. Não ganha acesso automático aos dados operacionais e financeiros de cada empresa.

**Conta 2 (proprietário da Climatização Teste):** entra em painel da empresa, vê os cadastros e consegue criar/editar clientes, serviços e agendamentos.

Ao sair e entrar com outra conta, os dados exibidos serão aqueles permitidos pela autenticação e pelas políticas do Supabase. A V2 demonstrativa fica disponível pela opção **Abrir V2 demonstrativa**.

Se aparecer **Conta sem empresa ativa**, confira o UID em Authentication → Users e o vínculo em `ol_memberships` (papel e empresa ativos). A conta não deve ser adicionada como admin da OL por acidente.

## 5. Testar funcionário/financeiro sem criar mais e-mails

Com **a segunda conta**, você pode alternar TEMPORARIAMENTE o papel no **SQL Editor**, conforme `TESTAR_PERFIS.md`, e voltar para `owner` quando terminar. É preciso sair e entrar novamente, ou recarregar o perfil.

A definição inicial de papéis está na tabela `ol_memberships`: `owner`, `finance`, `staff`. Não existe criação de usuários novos no frontend desta etapa.

## 6. O que foi realmente validado

- Sintaxe do JavaScript validada com Node.js.
- Interface e fluxos de login (simulado), cadastro de cliente, serviço e agendamento (simulado), e diferenças dos papéis `platform`, `owner` e `staff` foram testados no Chromium com **mock do Supabase**, em layout de computador e celular.
- **Não houve login real nem operações reais no seu projeto Supabase**: faltam a sua Publishable Key e o acesso autenticado para executar os testes reais.
- **Não foi comprovado** o isolamento entre diferentes empresas; isso exige testes positivos e negativos com mais de uma empresa/usuário ou troca controlada de vínculos.

**Não usar ainda com clientes reais ou informações sensíveis.** A estrutura precisa de testes reais de RLS, validação do fluxo de recuperação de senha, rotinas transacionais e revisão de segurança antes de qualquer piloto comercial.

## 7. Estrutura dos arquivos

- `index.html`: novo sistema online, página principal do GitHub Pages.
- `online.js`: autenticação, papéis, leitura e cadastros com Supabase.
- `online.css` + `styles.css`: visual.
- `config.js`: URL pública e Publishable Key opcional (vazia neste pacote).
- `demo.html` + `app.js`: V2 anterior local, sem sincronização.
- `REFERENCIA_SCHEMA_JA_EXECUTADO.sql`: documentação do banco existente; não executar de novo.
- `TESTAR_PERFIS.md`: alternância temporária do papel da conta 2.
- `TESTES_AUTOMATIZADOS_LOCAL.py`: teste da interface com biblioteca simulada, não teste real do banco.
