const { DataTypes } = require('sequelize');
const database = require('../config/database');
const Usuario = require('./usuario.model');
const Veiculo = require('./veiculo.model');

const Avaliacao = database.define('Avaliacao', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  veiculo_id: { type: DataTypes.INTEGER, allowNull: false, references: { model: Veiculo, key: 'id' } },
  avaliador_id: { type: DataTypes.INTEGER, allowNull: false, references: { model: Usuario, key: 'id' } },
  data_avaliacao: { type: DataTypes.DATEONLY, allowNull: false },
  quilometragem: { type: DataTypes.INTEGER, allowNull: false },
  motor: { type: DataTypes.STRING(20), allowNull: false },
  carroceria: { type: DataTypes.STRING(20), allowNull: false },
  interior: { type: DataTypes.STRING(20), allowNull: false },
  pneus: { type: DataTypes.STRING(20), allowNull: false },
  valor_estimado: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'PENDENTE' },
  parecer: { type: DataTypes.TEXT, allowNull: false },
  versao: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
}, { tableName: 'avaliacoes', underscored: true, createdAt: 'created_at', updatedAt: 'updated_at' });
Avaliacao.belongsTo(Veiculo, { as: 'veiculo', foreignKey: 'veiculo_id', onDelete: 'RESTRICT' });
Avaliacao.belongsTo(Usuario, { as: 'avaliador', foreignKey: 'avaliador_id', onDelete: 'RESTRICT' });
module.exports = Avaliacao;
