const { Op } = require('sequelize');//Monta condições de pesquisa, como procurar por modelo, marca ou categoria.
const database = require('../config/database');//Permite trabalhar com a conexão do banco e com transações.
const Veiculo = require('../models/veiculo.model');//Permite consultar e alterar a tabela de veículos.
const Marca = require('../models/marca.model');//Permite consultar e alterar a tabela de marcas.
const Categoria = require('../models/categoria.model');//Permite consultar e alterar a tabela de categorias.
const Venda = require('../models/venda.model');//Permite consultar e alterar a tabela de vendas.
const vehicleStatusForSale = require('./vendas-status');//Reúne funções que verificam os dados recebidos.
const photos = require('./vehicle-photos');//Reúne funções que manipulam as fotos dos veículos.
const v = require('./validation');//Reúne funções que verificam os dados recebidos.
const include = [{ model: Marca, as: 'marca', attributes: ['id', 'nome'] }, { model: Categoria, as: 'categoria', attributes: ['id', 'nome'] }];
//Reúne as tabelas relacionadas para serem incluídas nas consultas de veículos.

async function validate(body, transaction) {//verifica se os dados recebidos da tela estão corretos e no formato esperado.
  v.object(body);
  const data = {
    marca_id: v.integer(body.marca_id, 'Marca'), categoria_id: v.integer(body.categoria_id, 'Categoria'),
    modelo: v.text(body.modelo, 'o modelo', 120), ano: v.integer(body.ano, 'Ano', 1886, new Date().getFullYear() + 1),//o primeiro carro foi inventado em 1886, e o ano máximo é o próximo ano.
    quilometragem: v.integer(body.quilometragem, 'Quilometragem', 0, 9999999),
    cor: v.text(body.cor, 'a cor', 80), descricao: v.text(body.descricao, 'a descrição', 5000, false),
    combustivel: v.option(body.combustivel, ['Gasolina', 'Etanol', 'Flex', 'Diesel', 'Elétrico', 'Híbrido'], 'um combustível'),
    cambio: v.option(body.cambio, ['Manual', 'Automático', 'CVT'], 'um câmbio'),
    status: v.option(body.status, ['DISPONIVEL', 'RESERVADO', 'VENDIDO'], 'um status'),
  };
  if (!['string', 'number'].includes(typeof body.preco) || !/^(0|[1-9]\d{0,9})(\.\d{1,2})?$/.test(String(body.preco)) || Number(body.preco) <= 0) 
    v.fail('Informe um preço maior que zero, com até duas casas decimais.');//verifica se o preço é um número válido, maior que zero e com até duas casas decimais.
  data.preco = Number(body.preco).toFixed(2);//converte o preço para um número com duas casas decimais, para evitar problemas de arredondamento.
  if (!await Marca.findByPk(data.marca_id, { transaction })) v.fail('Selecione uma marca cadastrada.');//verifica se a marca existe no banco de dados, e lança um erro caso não exista.
  if (!await Categoria.findByPk(data.categoria_id, { transaction })) v.fail('Selecione uma categoria cadastrada.');//verifica se a categoria existe no banco de dados, e lança um erro caso não exista.
  return data;
}
async function list(query) {//lista os veículos cadastrados, com paginação e filtros de pesquisa.
  const pagination = v.page(query, 8);//verifica se a página e o tamanho da página são números válidos, e define o tamanho máximo da página como 8.
  const where = {};//define as condições de pesquisa, que serão passadas para o banco de dados. Se não houver filtros, todas as linhas serão retornadas.
  const term = v.search(query.q);//verifica se o termo de pesquisa é uma string válida, e remove espaços extras.
  if (term) where[Op.or] = [{ modelo: { [Op.iLike]: `%${term}%` } }, { '$marca.nome$': { [Op.iLike]: `%${term}%` } }];
  //verifica se o termo de pesquisa está presente no modelo do veículo ou no nome da marca, ignorando maiúsculas e minúsculas.
  if (query.marca_id) where.marca_id = v.integer(query.marca_id, 'Marca');
  if (query.categoria_id) where.categoria_id = v.integer(query.categoria_id, 'Categoria');
  if (query.status) where.status = v.option(query.status, ['DISPONIVEL', 'RESERVADO', 'VENDIDO'], 'um status');
  const { rows, count } = await Veiculo.findAndCountAll({ where, include, order: [['id', 'DESC']], limit: pagination.limit, offset: (pagination.page - 1) * pagination.limit });
  //busca os veículos no banco de dados, com as condições de pesquisa, incluindo as tabelas relacionadas, ordenando pelo ID em ordem decrescente, e aplicando a paginação.
  return v.result(rows, count, pagination);
}
async function get(rawId) {//busca um veículo pelo ID, e retorna os dados completos.
  const row = await Veiculo.findByPk(v.integer(rawId, 'ID'), { include });
  if (!row) v.fail('Veículo não encontrado.', 404);
  return row;
}
async function create(body, files) {//cria um novo veículo, após validar os dados recebidos e preparar as fotos enviadas.
  const data = await validate(body);
  const images = await photos.prepare(body, files);
  try { const row = await Veiculo.create({ ...data, foto: images.foto, galeria: images.galeria }); return get(row.id); }
  //cria o novo veículo no banco de dados, e retorna os dados completos do veículo criado.
  catch (error) { await photos.discard(images.created); throw error; }
}
async function update(rawId, body, files) {//atualiza os dados de um veículo existente, após validar os dados recebidos e preparar as fotos enviadas.
  const id = v.integer(rawId, 'ID');
  v.object(body);
  let images;
  let removed = [];
  try {//inicia uma transação no banco de dados, que garante que todas as alterações sejam aplicadas ou nenhuma seja aplicada.
    await database.transaction(async (transaction) => {
      const row = await Veiculo.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!row) v.fail('Veículo não encontrado.', 404);
      if (body.versao !== undefined && v.integer(body.versao, 'Versão', 0) !== row.versao) v.fail('Este veículo foi alterado por outra pessoa. Recarregue os dados antes de salvar.', 409);
      const data = await validate(body, transaction);//valida os dados recebidos do formulário, e retorna um objeto com os dados válidos.
      const sale = await Venda.findOne({ where: { veiculo_id: id, status: { [Op.ne]: 'CANCELADA' } }, attributes: ['status'], transaction });
      //verifica se o veículo possui uma venda vinculada que não foi cancelada, e retorna o status da venda.
      if (sale && data.status !== vehicleStatusForSale[sale.status]) {
        //verifica se o status do veículo está sendo alterado para um status diferente do que é permitido pela venda vinculada, e lança um erro caso esteja.
        v.fail('O status deste veículo é controlado pela venda vinculada. Altere ou cancele a venda para mudar o status do veículo.', 409);
      }
      images = await photos.prepare(body, files, row);
      const retained = [images.foto, ...images.galeria];//verifica quais fotos estão sendo mantidas, para remover as fotos que não estão mais sendo utilizadas.
      removed = [row.foto, ...row.galeria].filter((photo) => photo && !retained.includes(photo));//verifica quais fotos estão sendo removidas, para descartar as fotos que não estão mais sendo utilizadas.
      await row.update({ ...data, foto: images.foto, galeria: images.galeria, versao: row.versao + 1 }, { transaction });//atualiza os dados do veículo no banco de dados, e incrementa a versão do veículo.
    });
  } catch (error) { if (images) await photos.discard(images.created); throw error; }
  await photos.discard(removed);
  return get(id);
}
async function remove(rawId) {//remove um veículo existente, após verificar se ele não possui vendas vinculadas.
  const id = v.integer(rawId, 'ID');
  const images = await database.transaction(async (transaction) => {
    const row = await Veiculo.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!row) v.fail('Veículo não encontrado.', 404);
    if (await Venda.count({ where: { veiculo_id: id }, transaction })) {
      v.fail('Este veículo possui vendas vinculadas e não pode ser excluído. O cadastro deve ser preservado para manter o histórico das vendas.', 409);
    }
    const paths = [row.foto, ...row.galeria].filter(Boolean);//verifica quais fotos estão sendo removidas, para descartar as fotos que não estão mais sendo utilizadas.
    await row.destroy({ transaction });//remove o veículo do banco de dados.
    return paths;
  });
  await photos.discard(images);//descarta as fotos que não estão mais sendo utilizadas.
}
async function options() {//retorna as opções de marcas e categorias cadastradas, para serem utilizadas nos filtros de pesquisa e nos formulários de cadastro e edição.
  return { marcas: await Marca.findAll({ order: [['nome', 'ASC']] }), categorias: await Categoria.findAll({ order: [['nome', 'ASC']] }) };
}
module.exports = { list, get, create, update, remove, options };//exporta as funções para serem utilizadas em outros arquivos, como o controller de veículos.
