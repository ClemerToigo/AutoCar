import { initAdmin, api, showError, el } from './common.js';
const params = new URLSearchParams(location.search);
const id = params.get('id'); const readonly = params.get('modo') === 'ver';
const form = document.querySelector('#record-form'); const fieldset = document.querySelector('#form-fields');
const submit = document.querySelector('#save-record'); const errorBox = document.querySelector('#page-error');
const fields = ['veiculo_id', 'data_avaliacao', 'quilometragem', 'motor', 'carroceria', 'interior', 'pneus', 'valor_estimado', 'status', 'parecer'];
const field = (name) => form.elements.namedItem(name);
let current, vehicles = [];
initAdmin(async (user) => {
  const title = readonly ? 'Visualizar Avaliação' : id ? 'Editar Avaliação' : 'Cadastrar Avaliação';
  document.querySelector('#page-title').textContent = title; document.title = `${title} | AutoCar`;
  const data = await api('/avaliacoes/opcoes'); vehicles = data.veiculos;
  const placeholder = el('option', '', 'Selecionar veículo…'); placeholder.value = ''; field('veiculo_id').replaceChildren(placeholder);
  for (const row of vehicles) { const option = el('option', '', `${row.marca?.nome || ''} ${row.modelo} ${row.ano}`); option.value = row.id; field('veiculo_id').append(option); }
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  field('data_avaliacao').max = today;
  if (id) {
    current = await api(`/avaliacoes/${encodeURIComponent(id)}`);
    for (const name of fields) field(name).value = current[name];
  } else { field('data_avaliacao').value = today; field('status').value = 'PENDENTE'; }
  document.querySelector('#evaluation-author').textContent = current?.avaliador.nome || user.nome;
  if (readonly) { fieldset.disabled = true; submit.hidden = true; document.querySelector('#cancel-record').textContent = 'Voltar'; }
});
field('veiculo_id').addEventListener('change', () => {
  if (!current) { const row = vehicles.find((item) => String(item.id) === field('veiculo_id').value); field('quilometragem').value = row?.quilometragem ?? ''; }
});
form.addEventListener('submit', async (event) => {
  event.preventDefault(); if (readonly || submit.disabled) return;
  errorBox.hidden = true; const body = Object.fromEntries(fields.map((name) => [name, field(name).value]));
  if (current) body.versao = current.versao;
  fieldset.disabled = true; submit.disabled = true; submit.textContent = 'Salvando…';
  try {
    await api(`/avaliacoes${id ? `/${encodeURIComponent(id)}` : ''}`, { method: id ? 'PUT' : 'POST', body });
    location.assign(`/pages/admin/avaliacoes.html?sucesso=${id ? 'atualizado' : 'criado'}`);
  } catch (error) { showError(error); }
  finally { fieldset.disabled = readonly; submit.disabled = false; submit.textContent = 'Salvar avaliação'; }
});
