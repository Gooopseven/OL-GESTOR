# OL Gestor V2.1C: revisão do piloto

Esta cópia não foi publicada e não executa migrações. A chave pública continua configurável; não insira senha, chave secreta ou credenciais de administrador no código.

## O que mudou
- O botão de login volta a responder após tentativa recusada.
- O pedido de recuperação evita envios duplicados enquanto aguarda resposta e não informa se o e-mail existe.
- Um link vencido ou aberto em navegador incompatível orienta a pedir um novo. A aba de recuperação continua na tela de nova senha se for recarregada durante o fluxo, desde que a mesma sessão continue válida.
- O painel só é carregado pelo fluxo de recuperação depois de uma atualização aceita. Isso é comportamento de interface; a autorização do banco continua sendo responsabilidade do Supabase e das políticas RLS. Não houve mudança na base, na estrutura ou nas permissões.

## Como validar
1. Use uma cópia publicada no endereço de teste e confirme os Redirect URLs no Supabase. O endereço de retorno continua sendo o mesmo endereço da página do OL Gestor usada para fazer o pedido.
2. Com uma das duas contas existentes, peça a recuperação e abra a mensagem no mesmo navegador, aparelho e perfil usados para o pedido. Não compartilhe o link nem a senha.
3. Valide nova senha, logout, novo login, seleção da empresa e as permissões com a segunda conta. Não use dados reais no piloto.
4. Sem conexão: execute `node TESTES_LOGIN_RECUPERACAO.cjs`. Esta verificação simula o SDK, sem envio de e-mail e sem acesso ao Supabase.

Referências oficiais: [recuperação de senha](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail), [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) e [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).
