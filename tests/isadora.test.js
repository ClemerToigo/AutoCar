const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const path = require('node:path');

if (!process.env.TEST_DATABASE_URL) throw new Error('Configure TEST_DATABASE_URL para testar os módulos da Isadora.');
const schema = `autocar_isadora_test_${randomBytes(8).toString('hex')}`;
const connection = new URL(process.env.TEST_DATABASE_URL);
connection.searchParams.set('options', `${connection.searchParams.get('options') || ''} -c search_path=${schema},public`.trim());
process.env.NODE_ENV = 'test'; process.env.DATABASE_URL = connection.toString();
process.env.SECRET = randomBytes(48).toString('hex');
process.env.ADMIN_SEED_LOGIN = 'admin@isadora.local'; process.env.ADMIN_SEED_PASSWORD = 'nao-substituir-senha-original';
const database = require('../backend/src/config/database');
database.options.define = { ...database.options.define, schema };
const Usuario = require('../backend/src/models/usuario.model');
const Marca = require('../backend/src/models/marca.model');
const Categoria = require('../backend/src/models/categoria.model');
const Veiculo = require('../backend/src/models/veiculo.model');
const Servico = require('../backend/src/models/servico.model');
const Cliente = require('../backend/src/models/cliente.model');
const Avaliacao = require('../backend/src/models/avaliacao.model');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../backend/src/config/env');
const app = require('../backend/src/app');
const setup = require('../backend/scripts/setup-database');
let server, base, admin, otherAdmin, user, brand, category, available, reserved, sold, hash, token, userToken, snapshot;
let sequence = 0;
const sign = (row) => jwt.sign({ id_usuario: row.id, versao_sessao: row.versao_sessao }, config.secret, { issuer: config.issuer, audience: config.audience, expiresIn: '1h' });
async function call(route, { method = 'GET', body, authorization = token } = {}) {
  const response = await fetch(`${base}/api${route}`, { method, headers: { ...(authorization ? { Authorization: `Bearer ${authorization}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  return { status: response.status, data: response.status === 204 ? null : await response.json() };
}
const publicCall = (route, options = {}) => call(`/publico${route}`, { ...options, authorization: null });
function expectStatus(result, code) { assert.equal(result.status, code, JSON.stringify(result)); return result.data; }
function contactBody(extra = {}) { const n = ++sequence; return { nome: `Contato ${n}`, email: `contato${n}@isadora.local`, telefone: '(11) 99999-1234', cpf: '', tipo: 'LEAD', status: 'NOVO', origem: 'LOJA', observacoes: 'Contato administrativo', usuario_id: '', veiculo_id: '', ...extra }; }
function evaluationBody(extra = {}) { return { veiculo_id: available.id, data_avaliacao: '2026-01-15', quilometragem: 1200, motor: 'BOM', carroceria: 'REGULAR', interior: 'BOM', pneus: 'BOM', valor_estimado: '48500.75', status: 'PENDENTE', parecer: 'Inspeção registrada exclusivamente para testes.', ...extra }; }
async function existingData() { return JSON.stringify({ users: await Usuario.findAll({ order: [['id', 'ASC']] }), vehicles: await Veiculo.findAll({ order: [['id', 'ASC']] }), services: await Servico.findAll({ order: [['id', 'ASC']] }) }); }
before(async () => {
  await database.createSchema(schema);
  await database.query(await fs.readFile(path.join(__dirname, 'fixtures/schema-antes-isadora.sql'), 'utf8'));
  hash = await bcrypt.hash('senha-original-isadora', 12);
  admin = await Usuario.create({ nome: 'Admin Isadora', login: process.env.ADMIN_SEED_LOGIN, senha: hash, tipo: 'ADMIN' });
  otherAdmin = await Usuario.create({ nome: 'Outro Avaliador', login: 'outro@isadora.local', senha: hash, tipo: 'ADMIN' });
  user = await Usuario.create({ nome: 'Cliente com conta', login: 'cliente@isadora.local', senha: hash, tipo: 'USUARIO' });
  brand = await Marca.findOne({ where: { nome: 'Toyota' } }); category = await Categoria.findOne({ where: { nome: 'SUV' } });
  const vehicleBody = { marca_id: brand.id, categoria_id: category.id, modelo: 'Modelo público', ano: 2024, quilometragem: 1200, preco: '50000.50', combustivel: 'Flex', cambio: 'Manual', cor: 'Preto', descricao: 'Descrição real do banco de testes.' };
  available = await Veiculo.create({ ...vehicleBody, status: 'DISPONIVEL' });
  reserved = await Veiculo.create({ ...vehicleBody, modelo: 'Modelo reservado', status: 'RESERVADO' });
  sold = await Veiculo.create({ ...vehicleBody, modelo: 'Modelo vendido', status: 'VENDIDO' });
  await Servico.create({ nome: 'Serviço ativo', descricao: 'Descrição persistida', preco: '150.25', ativo: true });
  await Servico.create({ nome: 'Serviço inativo', preco: '90.00', ativo: false });
  snapshot = await existingData();
  await setup(); await setup();
  token = sign(admin); userToken = sign(user);
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
  try { await database.dropSchema(schema, { cascade: true }); } finally { await database.close(); }
});

test('a preparação adiciona os dois módulos sem alterar usuários, senhas, veículos ou serviços existentes', async () => {
  assert.equal(await existingData(), snapshot); assert.equal((await Usuario.findByPk(admin.id)).senha, hash);
  assert.equal(await Cliente.count(), 0); assert.equal(await Avaliacao.count(), 0);
});

test('todas as operações de Clientes e Avaliações exigem ADMIN', async () => {
  for (const resource of ['clientes', 'avaliacoes']) {
    for (const [method, suffix, body] of [['GET', '', undefined], ['GET', '/opcoes', undefined], ['GET', '/1', undefined], ['POST', '', {}], ['PUT', '/1', {}], ['DELETE', '/1', undefined]]) {
      expectStatus(await call(`/${resource}${suffix}`, { method, body, authorization: null }), 401);
      expectStatus(await call(`/${resource}${suffix}`, { method, body, authorization: userToken }), 403);
    }
  }
});

test('o catálogo público consulta dados reais sem token e só mostra veículos disponíveis', async () => {
  const data = expectStatus(await publicCall('/veiculos?status=VENDIDO&limit=1'), 200);
  assert.equal(data.total, 1); assert.equal(data.items[0].id, available.id); assert.equal(data.items[0].preco, '50000.50');
  const search = expectStatus(await publicCall('/veiculos?q=Toyota'), 200); assert.equal(search.total, 1);
  expectStatus(await publicCall('/veiculos?limit=100'), 400); expectStatus(await publicCall('/veiculos?page=0'), 400);
  const detail = expectStatus(await publicCall(`/veiculos/${available.id}`), 200); assert.equal(detail.descricao, available.descricao);
  for (const key of ['marca_id', 'categoria_id', 'created_at', 'updated_at', 'versao', 'usuario', 'avaliador', 'parecer', 'valor_estimado']) assert.equal(key in detail, false);
  expectStatus(await publicCall(`/veiculos/${reserved.id}`), 404); expectStatus(await publicCall(`/veiculos/${sold.id}`), 404);
  expectStatus(await publicCall('/veiculos/abc'), 400);
});

test('serviços públicos mostram somente os ativos e não permitem escrita administrativa', async () => {
  const data = expectStatus(await publicCall('/servicos'), 200);
  assert.equal(data.total, 1); assert.equal(data.items[0].nome, 'Serviço ativo'); assert.equal(data.items[0].preco, '150.25');
  assert.deepEqual(Object.keys(data.items[0]).sort(), ['descricao', 'id', 'nome', 'preco']);
  expectStatus(await publicCall('/servicos', { method: 'POST', body: { nome: 'Tentativa' } }), 404);
  expectStatus(await call('/veiculos', { authorization: null }), 401); expectStatus(await call('/veiculos', { authorization: userToken }), 403);
  expectStatus(await call('/servicos', { authorization: userToken }), 403);
});

test('Clientes executa cadastro, consulta, filtros, edição com versão e exclusão sem criar contas', async () => {
  const usersBefore = await Usuario.count(); const body = contactBody({ nome: '  Contato pesquisável  ', email: '  CONTATO@ISADORA.LOCAL  ' });
  let row = expectStatus(await call('/clientes', { method: 'POST', body }), 201);
  assert.equal(row.nome, 'Contato pesquisável'); assert.equal(row.email, 'contato@isadora.local'); assert.equal(row.telefone, '11999991234');
  assert.equal(await Usuario.count(), usersBefore);
  expectStatus(await call(`/clientes/${row.id}`), 200);
  const list = expectStatus(await call('/clientes?q=pesquis&tipo=LEAD&status=NOVO&origem=LOJA&limit=1'), 200); assert.equal(list.total, 1);
  row = expectStatus(await call(`/clientes/${row.id}`, { method: 'PUT', body: { ...body, tipo: 'CLIENTE', status: 'EM_CONTATO', versao: row.versao } }), 200);
  assert.equal(row.versao, 1); assert.equal(row.tipo, 'CLIENTE');
  expectStatus(await call(`/clientes/${row.id}`, { method: 'PUT', body: { ...body, versao: 0 } }), 409);
  expectStatus(await call(`/clientes/${row.id}`, { method: 'DELETE' }), 204); expectStatus(await call(`/clientes/${row.id}`), 404);
});

test('Clientes valida contatos, CPF, opções, vínculos inexistentes e não vincula administradores', async () => {
  for (const extra of [{ email: 'invalido' }, { telefone: '123' }, { cpf: '11111111111' }, { nome: '' }, { tipo: 'ADMIN' }, { status: 'INVALIDO' }, { origem: 'INVALIDA' }, { usuario_id: admin.id }, { usuario_id: 2147483647 }, { veiculo_id: 2147483647 }]) {
    expectStatus(await call('/clientes', { method: 'POST', body: contactBody(extra) }), 400);
  }
  expectStatus(await call('/clientes', { method: 'POST', body: [] }), 400);
  expectStatus(await call('/clientes?tipo=ADMIN'), 400); expectStatus(await call('/clientes/abc'), 400);
  const options = expectStatus(await call('/clientes/opcoes'), 200);
  assert.ok(options.usuarios.some((item) => item.id === user.id)); assert.ok(options.usuarios.every((item) => item.id !== admin.id));
  for (const item of options.usuarios) for (const key of ['senha', 'cpf', 'versao_sessao']) assert.equal(key in item, false);
});

test('vincular um contato preserva a conta e o veículo e impede CPF/conta duplicados', async () => {
  const before = JSON.stringify(await Usuario.findByPk(user.id));
  const body = contactBody({ cpf: '52998224725', usuario_id: user.id, veiculo_id: available.id });
  const row = expectStatus(await call('/clientes', { method: 'POST', body }), 201);
  assert.equal(row.usuario.id, user.id); assert.equal(row.veiculo.id, available.id);
  expectStatus(await call('/clientes', { method: 'POST', body: contactBody({ cpf: body.cpf }) }), 409);
  expectStatus(await call('/clientes', { method: 'POST', body: contactBody({ usuario_id: user.id }) }), 409);
  expectStatus(await call(`/usuarios/${user.id}`, { method: 'DELETE' }), 409);
  expectStatus(await call(`/veiculos/${available.id}`, { method: 'DELETE' }), 409);
  expectStatus(await call(`/clientes/${row.id}`, { method: 'DELETE' }), 204);
  assert.equal(JSON.stringify(await Usuario.findByPk(user.id)), before); assert.ok(await Veiculo.findByPk(available.id));
});

test('interesse público gera lead com campos controlados pelo servidor e sem criar uma conta', async () => {
  const usersBefore = await Usuario.count();
  const body = { nome: 'Visitante interessado', email: 'VISITANTE@EXEMPLO.LOCAL', telefone: '(11) 98888-7777', observacoes: 'Desejo informações', veiculo_id: available.id, aceite_privacidade: true, tipo: 'CLIENTE', status: 'CONVERTIDO', usuario_id: admin.id, cpf: '52998224725', origem: 'LOJA' };
  const response = expectStatus(await publicCall('/interesses', { method: 'POST', body }), 201);
  assert.deepEqual(Object.keys(response), ['message']);
  const row = await Cliente.findOne({ where: { email: 'visitante@exemplo.local' } });
  assert.equal(row.tipo, 'LEAD'); assert.equal(row.status, 'NOVO'); assert.equal(row.origem, 'SITE'); assert.equal(row.usuario_id, null); assert.equal(row.cpf, null); assert.ok(row.consentimento_em);
  assert.equal(row.veiculo_id, available.id); assert.equal(await Usuario.count(), usersBefore);
  const list = expectStatus(await call('/clientes?q=Visitante'), 200); assert.equal(list.items[0].id, row.id);
});

test('interesse exige consentimento e veículo disponível e recusa dados inválidos sem gravar', async () => {
  const before = await Cliente.count();
  const body = { nome: 'Contato inválido', email: 'valido@exemplo.local', telefone: '11999991234', veiculo_id: available.id, aceite_privacidade: true };
  for (const extra of [{ aceite_privacidade: false }, { email: 'invalido' }, { telefone: '123' }, { nome: '' }, { observacoes: 'x'.repeat(1001) }]) expectStatus(await publicCall('/interesses', { method: 'POST', body: { ...body, ...extra } }), 400);
  expectStatus(await publicCall('/interesses', { method: 'POST', body: { ...body, veiculo_id: sold.id } }), 404);
  assert.equal(await Cliente.count(), before);
});

test('Avaliações cadastra com avaliador da sessão, consulta, filtra, atualiza e exclui', async () => {
  const body = evaluationBody({ avaliador_id: user.id });
  const vehicleBefore = JSON.stringify(await Veiculo.findByPk(available.id));
  let row = expectStatus(await call('/avaliacoes', { method: 'POST', body }), 201);
  assert.equal(row.avaliador_id, admin.id); assert.equal(row.avaliador.nome, admin.nome); assert.equal(row.valor_estimado, '48500.75');
  assert.equal('senha' in row.avaliador, false); assert.equal('login' in row.avaliador, false);
  expectStatus(await call(`/avaliacoes/${row.id}`), 200);
  const list = expectStatus(await call(`/avaliacoes?q=Toyota&status=PENDENTE&veiculo_id=${available.id}&limit=1`), 200); assert.equal(list.total, 1);
  row = expectStatus(await call(`/avaliacoes/${row.id}`, { method: 'PUT', body: { ...body, status: 'APROVADA', versao: row.versao, avaliador_id: user.id } }), 200);
  assert.equal(row.avaliador_id, admin.id); assert.equal(row.versao, 1);
  expectStatus(await call(`/avaliacoes/${row.id}`, { method: 'PUT', body: { ...body, versao: 0 } }), 409);
  assert.equal(JSON.stringify(await Veiculo.findByPk(available.id)), vehicleBefore);
  expectStatus(await call(`/avaliacoes/${row.id}`, { method: 'DELETE' }), 204); expectStatus(await call(`/avaliacoes/${row.id}`), 404);
});

test('Avaliações valida datas reais, datas futuras, condições, valores e IDs', async () => {
  for (const extra of [{ data_avaliacao: '2026-02-30' }, { data_avaliacao: '2999-01-01' }, { data_avaliacao: 'abc' }, { quilometragem: -1 }, { valor_estimado: '0' }, { valor_estimado: '1.001' }, { motor: 'OTIMO' }, { status: 'INVALIDO' }, { parecer: '' }, { veiculo_id: 2147483647 }]) expectStatus(await call('/avaliacoes', { method: 'POST', body: evaluationBody(extra) }), 400);
  expectStatus(await call('/avaliacoes/abc'), 400); expectStatus(await call('/avaliacoes?status=INVALIDO'), 400);
  const options = expectStatus(await call('/avaliacoes/opcoes'), 200); assert.ok(options.veiculos.some((item) => item.id === available.id));
});

test('uma avaliação preserva o veículo e o avaliador contra exclusão enquanto estiver vinculada', async () => {
  const row = expectStatus(await call('/avaliacoes', { method: 'POST', body: evaluationBody(), authorization: sign(otherAdmin) }), 201);
  expectStatus(await call(`/usuarios/${otherAdmin.id}`, { method: 'DELETE' }), 409);
  expectStatus(await call(`/veiculos/${available.id}`, { method: 'DELETE' }), 409);
  assert.ok(await Usuario.findByPk(otherAdmin.id)); assert.ok(await Veiculo.findByPk(available.id));
  expectStatus(await call(`/avaliacoes/${row.id}`, { method: 'DELETE' }), 204);
});

test('edições simultâneas com a mesma versão não sobrescrevem o contato ou a avaliação', async () => {
  for (const [resource, body] of [['clientes', contactBody()], ['avaliacoes', evaluationBody()]]) {
    const row = expectStatus(await call(`/${resource}`, { method: 'POST', body }), 201);
    const results = await Promise.all([
      call(`/${resource}/${row.id}`, { method: 'PUT', body: { ...body, versao: row.versao } }),
      call(`/${resource}/${row.id}`, { method: 'PUT', body: { ...body, versao: row.versao } }),
    ]);
    assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
  }
});

test('o limite de texto dos formulários comporta acentos sem exceder o limite JSON existente', async () => {
  const text = 'ç'.repeat(2000);
  const contact = expectStatus(await call('/clientes', { method: 'POST', body: contactBody({ observacoes: text }) }), 201);
  assert.equal(contact.observacoes, text);
  const evaluation = expectStatus(await call('/avaliacoes', { method: 'POST', body: evaluationBody({ parecer: text }) }), 201);
  assert.equal(evaluation.parecer, text);
  expectStatus(await call('/clientes', { method: 'POST', body: contactBody({ observacoes: `${text}ç` }) }), 400);
  expectStatus(await call('/avaliacoes', { method: 'POST', body: evaluationBody({ parecer: `${text}ç` }) }), 400);
});

test('as páginas, os scripts e o CSS integrados são entregues sem arquivos ausentes', async () => {
  for (const route of ['/pages/catalogo.html', '/pages/servicos.html', '/pages/veiculo-detalhes.html', '/css/loja.css', '/js/servicos.js', '/js/catalogo.js', '/js/veiculo.js', '/pages/admin/clientes.html', '/pages/admin/cliente-form.html', '/pages/admin/avaliacoes.html', '/pages/admin/avaliacao-form.html', '/js/admin/clientes.js', '/js/admin/avaliacoes.js', '/js/admin/cliente-form.js', '/js/admin/avaliacao-form.js']) {
    const response = await fetch(`${base}${route}`); assert.equal(response.status, 200, route);
    if (route.endsWith('.css')) assert.match(response.headers.get('content-type'), /text\/css/);
    if (route.endsWith('.js')) assert.match(response.headers.get('content-type'), /javascript/);
  }
});
