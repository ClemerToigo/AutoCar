# Clientes/Leads, Avaliação de Veículos e vitrine

Os dois CRUDs são os módulos atribuídos à Isadora. A integração também aproveita as páginas públicas que ela entregou. Execute `npm run db:setup` após atualizar para adicionar as tabelas sem substituir usuários, senhas, veículos, serviços ou vendas existentes.

## Onde encontrar

| Módulo | Tela e formulário | Regras | Model |
| --- | --- | --- | --- |
| Clientes/Leads | `frontend/pages/admin/clientes.html` e `cliente-form.html` | `backend/src/services/clientes.service.js` | `backend/src/models/cliente.model.js` |
| Avaliação de Veículos | `frontend/pages/admin/avaliacoes.html` e `avaliacao-form.html` | `backend/src/services/avaliacoes.service.js` | `backend/src/models/avaliacao.model.js` |
| Vitrine | `frontend/pages/catalogo.html`, `servicos.html`, `veiculo-detalhes.html` | `backend/src/services/publico.service.js` | Models existentes de Veículo, Marca, Categoria e Serviço |

Os controllers ficam em `backend/src/controllers/`, as rotas em `backend/src/routes/` e os scripts administrativos em `frontend/js/admin/`. Todos os endpoints administrativos exigem usuário ativo com perfil ADMIN e token Bearer.

## Clientes/Leads

| Método | Rota | Resultado |
| --- | --- | --- |
| GET | `/api/clientes` | Lista, busca e paginação |
| GET | `/api/clientes/opcoes` | Contas de clientes ativas e veículos para vínculo opcional |
| GET | `/api/clientes/:id` | Consulta um contato |
| POST | `/api/clientes` | Cria; retorna 201 |
| PUT | `/api/clientes/:id` | Edita o registro completo |
| DELETE | `/api/clientes/:id` | Exclui apenas o contato; retorna 204 |

Exemplo de dados para cadastro, sem criação automática de conta:

```json
{
  "nome": "Nome do contato",
  "email": "contato@example.com",
  "telefone": "11999991234",
  "cpf": "",
  "tipo": "LEAD",
  "status": "NOVO",
  "origem": "LOJA",
  "usuario_id": "",
  "veiculo_id": "",
  "observacoes": "Informações sobre o atendimento."
}
```

Esses dados são apenas um exemplo de requisição e não são inseridos automaticamente no banco.

- Tipos: `LEAD`, `CLIENTE`.
- Status: `NOVO`, `EM_CONTATO`, `INTERESSADO`, `CONVERTIDO`, `INATIVO`.
- Origens: `SITE`, `LOJA`, `TELEFONE`, `INDICACAO`, `OUTRO`.
- Busca `q` por nome, e-mail ou telefone; filtros `tipo`, `status`, `origem`; paginação `page` e `limit` (8 por padrão).
- Nome, e-mail e telefone com DDD são obrigatórios. CPF é opcional; quando preenchido, deve ser válido e único no CRM. Observações aceitam até 2.000 caracteres.
- Uma conta de acesso só pode ser vinculada a um contato e precisa ser do tipo `USUARIO`. O vínculo já existente pode ser mantido se a conta tiver sido desativada.
- `usuario_id` e `veiculo_id` aceitam vazio/nulo para remover o vínculo. A referência impede excluir a conta ou o veículo enquanto estiver vinculada ao contato.
- Excluir o contato não exclui nem altera a conta, o veículo ou as vendas. E-mails podem se repetir para permitir solicitações de atendimento distintas; CPF e conta vinculada têm unicidade.
- Na edição, o formulário envia `versao`; uma versão antiga gera conflito 409.

As vendas continuam usando as contas de clientes da tabela `usuarios`. O CRM não modifica esse fluxo nem a definição dos indicadores do dashboard.

## Avaliação de Veículos

As rotas seguem os mesmos métodos em `/api/avaliacoes`, com `/api/avaliacoes/opcoes` para consultar os veículos. Há lista, consulta individual, cadastro, edição e exclusão com confirmação nas telas.

```json
{
  "veiculo_id": 1,
  "data_avaliacao": "2026-11-30",
  "quilometragem": 1200,
  "motor": "BOM",
  "carroceria": "REGULAR",
  "interior": "BOM",
  "pneus": "BOM",
  "valor_estimado": "48500.75",
  "status": "PENDENTE",
  "parecer": "Parecer da inspeção realizada."
}
```

- Condições: `BOM`, `REGULAR`, `RUIM`. Status: `PENDENTE`, `APROVADA`, `REPROVADA`.
- A data precisa existir e não pode estar no futuro, considerando Brasília. Quilometragem aceita 0 a 9.999.999; valor estimado deve ser positivo, com até duas casas decimais. Parecer é obrigatório e aceita até 2.000 caracteres.
- O servidor identifica o avaliador pelo usuário autenticado, ignorando `avaliador_id` enviado pelo navegador. A autoria original permanece na edição.
- Busca `q` por modelo, marca ou avaliador; filtros `status`, `veiculo_id`; paginação de 8 registros por padrão.
- `versao` enviada na edição detecta alterações concorrentes.
- O parecer e o valor estimado são internos. Não aparecem na API pública e não alteram preço, quilometragem ou situação do cadastro do veículo.
- Veículo e avaliador são preservados por chaves estrangeiras enquanto a avaliação existir. Excluir a avaliação não exclui os registros relacionados.

## Catálogo público

As consultas GET em `/api/publico/veiculos`, `/api/publico/veiculos/:id` e `/api/publico/servicos` funcionam sem login. A lista de veículos aceita `q`, `page`, `limit`; serviços aceitam paginação. São 12 itens por padrão e no máximo 24 por página.

As consultas usam os mesmos registros do banco administrativo, mas selecionam apenas campos próprios para exposição. Só veículos `DISPONIVEL` e serviços ativos aparecem. Dados de contas, contatos, avaliações e custos internos não são publicados. A API administrativa continua exigindo ADMIN.

O botão Tenho interesse envia `POST /api/publico/interesses` com nome, e-mail, telefone, `veiculo_id`, mensagem opcional de até 1.000 caracteres e `aceite_privacidade: true`. O servidor verifica a disponibilidade atual do veículo e cria um contato com tipo LEAD, status NOVO e origem SITE, registrando a data da autorização para contato. Campos administrativos enviados pelo visitante são ignorados. A resposta contém somente a confirmação, sem devolver dados pessoais ou token. Há limite de 20 solicitações por hora por IP. Não é enviado e-mail automaticamente.

## Testes e preservação

`tests/isadora.test.js` usa PostgreSQL em um schema temporário. Verifica permissões, CRUDs completos, vínculo, versões simultâneas, validações, campos públicos, veículos indisponíveis, consentimento, criação de lead, entrega dos arquivos estáticos e atualização repetida da estrutura anterior sem perda de registros ou alteração de senhas. Os testes anteriores continuam cobrindo os demais módulos.

Os serviços comentados de Usuários e Veículos não foram modificados nesta integração. A pasta baixada foi utilizada como referência, sem alterações nela. O projeto integrado fica em `/home/clemer/AutoCar`.
