import { initAdmin, el, money, badge } from './common.js';
import { createList } from './list.js';
const labels = { PENDENTE: 'Pendente', APROVADA: 'Aprovada', REPROVADA: 'Reprovada' };
initAdmin(createList({
  resource: 'avaliacoes', singular: 'avaliação', plural: 'avaliações', feminine: true, formPage: '/pages/admin/avaliacao-form.html', columns: 7, limit: 8,
  labelOf: (row) => `#${row.id} — ${row.veiculo.modelo}`,
  filters: { q: 'search', status: 'filter-status' },
  messages: { criado: 'Avaliação cadastrada com sucesso.', atualizado: 'Avaliação atualizada com sucesso.', excluido: 'Avaliação excluída com sucesso.' },
  render(row) {
    const tr = el('tr'); const status = el('td'); status.append(badge(labels[row.status], row.status === 'APROVADA' ? 'green' : row.status === 'REPROVADA' ? 'red' : 'yellow'));
    const date = new Date(`${row.data_avaliacao}T12:00:00`).toLocaleDateString('pt-BR');
    tr.append(el('td', 'model-cell', `${row.veiculo.marca?.nome || ''} ${row.veiculo.modelo}`.trim()), el('td', '', date), el('td', '', row.avaliador.nome), el('td', '', `${Number(row.quilometragem).toLocaleString('pt-BR')} km`), el('td', 'price-cell', money(row.valor_estimado)), status);
    return tr;
  },
}));
