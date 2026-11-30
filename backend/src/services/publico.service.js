const { Op } = require('sequelize');
const Veiculo = require('../models/veiculo.model');
const Marca = require('../models/marca.model');
const Categoria = require('../models/categoria.model');
const Servico = require('../models/servico.model');
const v = require('./validation');

// A vitrine usa uma lista explícita de campos; contatos e avaliações internas não são publicados.
const attributes = ['id', 'modelo', 'ano', 'quilometragem', 'preco', 'combustivel', 'cambio', 'cor', 'status', 'descricao', 'foto', 'galeria'];
const include = [{ model: Marca, as: 'marca', attributes: ['id', 'nome'] }, { model: Categoria, as: 'categoria', attributes: ['id', 'nome'] }];
function pagination(query) {
  const result = v.page(query, 12);
  if (result.limit > 24) v.fail('Consulte até 24 registros por página.');
  return result;
}
async function vehicles(query) {
  const page = pagination(query); const where = { status: 'DISPONIVEL' }; const term = v.search(query.q);
  if (term) where[Op.or] = [{ modelo: { [Op.iLike]: `%${term}%` } }, { '$marca.nome$': { [Op.iLike]: `%${term}%` } }];
  const { rows, count } = await Veiculo.findAndCountAll({ attributes, include, where, order: [['id', 'DESC']], limit: page.limit, offset: (page.page - 1) * page.limit });
  return v.result(rows, count, page);
}
async function vehicle(rawId) {
  const row = await Veiculo.findOne({ attributes, include, where: { id: v.integer(rawId, 'ID'), status: 'DISPONIVEL' } });
  if (!row) v.fail('Veículo não encontrado ou indisponível.', 404);
  return row;
}
async function services(query) {
  const page = pagination(query);
  const { rows, count } = await Servico.findAndCountAll({ attributes: ['id', 'nome', 'descricao', 'preco'], where: { ativo: true }, order: [['nome', 'ASC'], ['id', 'ASC']], limit: page.limit, offset: (page.page - 1) * page.limit });
  return v.result(rows, count, page);
}
module.exports = { vehicles, vehicle, services };
