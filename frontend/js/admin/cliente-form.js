import { initAdmin, api, showError, el } from './common.js';
const params = new URLSearchParams(location.search);
const id = params.get('id'); const readonly = params.get('modo') === 'ver';
const form = document.querySelector('#record-form'); const fieldset = document.querySelector('#form-fields');
const submit = document.querySelector('#save-record'); const errorBox = document.querySelector('#page-error');
const fields = ['nome', 'email', 'telefone', 'cpf', 'tipo', 'status', 'origem', 'usuario_id', 'veiculo_id', 'observacoes'];
const field = (name) => form.elements.namedItem(name);
let current;
function options(name, rows, label) {
  const placeholder = el('option', '', 'Não vincular'); placeholder.value = ''; field(name).replaceChildren(placeholder);
  for (const row of rows) { const option = el('option', '', label(row)); option.value = row.id; field(name).append(option); }
}
initAdmin(async () => {
  const title = readonly ? 'Visualizar Cliente/Lead' : id ? 'Editar Cliente/Lead' : 'Cadastrar Cliente/Lead';
  document.querySelector('#page-title').textContent = title; document.title = `${title} | AutoCar`;
  const data = await api('/clientes/opcoes');
  if (id) current = await api(`/clientes/${encodeURIComponent(id)}`);
  if (current?.usuario && !data.usuarios.some((row) => row.id === current.usuario.id)) data.usuarios.push({ ...current.usuario, email: current.usuario.login });
  options('usuario_id', data.usuarios, (row) => `${row.nome} (${row.email})`);
  options('veiculo_id', data.veiculos, (row) => `${row.marca?.nome || ''} ${row.modelo} ${row.ano}`);
  if (current) for (const name of fields) field(name).value = current[name] ?? '';
  else { field('tipo').value = 'LEAD'; field('status').value = 'NOVO'; field('origem').value = 'LOJA'; }
  if (readonly) { fieldset.disabled = true; submit.hidden = true; document.querySelector('#cancel-record').textContent = 'Voltar'; }
});
form.addEventListener('submit', async (event) => {
  event.preventDefault(); if (readonly || submit.disabled) return;
  errorBox.hidden = true; const body = Object.fromEntries(fields.map((name) => [name, field(name).value]));
  if (current) body.versao = current.versao;
  fieldset.disabled = true; submit.disabled = true; submit.textContent = 'Salvando…';
  try {
    await api(`/clientes${id ? `/${encodeURIComponent(id)}` : ''}`, { method: id ? 'PUT' : 'POST', body });
    location.assign(`/pages/admin/clientes.html?sucesso=${id ? 'atualizado' : 'criado'}`);
  } catch (error) { showError(error); }
  finally { fieldset.disabled = readonly; submit.disabled = false; submit.textContent = 'Salvar contato'; }
});
