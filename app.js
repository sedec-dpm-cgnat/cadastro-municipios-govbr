const stateCodes = [11, 12, 13, 14, 15, 16, 17, 21, 22, 23, 24, 25, 26, 27, 28, 29, 31, 32, 33, 35, 41, 42, 43, 50, 51, 52, 53];
const geometryBase = 'https://servicodados.ibge.gov.br/api/v3/malhas';
const indicatedCodes = window.CNM_INDICATED_CODES instanceof Set ? window.CNM_INDICATED_CODES : new Set();
const registeredCodes = new Set(['4314902', '3304557', '3550308', '2611606', '1302603']);
const inProgressCodes = new Set(['3550704']);
let selectedProfile = 'municipal';
let nationalMap = null;
let municipalLayer = null;
let stateLayer = null;
let registeredLayer = null;
let mapDataPromise = null;
let currentMapFilter = 'all';
let currentWizardStep = 1;
const demoMunicipalityCode = '3550704';

const obligationDefinitions = [
  { id: 1, title: 'Instituir órgão municipal de defesa civil', description: 'Comprovar a instituição e o funcionamento do órgão municipal de proteção e defesa civil.' },
  { id: 2, title: 'Mapeamento georreferenciado das áreas suscetíveis', description: 'Anexar mapa com limites georreferenciados das áreas suscetíveis a deslizamentos, inundações bruscas ou processos correlatos.' },
  { id: 3, title: 'Plano de contingência de proteção e defesa civil', description: 'Anexar o plano de contingência municipal no prazo de um ano contado da inclusão no Cadastro Nacional.' },
  { id: 4, title: 'Plano de implantação de obras e serviços', description: 'Registrar o plano de implantação de obras e serviços para a redução de riscos de desastre.' },
  { id: 5, title: 'Mecanismos de controle e fiscalização', description: 'Comprovar mecanismos para evitar edificações em áreas suscetíveis e fiscalizar sua aplicação.' },
  { id: 6, title: 'Carta geotécnica de aptidão à urbanização', description: 'Anexar a carta geotécnica e as diretrizes urbanísticas para novos parcelamentos e uso do solo.' },
  { id: 7, title: 'Atualização anual do Cadastro Nacional', description: 'Registrar anualmente a evolução das ocupações em áreas suscetíveis e manter os dados atualizados.' }
];

const profiles = {
  municipal: {
    title: 'Município',
    scope: 'Município vinculado à identidade autorizada e processos do respectivo código IBGE.',
    copy: 'Inscrição, manifestação, upload da comprovação e acompanhamento das obrigações.',
    permissions: ['Iniciar e editar o cadastro municipal', 'Enviar a comprovação da área de risco', 'Manifestar concordância quando o município for indicado', 'Acompanhar o cadastro e os documentos próprios'],
    workspace: 'municipal'
  },
  estadual: {
    title: 'Estado',
    scope: 'Municípios do estado autorizado e demandas de apoio regional.',
    copy: 'Acompanhamento regional, orientação técnica e consulta a indicadores agregados.',
    permissions: ['Consultar municípios do estado vinculado', 'Acompanhar inscrições e documentos regionais', 'Registrar apoio técnico e encaminhamentos', 'Exportar relatórios do escopo estadual'],
    workspace: 'readonly'
  },
  federal: {
    title: 'União',
    scope: 'Base nacional conforme unidade administrativa e transações concedidas.',
    copy: 'Gestão nacional das indicações, efetivação, publicação e administração do cadastro.',
    permissions: ['Gerenciar listas técnicas e fontes de referência', 'Efetivar inscrições conforme as regras do serviço', 'Publicar dados públicos e relatórios nacionais', 'Administrar perfis operacionais autorizados'],
    workspace: 'readonly'
  },
  controle: {
    title: 'Controle e fiscalização',
    scope: 'Dados públicos e, mediante autorização formal, trilhas de auditoria do escopo concedido.',
    copy: 'Consulta, auditoria e exportação sem permissão para alterar documentos ou situações cadastrais.',
    permissions: ['Consultar mapa e listas públicas', 'Consultar trilhas de auditoria autorizadas', 'Exportar evidências e relatórios de fiscalização', 'Solicitar informação complementar sem editar o cadastro'],
    workspace: 'readonly'
  }
};

function $(selector) { return document.querySelector(selector); }
function $$(selector) { return [...document.querySelectorAll(selector)]; }

function scrollToSection(id) {
  const target = document.getElementById(id);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  $$('.nav-link').forEach(link => link.classList.toggle('active', link.dataset.scroll === id));
}

function openModal(title, copy) {
  $('#modal-title').textContent = title;
  $('#modal-copy').textContent = copy;
  $('#demo-modal').hidden = false;
  $('#modal-ok').focus();
}

function closeModal() { $('#demo-modal').hidden = true; }

function wizardRequirements(step = currentWizardStep) {
  const requirements = [];
  if (!$('#municipal-responsible-name').value.trim()) requirements.push('aguarde a identificação do usuário autenticado');
  if (!$('#municipal-responsible-role').value.trim()) requirements.push('informe a função/cargo do responsável pelo cadastro');
  if (step >= 1 && !$('#formal-act-file').files.length) requirements.push('anexe o ato formal de designação do representante');
  if (step >= 2 && !$('#risk-file').files.length) requirements.push('anexe o arquivo de comprovação da área de risco');
  if (step >= 3 && indicatedCodes.has(demoMunicipalityCode) && !$('#attestation').checked) requirements.push('marque o atesto de concordância com a indicação técnica');
  return { valid: requirements.length === 0, requirements };
}

function updateWizardIndicator() {
  const labels = { 1: 'Em andamento', 2: 'Em andamento', 3: 'Em andamento', 4: 'Pronto para efetivação' };
  $$('[data-wizard-indicator]').forEach(item => {
    const step = Number(item.dataset.wizardIndicator);
    item.classList.toggle('step-complete', step < currentWizardStep);
    item.classList.toggle('step-current', step === currentWizardStep);
    item.classList.toggle('step-pending', step > currentWizardStep);
    const status = item.querySelector('small');
    if (status) status.textContent = step < currentWizardStep ? 'Concluída' : step === currentWizardStep ? labels[step] : 'Pendente';
  });
  $('#wizard-status').textContent = currentWizardStep === 4 ? 'Pronto para efetivação' : 'Em preenchimento';
}

function updateReviewSummary() {
  const formalFiles = [...$('#formal-act-file').files];
  const files = [...$('#risk-file').files];
  const formalFileLabel = formalFiles.length ? formalFiles.map(file => file.name).join(', ') : 'Nenhum arquivo';
  const fileLabel = files.length ? files.map(file => file.name).join(', ') : 'Nenhum arquivo';
  $('#manifestation-formal-act-name').textContent = formalFileLabel;
  $('#manifestation-file-name').textContent = fileLabel;
  $('#review-formal-act').innerHTML = `<span aria-hidden="true">${formalFiles.length ? '✓' : '!'}</span> ${formalFiles.length ? 'Ato formal de designação anexado' : 'Ato formal de designação pendente'}`;
  $('#review-file').innerHTML = `<span aria-hidden="true">${files.length ? '✓' : '!'}</span> ${files.length ? 'Arquivo de comprovação anexado' : 'Arquivo de comprovação pendente'}`;
  const responsibleName = $('#municipal-responsible-name').value.trim();
  const responsibleRole = $('#municipal-responsible-role').value.trim();
  $('#review-responsible').innerHTML = `<span aria-hidden="true">${responsibleName ? '✓' : '!'}</span> ${responsibleName ? 'Nome do responsável identificado pelo gov.br' : 'Nome do responsável pendente'}`;
  $('#review-role').innerHTML = `<span aria-hidden="true">${responsibleRole ? '✓' : '!'}</span> ${responsibleRole ? 'Função/cargo do responsável informado' : 'Função/cargo do responsável pendente'}`;
  const attestationRequired = indicatedCodes.has(demoMunicipalityCode);
  $('#review-attestation').hidden = !attestationRequired;
  if (attestationRequired) $('#review-attestation').innerHTML = `<span aria-hidden="true">${$('#attestation').checked ? '✓' : '!'}</span> ${$('#attestation').checked ? 'Manifestação prévia registrada' : 'Manifestação prévia pendente'}`;
}

function updateWizardValidation(show = false, step = currentWizardStep) {
  const result = wizardRequirements(step);
  const identificationBox = $('#identification-validation');
  const wizardBox = $('#wizard-validation');
  identificationBox.hidden = true;
  wizardBox.hidden = true;
  if (!show || result.valid) {
    return result;
  }
  const box = step === 1 ? identificationBox : step === 3 ? null : wizardBox;
  const copy = step === 1 ? $('#identification-validation-copy') : $('#wizard-validation-copy');
  if (!box) return result;
  copy.textContent = `Para continuar, ${result.requirements.join('; ')}.`;
  box.hidden = false;
  return result;
}

function setWizardStep(step) {
  currentWizardStep = step;
  $$('[data-wizard-panel]').forEach(panel => { panel.hidden = Number(panel.dataset.wizardPanel) !== step; });
  updateWizardIndicator();
  updateReviewSummary();
  updateWizardValidation(false);
}

function obligationStatusLabel(value) {
  return { 'not-started': 'Não iniciado', 'in-progress': 'Em andamento', complete: 'Concluído' }[value] || 'Não iniciado';
}

function renderObligationCards() {
  const list = $('#obligation-list');
  list.innerHTML = obligationDefinitions.map(obligation => `<article class="obligation-card br-card" data-obligation-id="${obligation.id}">
    <div class="obligation-card-head"><div class="obligation-number" aria-hidden="true">${obligation.id}</div><div class="obligation-title"><h4>${obligation.title}</h4><p>${obligation.description}</p></div><span class="br-tag neutral-tag obligation-status">Não iniciado</span></div>
    <div class="obligation-fields"><div class="br-upload obligation-upload"><label class="upload-label" for="obligation-file-${obligation.id}">Documento comprobatório</label><input class="upload-input obligation-file" id="obligation-file-${obligation.id}" data-obligation-id="${obligation.id}" type="file" accept=".pdf,.zip,.geojson,.json,.shp,.gpkg,.doc,.docx,.odt" /><p class="upload-hint">Anexe PDF, ZIP ou formato geoespacial compatível. O documento ficará vinculado à obrigação e à versão do cadastro.</p><button class="br-button secondary small demo-file-button" type="button" data-obligation-demo="${obligation.id}">Usar arquivo demonstrativo</button><div class="file-list obligation-file-list" aria-live="polite"></div></div><div class="obligation-controls"><div class="br-input"><label for="obligation-state-${obligation.id}">Situação</label><select id="obligation-state-${obligation.id}" class="obligation-state" data-obligation-id="${obligation.id}"><option value="not-started">Não iniciado</option><option value="in-progress">Em andamento</option><option value="complete">Concluído</option></select></div><div class="br-input"><label for="obligation-note-${obligation.id}">Observação</label><textarea id="obligation-note-${obligation.id}" rows="3" placeholder="Inclua prazo, responsável ou observação relevante."></textarea></div></div></div>
  </article>`).join('');
}

function updateObligationSummary() {
  const states = $$('.obligation-state').map(select => select.value);
  const complete = states.filter(value => value === 'complete').length;
  const progress = states.filter(value => value === 'in-progress').length;
  $('#obligations-complete').textContent = `${complete}/7`;
  $('#obligations-progress').textContent = String(progress);
  $('#obligations-pending').textContent = String(states.filter(value => value === 'not-started').length);
  $$('.obligation-card').forEach(card => {
    const select = card.querySelector('.obligation-state');
    const status = card.querySelector('.obligation-status');
    const value = select.value;
    status.textContent = obligationStatusLabel(value);
    status.className = `br-tag obligation-status ${value === 'complete' ? 'success-tag' : value === 'in-progress' ? 'info-tag' : 'neutral-tag'}`;
  });
}

function setDemoObligationFile(id) {
  const input = $(`#obligation-file-${id}`);
  const definition = obligationDefinitions.find(item => item.id === id);
  const demoFile = new File([`Arquivo demonstrativo da obrigação: ${definition.title}.`], `obrigacao-${String(id).padStart(2, '0')}-demo.pdf`, { type: 'application/pdf' });
  const transfer = new DataTransfer();
  transfer.items.add(demoFile);
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function setupObligations() {
  renderObligationCards();
  $$('.obligation-file').forEach(input => input.addEventListener('change', event => {
    const files = [...event.target.files];
    const list = event.target.closest('.obligation-upload').querySelector('.obligation-file-list');
    list.textContent = files.length ? files.map(file => `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)} MB`).join(' | ') : '';
  }));
  $$('[data-obligation-demo]').forEach(button => button.addEventListener('click', () => setDemoObligationFile(Number(button.dataset.obligationDemo))));
  $$('.obligation-state').forEach(select => select.addEventListener('change', updateObligationSummary));
  updateObligationSummary();
}

function openObligationsPanel() {
  $('#submission-confirmation').hidden = true;
  $('#obligations-workspace').hidden = false;
  $('#municipal-workspace-title').textContent = 'Acompanhamento do município cadastrado';
  $('#municipal-workspace-copy').textContent = 'Consulte e atualize as obrigações previstas para o município após a efetivação do cadastro.';
  $('#wizard-status').textContent = 'Cadastro efetivado';
  updateObligationSummary();
  $('#obligations-workspace').focus();
}

function updateManifestationAction() {
  $('#next-review').disabled = indicatedCodes.has(demoMunicipalityCode) && !$('#attestation').checked;
}

function resetMunicipalWizard() {
  $('#municipal-wizard').hidden = false;
  $('#submission-confirmation').hidden = true;
  $('#obligations-workspace').hidden = true;
  $('#municipal-workspace-title').textContent = 'Cadastro inicial em quatro etapas';
  $('#municipal-workspace-copy').textContent = 'Fluxo desenhado com o componente Wizard do Design System. Avance somente quando os requisitos da etapa estiverem atendidos.';
  $('#municipal-responsible-name').value = 'Usuário autenticado (simulação)';
  $('#municipal-responsible-role').value = '';
  $('#formal-act-file').value = '';
  $('#risk-file').value = '';
  $('#formal-act-file-list').textContent = '';
  $('#file-list').textContent = '';
  $('#attestation').checked = false;
  updateManifestationAction();
  setWizardStep(1);
}

function setupMunicipalWizard() {
  const attestationBox = $('#attestation-box');
  const nonIndicatedMessage = $('#non-indicated-message');
  const isIndicated = indicatedCodes.has(demoMunicipalityCode);
  attestationBox.hidden = !isIndicated;
  nonIndicatedMessage.hidden = isIndicated;
  $('#next-identification').addEventListener('click', () => {
    const result = updateWizardValidation(true, 1);
    if (!result.valid) return;
    setWizardStep(2);
  });
  $('#next-step').addEventListener('click', () => {
    const result = updateWizardValidation(true, 2);
    if (!result.valid) return;
    setWizardStep(3);
  });
  $('#previous-identification').addEventListener('click', () => setWizardStep(1));
  $('#previous-step').addEventListener('click', () => setWizardStep(2));
  $('#next-review').addEventListener('click', () => {
    const result = updateWizardValidation(true, 3);
    if (!result.valid) return;
    setWizardStep(4);
  });
  $('#previous-review').addEventListener('click', () => setWizardStep(3));
  $('#reset-demo').addEventListener('click', resetMunicipalWizard);
  $('#restart-after-submit').addEventListener('click', resetMunicipalWizard);
  $('#open-obligations').addEventListener('click', openObligationsPanel);
  $('#return-public-after-submit').addEventListener('click', () => { $('#workspace').hidden = true; scrollToSection('transparencia'); });
  $('#back-confirmation').addEventListener('click', () => { $('#obligations-workspace').hidden = true; $('#submission-confirmation').hidden = false; $('#wizard-status').textContent = 'Cadastro efetivado'; $('#submission-confirmation').focus(); });
  $('#back-public-after-obligations').addEventListener('click', () => { $('#workspace').hidden = true; scrollToSection('transparencia'); });
  $('#save-obligations-demo').addEventListener('click', () => openModal('Atualização salva', 'A simulação atualizou somente a interface. Na versão integrada, cada documento, situação e observação será versionado com data, usuário, hash e trilha de auditoria.'));
  $('#municipal-responsible-role').addEventListener('input', () => { updateWizardValidation(false); updateReviewSummary(); });
  $('#attestation').addEventListener('change', () => { updateWizardValidation(false); updateManifestationAction(); });
  updateManifestationAction();
  setWizardStep(1);
}

function setupShell() {
  $$('[data-scroll]').forEach(button => button.addEventListener('click', event => {
    event.preventDefault();
    scrollToSection(button.dataset.scroll);
  }));
  $('#header-public').addEventListener('click', () => scrollToSection('transparencia'));
  $('#header-login').addEventListener('click', () => scrollToSection('acesso'));
  $('#menu-button').addEventListener('click', () => {
    const nav = $('#main-nav');
    const isOpen = nav.classList.toggle('open');
    $('#menu-button').setAttribute('aria-expanded', String(isOpen));
  });
  $('#accessibility-button').addEventListener('click', () => openModal('Acessibilidade', 'A nova versão usa foco visível, navegação por teclado, labels associados, mensagens semânticas e contraste conforme as orientações do Design System Gov.br.'));
  $('#modal-close').addEventListener('click', closeModal);
  $('#modal-ok').addEventListener('click', closeModal);
  $('.modal-scrim').addEventListener('click', closeModal);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeModal(); });
}

function setupProfiles() {
  const requestedProfile = new URLSearchParams(window.location.search).get('perfil');
  if (requestedProfile && profiles[requestedProfile]) selectedProfile = requestedProfile;
  $('#govbr-login').addEventListener('click', () => {
    const profile = profiles[selectedProfile];
    $('#workspace').hidden = false;
    $('#workspace-role').textContent = `Perfil identificado pelo S2ID: ${profile.title}`;
    $('#workspace-scope').textContent = profile.scope;
    $('#workspace-title').textContent = `Área de trabalho · ${profile.title}`;
    $('#workspace-copy').textContent = profile.copy;
    $('#permission-list').innerHTML = profile.permissions.map(item => `<li>${item}</li>`).join('');
    $('#municipal-workspace').hidden = profile.workspace !== 'municipal';
    $('#readonly-workspace').hidden = profile.workspace === 'municipal';
    $('#readonly-title').textContent = `Visão de acompanhamento · ${profile.title}`;
    $('#readonly-copy').textContent = profile.copy;
    if (profile.workspace === 'municipal') setWizardStep(1);
    $('#workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('#municipal-responsible-name').value = 'Usuário autenticado (simulação)';
    openModal('Identidade gov.br reconhecida', `Na implementação, o Login Único gov.br retornará a identidade e o S2ID aplicará o perfil ${profile.title} com o escopo autorizado. Esta demonstração abriu a área de trabalho correspondente à identidade simulada.`);
  });
  $('#back-public').addEventListener('click', () => { $('#workspace').hidden = true; scrollToSection('transparencia'); });
  $('#save-demo').addEventListener('click', () => openModal('Rascunho salvo', 'O protótipo não envia dados. Na versão integrada, o rascunho será persistido com usuário, município, versão do arquivo e trilha de auditoria.'));
  $('#submit-demo').addEventListener('click', () => {
    const result = updateWizardValidation(true, 4);
    if (!result.valid) {
      const firstStep = !$('#municipal-responsible-name').value.trim() || !$('#municipal-responsible-role').value.trim() || !$('#formal-act-file').files.length ? 1 : !$('#risk-file').files.length ? 2 : 3;
      setWizardStep(firstStep);
      updateWizardValidation(true, firstStep);
      return;
    }
    $('#wizard-status').textContent = 'Cadastro efetivado';
    $('#municipal-wizard').hidden = true;
    $('#submission-confirmation').hidden = false;
    $('#submission-confirmation').focus();
  });
  $('#export-role-data').addEventListener('click', () => openModal('Exportação controlada', 'A API deverá aplicar o mesmo escopo do perfil antes de gerar CSV, GeoJSON ou relatório.'));
  setupMunicipalWizard();
}

function setupUpload() {
  const updateSelectedFile = (event, listId) => {
    const files = [...event.target.files];
    $(`#${listId}`).textContent = files.length ? files.map(file => `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)} MB`).join(' | ') : '';
    updateWizardValidation(false);
    updateReviewSummary();
  };
  $('#risk-file').addEventListener('change', event => updateSelectedFile(event, 'file-list'));
  $('#formal-act-file').addEventListener('change', event => updateSelectedFile(event, 'formal-act-file-list'));
  $('#use-demo-file').addEventListener('click', () => {
    const demoFile = new File(['Arquivo demonstrativo do inventário de áreas de risco.'], 'comprovacao-area-risco-demo.zip', { type: 'application/zip' });
    const transfer = new DataTransfer();
    transfer.items.add(demoFile);
    $('#risk-file').files = transfer.files;
    $('#risk-file').dispatchEvent(new Event('change', { bubbles: true }));
  });
  $('#use-demo-formal-act').addEventListener('click', () => {
    const demoFile = new File(['Ato formal demonstrativo de designação do representante municipal.'], 'ato-designacao-representante-demo.pdf', { type: 'application/pdf' });
    const transfer = new DataTransfer();
    transfer.items.add(demoFile);
    $('#formal-act-file').files = transfer.files;
    $('#formal-act-file').dispatchEvent(new Event('change', { bubbles: true }));
  });
  $('#download-demo').addEventListener('click', () => {
    const csv = '\ufeffcodigo_ibge,municipio,uf,situacao\n4314902,Porto Alegre,RS,Cadastrado\n3304557,Rio de Janeiro,RJ,Cadastrado\n3550308,São Paulo,SP,Cadastrado\n2611606,Recife,PE,Cadastrado\n1302603,Manaus,AM,Cadastrado\n';
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'cadastro-nacional-recorte-demonstrativo.csv'; link.click(); URL.revokeObjectURL(url);
  });
}

function requestJson(url) {
  return fetch(url, { mode: 'cors' }).then(response => {
    if (!response.ok) throw new Error(`Resposta ${response.status} em ${url}`);
    return response.json();
  });
}

function featureCode(feature) { return String(feature?.properties?.codarea || feature?.properties?.CD_MUN || feature?.id || '').replace(/\.0$/, ''); }
function featureStatus(code) {
  if (registeredCodes.has(code)) return 'registered';
  if (inProgressCodes.has(code)) return 'in-progress';
  if (indicatedCodes.has(code)) return 'indicated';
  return 'other';
}
function statusLabel(status) { return { registered: 'Cadastrado · hachura vermelha', indicated: 'Indicado · poligonal vermelha', 'in-progress': 'Em preenchimento', other: 'Não indicado · contorno preto' }[status]; }

async function loadMapData() {
  if (mapDataPromise) return mapDataPromise;
  mapDataPromise = (async () => {
    const namesPromise = requestJson('https://servicodados.ibge.gov.br/api/v1/localidades/municipios');
    const municipalities = [];
    const states = [];
    for (let index = 0; index < stateCodes.length; index += 5) {
      const batch = stateCodes.slice(index, index + 5);
      const [municipalityResults, stateResults] = await Promise.all([
        Promise.all(batch.map(code => requestJson(`${geometryBase}/estados/${code}?formato=application/vnd.geo+json&resolucao=2&intrarregiao=municipio`))),
        Promise.all(batch.map(code => requestJson(`${geometryBase}/estados/${code}?formato=application/vnd.geo+json&resolucao=2`)))
      ]);
      municipalityResults.forEach(item => municipalities.push(...(item.features || [])));
      stateResults.forEach(item => states.push(...(item.features || [])));
    }
    const names = await namesPromise;
    const metadata = new Map((Array.isArray(names) ? names : []).map(item => [String(item.id), { name: item.nome, uf: item.microrregiao?.mesorregiao?.UF?.sigla || '' }]));
    return { municipalities, states, metadata };
  })();
  return mapDataPromise;
}

function mapStyle(feature, filter = 'all') {
  const status = featureStatus(featureCode(feature));
  const filtered = filter === 'indicated' ? !['indicated', 'registered'].includes(status) : filter === 'registered' ? status !== 'registered' : filter === 'other' ? status !== 'other' : false;
  if (filtered) return { color: '#aeb4ba', weight: .35, opacity: .5, fillColor: '#fff', fillOpacity: 0 };
  if (status === 'registered') return { color: '#991b1b', weight: 2.1, opacity: 1, fillColor: '#ffd8d4', fillOpacity: .5 };
  if (status === 'indicated') return { color: '#b42318', weight: 1.5, opacity: 1, fillColor: '#fff4f2', fillOpacity: .08 };
  if (status === 'in-progress') return { color: '#bd7520', weight: 1.6, opacity: 1, fillColor: '#fff6df', fillOpacity: .25 };
  return { color: '#111827', weight: .55, opacity: .72, fillColor: '#fff', fillOpacity: 0 };
}

function popupContent(feature, metadata) {
  const code = featureCode(feature);
  const item = metadata.get(code) || { name: `Município ${code}`, uf: '' };
  return `<div class="national-map-popup"><strong>${item.name}</strong><small>${item.uf} · IBGE ${code}</small><small>${statusLabel(featureStatus(code))}</small></div>`;
}

function installHatch(renderer) {
  const svg = renderer?._container;
  if (!svg || svg.querySelector('#govbr-red-hatch')) return;
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
  const pattern = document.createElementNS('http://www.w3.org/2000/svg', 'pattern');
  pattern.id = 'govbr-red-hatch'; pattern.setAttribute('width', '9'); pattern.setAttribute('height', '9'); pattern.setAttribute('patternUnits', 'userSpaceOnUse');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', 'M-2,2 L2,-2 M0,9 L9,0 M7,11 L11,7'); path.setAttribute('stroke', '#b42318'); path.setAttribute('stroke-width', '1.35');
  pattern.append(path); defs.append(pattern); svg.insertBefore(defs, svg.firstChild);
}

function applyMapFilter(filter) {
  currentMapFilter = filter;
  $$('[data-map-filter]').forEach(button => button.classList.toggle('active', button.dataset.mapFilter === filter));
  if (!municipalLayer) return;
  municipalLayer.eachLayer(layer => layer.setStyle(mapStyle(layer.feature, filter)));
  if (registeredLayer) registeredLayer.setStyle({ opacity: filter === 'registered' || filter === 'all' || filter === 'other' ? 1 : 0, fillOpacity: filter === 'registered' || filter === 'all' ? .85 : 0 });
}

async function loadNationalMap() {
  const host = $('#national-map');
  if (!host || !window.L) return;
  const loading = document.createElement('div'); loading.className = 'national-map-loading'; loading.innerHTML = '<div><strong>Carregando poligonais oficiais</strong><small>Consultando a malha municipal e os limites estaduais do IBGE. A indicação técnica será desenhada em vermelho.</small></div>'; host.append(loading);
  nationalMap = L.map(host, { preferCanvas: true, minZoom: 3, maxZoom: 10, zoomControl: true, attributionControl: true }).setView([-14.2, -51.9], 4);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, opacity: .2, attribution: '&copy; OpenStreetMap · malha IBGE' }).addTo(nationalMap);
  try {
    const data = await loadMapData();
    municipalLayer = L.geoJSON({ type: 'FeatureCollection', features: data.municipalities }, { renderer: L.canvas({ padding: .35 }), style: feature => mapStyle(feature, currentMapFilter), onEachFeature: (feature, layer) => { layer.bindPopup(popupContent(feature, data.metadata)); layer.on({ mouseover: event => event.target.setStyle({ weight: Math.max(mapStyle(feature, currentMapFilter).weight + .5, 1.1) }), mouseout: event => event.target.setStyle(mapStyle(feature, currentMapFilter)) }); } }).addTo(nationalMap);
    stateLayer = L.geoJSON({ type: 'FeatureCollection', features: data.states }, { renderer: L.canvas({ padding: .35 }), style: { color: '#27364b', weight: 1.35, opacity: .76, fill: false, fillOpacity: 0 }, interactive: false }).addTo(nationalMap);
    const registeredFeatures = data.municipalities.filter(feature => registeredCodes.has(featureCode(feature)));
    const hatchRenderer = L.svg({ padding: .5 });
    registeredLayer = L.geoJSON({ type: 'FeatureCollection', features: registeredFeatures }, { renderer: hatchRenderer, style: { color: '#991b1b', weight: 2.1, opacity: 1, fillColor: 'url(#govbr-red-hatch)', fillOpacity: .85 }, onEachFeature: (feature, layer) => layer.bindPopup(popupContent(feature, data.metadata)) }).addTo(nationalMap);
    installHatch(hatchRenderer); applyMapFilter('all');
    const bounds = municipalLayer.getBounds(); if (bounds.isValid()) nationalMap.fitBounds(bounds, { padding: [16, 16], maxZoom: 5 });
    loading.remove(); nationalMap.invalidateSize();
  } catch (error) {
    loading.innerHTML = '<div><strong>A malha oficial não respondeu</strong><small>A lista pública continua disponível. Tente atualizar a página ou consulte a fonte IBGE diretamente.</small></div>';
    console.warn('Mapa nacional indisponível', error);
  }
}

function setupMapControls() { $$('[data-map-filter]').forEach(button => button.addEventListener('click', () => applyMapFilter(button.dataset.mapFilter))); }

document.addEventListener('DOMContentLoaded', () => { setupShell(); setupProfiles(); setupUpload(); setupObligations(); setupMapControls(); loadNationalMap(); });
