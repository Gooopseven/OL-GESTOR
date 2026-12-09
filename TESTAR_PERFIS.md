# OL Gestor — testar owner, finance e staff com uma única conta de usuário

Empresa de testes: `3484f3ff-328b-42bb-8761-8e22270453e0`

Conta de testes (segundo usuário): `ba4d5150-f814-4ddd-bc26-ddd6b4b1fc79`

**Atenção:** estes comandos só alteram o papel do SEGUNDO usuário. Não altere a primeira conta, a administradora da OL Empresarial. Execute **apenas um comando de cada vez**, no SQL Editor. Todos são reversíveis.

## Conferir situação atual

```sql
select company_id, user_id, role, is_active
from public.ol_memberships
where company_id = '3484f3ff-328b-42bb-8761-8e22270453e0'::uuid
  and user_id = 'ba4d5150-f814-4ddd-bc26-ddd6b4b1fc79'::uuid;
```

## Testar perfil financeiro

```sql
update public.ol_memberships
set role = 'finance'
where company_id = '3484f3ff-328b-42bb-8761-8e22270453e0'::uuid
  and user_id = 'ba4d5150-f814-4ddd-bc26-ddd6b4b1fc79'::uuid
returning role;
```

Saia da segunda conta e entre novamente. Deve ver financeiro como consulta, sem poder cadastrar clientes, serviços ou agendamentos. Nenhuma ação financeira de escrita é permitida nesta etapa.

## Testar perfil funcionário

```sql
update public.ol_memberships
set role = 'staff'
where company_id = '3484f3ff-328b-42bb-8761-8e22270453e0'::uuid
  and user_id = 'ba4d5150-f814-4ddd-bc26-ddd6b4b1fc79'::uuid
returning role;
```

Saia e entre novamente. Deve conseguir cadastrar cliente e agendamento, mas **não** alterar o catálogo de serviços nem consultar o financeiro.

## RESTAURAR perfil proprietário (owner) ao concluir os testes

```sql
update public.ol_memberships
set role = 'owner'
where company_id = '3484f3ff-328b-42bb-8761-8e22270453e0'::uuid
  and user_id = 'ba4d5150-f814-4ddd-bc26-ddd6b4b1fc79'::uuid
returning role;
```

**Para testar segurança de fato, não basta esconder a opção no menu:** será necessário verificar que a própria API/Supabase rejeita operações proibidas, inclusive forçando consultas sem permissão. Em especial, com duas contas não conseguimos validar completamente o isolamento ENTRE DUAS empresas com usuários distintos. O SQL Editor executa com privilégios de administrador e não serve como teste de RLS do usuário final.
