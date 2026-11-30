import { initAdmin, el, badge, phone } from './common.js';
import { createList } from './list.js';
const labels = { NOVO: 'Novo', EM_CONTATO: 'Em contato', INTERESSADO: 'Interessado', CONVERTIDO: 'Convertido', INATIVO: 'Inativo' };
const origins = { SITE: 'Site', LOJA: 'Loja', TELEFONE: 'Telefone', INDICACAO: 'Indicação', OUTRO: 'Outro' };
initAdmin(createList({
  resource: 'clientes', singular: 'cliente/lead', plural: 'clientes/leads', formPage: '/pages/admin/cliente-form.html', columns: 8, limit: 8,
  filters: { q: 'search', tipo: 'filter-type', status: 'filter-status' },
  messages: { criado: 'Contato cadastrado com sucesso.', atualizado: 'Contato atualizado com sucesso.', excluido: 'Contato excluído com sucesso.' },
  render(row) {
    const tr = el('tr'); const status = el('td'); status.append(badge(labels[row.status], row.status === 'INATIVO' ? 'gray' : row.status === 'CONVERTIDO' ? 'green' : 'blue'));
    const vehicle = row.veiculo ? `${row.veiculo.marca?.nome || ''} ${row.veiculo.modelo}`.trim() : '—';
    tr.append(el('td', 'model-cell', row.nome), el('td', '', row.email), el('td', '', phone(row.telefone)), el('td', '', row.tipo === 'LEAD' ? 'Lead' : 'Cliente'), status, el('td', '', origins[row.origem]), el('td', '', vehicle));
    return tr;
  },
}));
