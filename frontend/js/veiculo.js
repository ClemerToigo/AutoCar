
import { request } from './auth.js';

const params = new URLSearchParams(window.location.search);
const vehicleId = params.get('id');

const status = document.querySelector('#detail-status');
const detail = document.querySelector('#vehicle-detail');
const errorBox = document.querySelector('#detail-error');
const errorMessage = document.querySelector('#detail-error-message');
const mainPhoto = document.querySelector('#detail-photo');
const gallery = document.querySelector('#detail-gallery');

const money = (value) => Number(value).toLocaleString('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

function showError(message) {
  status.textContent = '';
  detail.hidden = true;
  document.querySelector('#interest-section').hidden = true;
  errorMessage.textContent = message;
  errorBox.hidden = false;
}

function photoPath(path) {
  return /^\/media\/[a-f0-9-]{36}\.webp$/.test(path || '')
    ? path
    : '/assets/images/veiculos/sem-foto.svg';
}

function setMainPhoto(path, alt) {
  mainPhoto.src = photoPath(path);
  mainPhoto.alt = alt;
  mainPhoto.addEventListener('error', () => {
    mainPhoto.src = '/assets/images/veiculos/sem-foto.svg';
  }, { once: true });
}

function addSpecification(label, value) {
  const item = document.createElement('div');
  item.className = 'detail-specification';

  const name = document.createElement('span');
  name.textContent = label;

  const content = document.createElement('strong');
  content.textContent = value === null || value === undefined || value === ''
    ? 'Não informado'
    : String(value);

  item.append(name, content);
  return item;
}

function renderVehicle(vehicle) {
  const fullName = `${vehicle.marca?.nome || ''} ${vehicle.modelo || ''}`.trim();
  document.title = `${fullName || 'Detalhes do veículo'} | AutoCar`;

  document.querySelector('#detail-title').textContent = fullName;
  document.querySelector('#detail-category').textContent = vehicle.categoria?.nome || 'Veículo';
  document.querySelector('#detail-description').textContent = vehicle.descricao || 'Entre em contato com a equipe AutoCar para obter mais informações sobre este veículo.';
  document.querySelector('#detail-price').textContent = money(vehicle.preco);

  const photos = [...new Set([vehicle.foto, ...(Array.isArray(vehicle.galeria) ? vehicle.galeria : [])].filter(Boolean))];
  setMainPhoto(photos[0], fullName);
  gallery.replaceChildren();

  photos.slice(0, 7).forEach((path, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `detail-thumbnail${index === 0 ? ' is-selected' : ''}`;
    button.setAttribute('aria-label', `Exibir foto ${index + 1}`);

    const image = document.createElement('img');
    image.src = photoPath(path);
    image.alt = `${fullName}, foto ${index + 1}`;
    image.loading = 'lazy';
    image.addEventListener('error', () => {
      image.src = '/assets/images/veiculos/sem-foto.svg';
    }, { once: true });

    button.append(image);
    button.addEventListener('click', () => {
      setMainPhoto(path, `${fullName}, foto ${index + 1}`);
      gallery.querySelectorAll('.detail-thumbnail').forEach((item) => {
        item.classList.toggle('is-selected', item === button);
      });
    });
    gallery.append(button);
  });

  const specifications = document.querySelector('#detail-specifications');
  specifications.replaceChildren(
    addSpecification('Ano', vehicle.ano),
    addSpecification('Quilometragem', `${Number(vehicle.quilometragem || 0).toLocaleString('pt-BR')} km`),
    addSpecification('Combustível', vehicle.combustivel),
    addSpecification('Câmbio', vehicle.cambio),
    addSpecification('Cor', vehicle.cor),
    addSpecification('Status', vehicle.status === 'DISPONIVEL' ? 'Disponível' : vehicle.status),
  );

  detail.hidden = false;
  document.querySelector('#interest-section').hidden = false;
  status.textContent = '';
}

async function loadVehicle() {
  if (!vehicleId || !/^\d+$/.test(vehicleId)) {
    showError('O endereço não contém um identificador válido de veículo.');
    return;
  }

  try {
    const vehicle = await request(`/veiculos/${encodeURIComponent(vehicleId)}`, { base: '/api/publico', authenticated: false });
    if (vehicle.status !== 'DISPONIVEL') {
      showError('Este veículo não está disponível no momento.');
      return;
    }
    renderVehicle(vehicle);
  } catch (error) {
    showError(error.message || 'Não foi possível carregar os detalhes deste veículo.');
  }
}

document.querySelector('#current-year').textContent = new Date().getFullYear();
document.querySelector('#interest-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget; const submit = document.querySelector('#send-interest');
  if (submit.disabled) return;
  const feedback = document.querySelector('#interest-feedback'); feedback.hidden = true;
  const body = Object.fromEntries(['nome', 'email', 'telefone', 'observacoes'].map((name) => [name, form.elements.namedItem(name).value]));
  body.veiculo_id = vehicleId; body.aceite_privacidade = form.elements.namedItem('aceite_privacidade').checked;
  const fieldset = document.querySelector('#interest-fields'); fieldset.disabled = true; submit.disabled = true; submit.textContent = 'Enviando…';
  try {
    const result = await request('/interesses', { method: 'POST', body, base: '/api/publico', authenticated: false });
    feedback.className = 'message message-success'; feedback.textContent = result.message; form.reset();
  } catch (error) { feedback.className = 'message message-error'; feedback.textContent = error.message; }
  finally { feedback.hidden = false; fieldset.disabled = false; submit.disabled = false; submit.textContent = 'Enviar interesse'; }
});
loadVehicle();
