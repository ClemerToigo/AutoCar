const { Op } = require('sequelize');
const database = require('../config/database');
const Avaliacao = require('../models/avaliacao.model');
const Veiculo = require('../models/veiculo.model');
const Usuario = require('../models/usuario.model');
const Marca = require('../models/marca.model');
const money = require('./money');
const v = require('./validation');

const CONDITIONS = ['BOM', 'REGULAR', 'RUIM'];
const STATUS = ['PENDENTE', 'APROVADA', 'REPROVADA'];
const include = [
  { model: Veiculo, as: 'veiculo', attributes: ['id', 'modelo', 'ano'], include: [{ model: Marca, as: 'marca', attributes: ['id', 'nome'] }] },
  { model: Usuario, as: 'avaliador', attributes: ['id', 'nome'] },
];
function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(`${value}T00:00:00Z`)) || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) v.fail('Informe uma data de avaliação válida.');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  if (value > today) v.fail('A data da avaliação não pode estar no futuro.');
  return value;
}
async function validate(body, transaction) {
  v.object(body);
  const data = {
    veiculo_id: v.integer(body.veiculo_id, 'Veículo'), data_avaliacao: date(body.data_avaliacao),
    quilometragem: v.integer(body.quilometragem, 'Quilometragem', 0, 9999999),
    motor: v.option(body.motor, CONDITIONS, 'a condição do motor'), carroceria: v.option(body.carroceria, CONDITIONS, 'a condição da carroceria'),
    interior: v.option(body.interior, CONDITIONS, 'a condição do interior'), pneus: v.option(body.pneus, CONDITIONS, 'a condição dos pneus'),
    valor_estimado: money.format(money.parse(body.valor_estimado, 'o valor estimado')),
    status: v.option(body.status, STATUS, 'um status'), parecer: v.text(body.parecer, 'o parecer', 2000),
  };
  if (!await Veiculo.findByPk(data.veiculo_id, { attributes: ['id'], transaction, lock: transaction.LOCK.SHARE })) v.fail('Selecione um veículo cadastrado.');
  return data;
}
async function list(query) {
  const pagination = v.page(query, 8); const where = {}; const term = v.search(query.q);
  if (term) where[Op.or] = [{ '$veiculo.modelo$': { [Op.iLike]: `%${term}%` } }, { '$veiculo.marca.nome$': { [Op.iLike]: `%${term}%` } }, { '$avaliador.nome$': { [Op.iLike]: `%${term}%` } }];
  if (query.status) where.status = v.option(query.status, STATUS, 'um status');
  if (query.veiculo_id) where.veiculo_id = v.integer(query.veiculo_id, 'Veículo');
  const { rows, count } = await Avaliacao.findAndCountAll({ where, include, order: [['data_avaliacao', 'DESC'], ['id', 'DESC']], limit: pagination.limit, offset: (pagination.page - 1) * pagination.limit });
  return v.result(rows, count, pagination);
}
async function get(rawId) {
  const row = await Avaliacao.findByPk(v.integer(rawId, 'ID'), { include });
  if (!row) v.fail('Avaliação não encontrada.', 404);
  return row;
}
async function create(body, actorId) {
  const id = await database.transaction(async (transaction) => {
    const data = await validate(body, transaction);
    const row = await Avaliacao.create({ ...data, avaliador_id: actorId }, { transaction }); return row.id;
  });
  return get(id);
}
async function update(rawId, body) {
  const id = v.integer(rawId, 'ID'); v.object(body);
  await database.transaction(async (transaction) => {
    const row = await Avaliacao.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!row) v.fail('Avaliação não encontrada.', 404);
    if (body.versao !== undefined && v.integer(body.versao, 'Versão', 0) !== row.versao) v.fail('Esta avaliação foi alterada por outra pessoa. Recarregue antes de salvar.', 409);
    const data = await validate(body, transaction);
    await row.update({ ...data, versao: row.versao + 1 }, { transaction });
  });
  return get(id);
}
async function remove(rawId) {
  const row = await Avaliacao.findByPk(v.integer(rawId, 'ID'));
  if (!row) v.fail('Avaliação não encontrada.', 404);
  await row.destroy();
}
async function options() {
  return { veiculos: await Veiculo.findAll({ attributes: ['id', 'modelo', 'ano', 'quilometragem'], include: [{ model: Marca, as: 'marca', attributes: ['id', 'nome'] }], order: [['id', 'DESC']] }) };
}
module.exports = { list, get, create, update, remove, options };
