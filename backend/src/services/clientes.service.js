const { Op } = require('sequelize');
const database = require('../config/database');
const Cliente = require('../models/cliente.model');
const Usuario = require('../models/usuario.model');
const Veiculo = require('../models/veiculo.model');
const Marca = require('../models/marca.model');
const v = require('./validation');

const TYPES = ['LEAD', 'CLIENTE'];
const STATUS = ['NOVO', 'EM_CONTATO', 'INTERESSADO', 'CONVERTIDO', 'INATIVO'];
const ORIGINS = ['SITE', 'LOJA', 'TELEFONE', 'INDICACAO', 'OUTRO'];
const attributes = ['id', 'nome', 'email', 'telefone', 'cpf', 'tipo', 'status', 'origem', 'observacoes', 'consentimento_em', 'usuario_id', 'veiculo_id', 'versao', 'created_at', 'updated_at'];
const include = [
  { model: Usuario, as: 'usuario', attributes: ['id', 'nome', 'login'] },
  { model: Veiculo, as: 'veiculo', attributes: ['id', 'modelo', 'ano'], include: [{ model: Marca, as: 'marca', attributes: ['id', 'nome'] }] },
];
const optionalId = (value, label) => value === undefined || value === null || value === '' ? null : v.integer(value, label);
function contact(body) {
  const email = v.text(body.email, 'o e-mail', 255).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) v.fail('Informe um e-mail válido.');
  return { nome: v.text(body.nome, 'o nome completo', 255), email, telefone: v.phone(body.telefone) };
}
async function validate(body, transaction, existing) {
  v.object(body);
  const data = {
    ...contact(body),
    cpf: body.cpf === undefined || body.cpf === null || body.cpf === '' ? null : v.cpf(body.cpf),
    tipo: v.option(body.tipo, TYPES, 'um tipo'), status: v.option(body.status, STATUS, 'um status'),
    origem: v.option(body.origem, ORIGINS, 'uma origem'),
    observacoes: v.text(body.observacoes, 'as observações', 2000, false),
    usuario_id: optionalId(body.usuario_id, 'Conta'), veiculo_id: optionalId(body.veiculo_id, 'Veículo'),
  };
  if (data.usuario_id) {
    const user = await Usuario.findByPk(data.usuario_id, { attributes: ['id', 'tipo', 'ativo'], transaction, lock: transaction.LOCK.SHARE });
    if (!user || user.tipo !== 'USUARIO' || (!user.ativo && user.id !== existing?.usuario_id)) v.fail('Selecione uma conta de cliente ativa.');
  }
  if (data.veiculo_id && !await Veiculo.findByPk(data.veiculo_id, { attributes: ['id'], transaction, lock: transaction.LOCK.SHARE })) v.fail('Selecione um veículo cadastrado.');
  return data;
}
function duplicate(error) {
  if (error.name === 'SequelizeUniqueConstraintError') v.fail('Já existe um contato com este CPF ou com esta conta vinculada.', 409);
  throw error;
}
async function list(query) {
  const pagination = v.page(query, 8); const where = {}; const term = v.search(query.q);
  if (term) where[Op.or] = ['nome', 'email', 'telefone'].map((key) => ({ [key]: { [Op.iLike]: `%${term}%` } }));
  if (query.tipo) where.tipo = v.option(query.tipo, TYPES, 'um tipo');
  if (query.status) where.status = v.option(query.status, STATUS, 'um status');
  if (query.origem) where.origem = v.option(query.origem, ORIGINS, 'uma origem');
  const { rows, count } = await Cliente.findAndCountAll({ where, attributes, include, order: [['created_at', 'DESC'], ['id', 'DESC']], limit: pagination.limit, offset: (pagination.page - 1) * pagination.limit });
  return v.result(rows, count, pagination);
}
async function get(rawId) {
  const row = await Cliente.findByPk(v.integer(rawId, 'ID'), { attributes, include });
  if (!row) v.fail('Cliente/lead não encontrado.', 404);
  return row;
}
async function create(body) {
  try {
    const id = await database.transaction(async (transaction) => {
      const data = await validate(body, transaction);
      const row = await Cliente.create(data, { transaction }); return row.id;
    });
    return get(id);
  } catch (error) { duplicate(error); }
}
async function update(rawId, body) {
  const id = v.integer(rawId, 'ID'); v.object(body);
  try {
    await database.transaction(async (transaction) => {
      const row = await Cliente.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!row) v.fail('Cliente/lead não encontrado.', 404);
      if (body.versao !== undefined && v.integer(body.versao, 'Versão', 0) !== row.versao) v.fail('Este contato foi alterado por outra pessoa. Recarregue antes de salvar.', 409);
      const data = await validate(body, transaction, row);
      await row.update({ ...data, versao: row.versao + 1 }, { transaction });
    });
  } catch (error) { duplicate(error); }
  return get(id);
}
async function remove(rawId) {
  const row = await Cliente.findByPk(v.integer(rawId, 'ID'));
  if (!row) v.fail('Cliente/lead não encontrado.', 404);
  // Exclui apenas o contato do CRM, sem apagar a conta de acesso ou o veículo.
  await row.destroy();
}
async function options() {
  const [usuarios, veiculos] = await Promise.all([
    Usuario.findAll({ attributes: ['id', 'nome', 'login'], where: { tipo: 'USUARIO', ativo: true }, order: [['nome', 'ASC']] }),
    Veiculo.findAll({ attributes: ['id', 'modelo', 'ano'], include: [{ model: Marca, as: 'marca', attributes: ['id', 'nome'] }], order: [['id', 'DESC']] }),
  ]);
  return { usuarios: usuarios.map((row) => ({ id: row.id, nome: row.nome, email: row.login })), veiculos };
}
async function interest(body) {
  v.object(body);
  if (body.aceite_privacidade !== true) v.fail('Autorize o uso dos dados para receber o contato da AutoCar.');
  const data = contact(body); const id = v.integer(body.veiculo_id, 'Veículo');
  const observacoes = v.text(body.observacoes, 'a mensagem', 1000, false);
  await database.transaction(async (transaction) => {
    const vehicle = await Veiculo.findByPk(id, { attributes: ['id', 'status'], transaction, lock: transaction.LOCK.SHARE });
    if (!vehicle || vehicle.status !== 'DISPONIVEL') v.fail('Este veículo não está disponível para novos interesses.', 404);
    // O visitante não escolhe perfil, status, conta vinculada ou CPF do cadastro administrativo.
    await Cliente.create({ ...data, veiculo_id: id, tipo: 'LEAD', status: 'NOVO', origem: 'SITE', observacoes, consentimento_em: new Date(), usuario_id: null, cpf: null }, { transaction });
  });
}
module.exports = { list, get, create, update, remove, options, interest };
