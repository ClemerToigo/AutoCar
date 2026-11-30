const { DataTypes } = require('sequelize');
const database = require('../config/database');
const Usuario = require('./usuario.model');
const Veiculo = require('./veiculo.model');

const Cliente = database.define('Cliente', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  nome: { type: DataTypes.STRING(255), allowNull: false },
  email: { type: DataTypes.STRING(255), allowNull: false },
  telefone: { type: DataTypes.STRING(11), allowNull: false },
  cpf: { type: DataTypes.STRING(11), unique: true },
  tipo: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'LEAD' },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'NOVO' },
  origem: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'LOJA' },
  observacoes: { type: DataTypes.TEXT, allowNull: false, defaultValue: '' },
  consentimento_em: { type: DataTypes.DATE },
  usuario_id: { type: DataTypes.INTEGER, unique: true, references: { model: Usuario, key: 'id' } },
  veiculo_id: { type: DataTypes.INTEGER, references: { model: Veiculo, key: 'id' } },
  versao: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
}, { tableName: 'clientes', underscored: true, createdAt: 'created_at', updatedAt: 'updated_at' });
Cliente.belongsTo(Usuario, { as: 'usuario', foreignKey: 'usuario_id', onDelete: 'RESTRICT' });
Cliente.belongsTo(Veiculo, { as: 'veiculo', foreignKey: 'veiculo_id', onDelete: 'RESTRICT' });
module.exports = Cliente;
