const FIELD_DATABASE = 'logpulse_102';
const REGISTER_NUMBER = 102;
const GENERATED_RECORDS = 5000 + 100 * (REGISTER_NUMBER % 50);
const DRAFT_INTERVAL_MS = (2 + (REGISTER_NUMBER % 4)) * 1000;
const INCIDENT_PAGE_SIZE = 10;
const FIELD_SETTINGS_KEY = 'logpulse-field-settings';
const FIELD_DRAFT_KEY = 'logpulse-field-draft';
const DEFAULT_FIELD_SETTINGS = {
  radiusMeters: 152,
  defaultCategory: '5xx',
  palette: 'signal',
  impactThresholdMinutes: 30
};
const INCIDENT_CATEGORIES = ['5xx', 'latency', 'availability', 'capacity', 'other'];
const CATEGORY_LABELS = {
  '5xx': '5xx errors',
  latency: 'Latency',
  availability: 'Availability',
  capacity: 'Capacity',
  other: 'Other'
};
const fieldState = {
  database: null,
  settings: { ...DEFAULT_FIELD_SETTINGS },
  records: [],
  filteredRecords: [],
  recordPage: 1,
  selectedRecordId: null,
  analysis: null,
  activeWorker: null,
  rejectWorker: null,
  lastLocation: null,
  hitTargets: []
};

const fieldElement = (selector) => document.querySelector(selector);
const fieldStatus = (selector, message) => {
  const element = fieldElement(selector);
  if (element) element.textContent = message;
};

function escapeFieldText(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  })[character]);
}

function openFieldDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }

    const request = indexedDB.open(FIELD_DATABASE, 2);
    request.onupgradeneeded = (event) => {
      const database = request.result;
      let store;
      if (!database.objectStoreNames.contains('incidents')) {
        store = database.createObjectStore('incidents', { keyPath: 'id', autoIncrement: true });
        store.createIndex('by_timestamp', 'timestamp');
      } else {
        store = request.transaction.objectStore('incidents');
      }
      if (event.oldVersion < 2 && !store.indexNames.contains('by_category')) {
        store.createIndex('by_category', 'category');
      }
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error || new Error('Unable to open the incident database.'));
    request.onblocked = () => reject(new Error('Incident database upgrade is blocked by another open tab.'));
  });
}

function runFieldTransaction(mode, action) {
  return new Promise((resolve, reject) => {
    if (!fieldState.database) {
      reject(new Error('The incident database is not ready.'));
      return;
    }
    let result;
    let failed = false;
    let transaction;
    try {
      transaction = fieldState.database.transaction('incidents', mode);
      action(transaction.objectStore('incidents'), (value) => { result = value; });
    } catch (error) {
      reject(error);
      return;
    }
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => {
      failed = true;
      reject(transaction.error || new Error('The incident database transaction failed.'));
    };
    transaction.onabort = () => {
      if (!failed) reject(transaction.error || new Error('The incident database transaction was aborted.'));
    };
  });
}

function addFieldIncident(record) {
  return runFieldTransaction('readwrite', (store, setResult) => {
    const request = store.add(record);
    request.onsuccess = () => setResult(request.result);
    request.onerror = () => {};
  });
}

function updateFieldIncident(record) {
  return runFieldTransaction('readwrite', (store, setResult) => {
    const request = store.put(record);
    request.onsuccess = () => setResult(request.result);
    request.onerror = () => {};
  });
}

function deleteFieldIncident(id) {
  return runFieldTransaction('readwrite', (store) => {
    const request = store.delete(id);
    request.onerror = () => {};
  });
}

function readFieldRecords() {
  return new Promise((resolve, reject) => {
    const records = [];
    let transaction;
    try {
      transaction = fieldState.database.transaction('incidents', 'readonly');
      const cursorRequest = transaction.objectStore('incidents')
        .index('by_timestamp').openCursor(null, 'prev');
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (cursor) {
          records.push(cursor.value);
          cursor.continue();
        }
      };
      cursorRequest.onerror = () => reject(cursorRequest.error || new Error('Unable to read incident records.'));
    } catch (error) {
      reject(error);
      return;
    }
    transaction.oncomplete = () => resolve(records.sort((first, second) => second.timestamp - first.timestamp));
    transaction.onerror = () => reject(transaction.error || new Error('Unable to read incident records.'));
    transaction.onabort = () => reject(transaction.error || new Error('Incident record lookup was aborted.'));
  });
}

function queryFieldRecords(category, fromValue, toValue) {
  return new Promise((resolve, reject) => {
    const records = [];
    let range = null;
    let indexName = 'by_timestamp';
    let direction = 'prev';
    try {
      if (fromValue || toValue) {
        const start = fromValue ? new Date(`${fromValue}T00:00:00`).getTime() : -Infinity;
        const end = toValue ? new Date(`${toValue}T23:59:59.999`).getTime() : Infinity;
        if (start > end) throw new Error('The start date must be on or before the end date.');
        range = fromValue && toValue
          ? IDBKeyRange.bound(start, end)
          : fromValue ? IDBKeyRange.lowerBound(start) : IDBKeyRange.upperBound(end);
      }
      if (category && !fromValue && !toValue) {
        indexName = 'by_category';
        range = IDBKeyRange.only(category);
        direction = 'next';
      }
      const transaction = fieldState.database.transaction('incidents', 'readonly');
      const cursorRequest = transaction.objectStore('incidents').index(indexName).openCursor(range, direction);
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) return;
        if (!category || cursor.value.category === category) records.push(cursor.value);
        cursor.continue();
      };
      cursorRequest.onerror = () => reject(cursorRequest.error || new Error('Unable to filter incident records.'));
      transaction.oncomplete = () => resolve(records.sort((first, second) => second.timestamp - first.timestamp));
      transaction.onerror = () => reject(transaction.error || new Error('Unable to filter incident records.'));
      transaction.onabort = () => reject(transaction.error || new Error('Incident filtering was aborted.'));
    } catch (error) {
      reject(error);
    }
  });
}

function validateFieldSettings(candidate) {
  const categories = INCIDENT_CATEGORIES;
  return {
    radiusMeters: Math.min(1000, Math.max(50, Number(candidate.radiusMeters) || DEFAULT_FIELD_SETTINGS.radiusMeters)),
    defaultCategory: categories.includes(candidate.defaultCategory) ? candidate.defaultCategory : DEFAULT_FIELD_SETTINGS.defaultCategory,
    palette: candidate.palette === 'contrast' ? 'contrast' : 'signal',
    impactThresholdMinutes: Math.max(1, Number(candidate.impactThresholdMinutes) || DEFAULT_FIELD_SETTINGS.impactThresholdMinutes)
  };
}

function loadFieldSettings() {
  try {
    const saved = localStorage.getItem(FIELD_SETTINGS_KEY);
    if (saved) fieldState.settings = validateFieldSettings(JSON.parse(saved));
  } catch (error) {
    console.error('Unable to restore incident settings', error);
    fieldStatus('#incident-settings-status', 'Saved settings could not be read; defaults are active.');
  }
  applyFieldSettings();
}

function applyFieldSettings() {
  fieldElement('#incident-radius').value = fieldState.settings.radiusMeters;
  fieldElement('#incident-default-category').value = fieldState.settings.defaultCategory;
  fieldElement('#incident-palette').value = fieldState.settings.palette;
  fieldElement('#incident-alert-threshold').value = fieldState.settings.impactThresholdMinutes;
  if (!fieldElement('#incident-id').value) {
    fieldElement('#incident-category').value = fieldState.settings.defaultCategory;
  }
}

function saveFieldSettings(event) {
  event.preventDefault();
  const settings = validateFieldSettings({
    radiusMeters: fieldElement('#incident-radius').value,
    defaultCategory: fieldElement('#incident-default-category').value,
    palette: fieldElement('#incident-palette').value,
    impactThresholdMinutes: fieldElement('#incident-alert-threshold').value
  });
  try {
    localStorage.setItem(FIELD_SETTINGS_KEY, JSON.stringify(settings));
    fieldState.settings = settings;
    applyFieldSettings();
    fieldStatus('#incident-settings-status', 'Settings saved. Re-running the worker with the new radius and alert threshold.');
    if (fieldState.records.length) runIncidentWorkerAnalysis();
  } catch (error) {
    console.error('Unable to save incident settings', error);
    fieldStatus('#incident-settings-status', 'Settings could not be saved in Local Storage.');
  }
}

function resetFieldSettings() {
  try {
    fieldState.settings = { ...DEFAULT_FIELD_SETTINGS };
    localStorage.setItem(FIELD_SETTINGS_KEY, JSON.stringify(fieldState.settings));
    applyFieldSettings();
    fieldStatus('#incident-settings-status', 'Default settings restored.');
    if (fieldState.records.length) runIncidentWorkerAnalysis();
  } catch (error) {
    console.error('Unable to reset incident settings', error);
    fieldStatus('#incident-settings-status', 'Default settings could not be saved.');
  }
}

function getIncidentFormValues() {
  return {
    id: fieldElement('#incident-id').value ? Number(fieldElement('#incident-id').value) : undefined,
    trafficSnapshotJson: fieldElement('#incident-traffic-snapshot').value,
    title: fieldElement('#incident-title').value,
    category: fieldElement('#incident-category').value,
    impactMinutes: fieldElement('#incident-impact').value,
    notes: fieldElement('#incident-notes').value,
    latitude: fieldElement('#incident-latitude').value,
    longitude: fieldElement('#incident-longitude').value,
    accuracy: fieldElement('#incident-accuracy').value
  };
}

function saveIncidentDraft() {
  try {
    const draft = getIncidentFormValues();
    const hasContent = Boolean(draft.id || draft.title || draft.impactMinutes || draft.notes ||
      draft.latitude || draft.longitude || draft.accuracy ||
      draft.category !== fieldState.settings.defaultCategory);
    if (!hasContent) {
      sessionStorage.removeItem(FIELD_DRAFT_KEY);
      fieldStatus('#draft-status', 'Draft saves in this tab when you start a note.');
      return;
    }
    sessionStorage.setItem(FIELD_DRAFT_KEY, JSON.stringify(draft));
    fieldStatus('#draft-status', `Draft autosaved in this tab · every ${DRAFT_INTERVAL_MS / 1000} seconds.`);
  } catch (error) {
    console.error('Unable to save the incident draft', error);
    fieldStatus('#draft-status', 'This tab could not save the draft. Copy your notes before leaving.');
  }
}

function restoreIncidentDraft() {
  try {
    const saved = sessionStorage.getItem(FIELD_DRAFT_KEY);
    if (!saved) return;
    const draft = JSON.parse(saved);
    if (!draft.id && !draft.title && !draft.impactMinutes && !draft.notes &&
        !draft.latitude && !draft.longitude && !draft.accuracy &&
        (!draft.category || draft.category === fieldState.settings.defaultCategory)) {
      sessionStorage.removeItem(FIELD_DRAFT_KEY);
      return;
    }
    fieldElement('#incident-id').value = draft.id || '';
    fieldElement('#incident-traffic-snapshot').value = draft.trafficSnapshotJson || '';
    fieldElement('#incident-title').value = draft.title || '';
    fieldElement('#incident-category').value = INCIDENT_CATEGORIES.includes(draft.category) ? draft.category : fieldState.settings.defaultCategory;
    fieldElement('#incident-impact').value = draft.impactMinutes || '';
    fieldElement('#incident-notes').value = draft.notes || '';
    fieldElement('#incident-latitude').value = draft.latitude || '';
    fieldElement('#incident-longitude').value = draft.longitude || '';
    fieldElement('#incident-accuracy').value = draft.accuracy || '';
    if (draft.id) {
      fieldStatus('#save-incident', 'Update incident note');
      fieldElement('#cancel-incident-edit').hidden = false;
    }
    fieldStatus('#draft-status', 'Draft restored from this tab session.');
  } catch (error) {
    console.error('Unable to restore the incident draft', error);
    fieldStatus('#draft-status', 'A saved draft could not be restored; start a new note.');
  }
}

function autofillIncidentFromLog(analysis) {
  if (fieldElement('#incident-id').value) {
    fieldStatus('#draft-status', 'Log analysed; the incident currently being edited was left unchanged.');
    return;
  }
  const topEndpoint = analysis.endpoints?.[0];
  const serverErrors = Number(analysis.status?.['5xx']) || 0;
  const category = serverErrors > 0
    ? '5xx'
    : analysis.p95 >= 800
      ? 'latency'
      : analysis.valid > 0 && !analysis.status?.['2xx']
        ? 'availability'
        : 'other';
  const latency = analysis.analysisDepth?.hasLatencyData
    ? `Average latency ${Math.round(analysis.average)} ms; p95 ${Math.round(analysis.p95)} ms.`
    : 'Latency data was not available.';
  const endpoint = topEndpoint
    ? `${topEndpoint.endpoint} (${topEndpoint.requests.toLocaleString()} requests)`
    : 'No valid endpoint was found';
  const source = analysis.sourceName || 'Uploaded access log';
  const notes = [
    `Log review: ${source}.`,
    `${analysis.valid.toLocaleString()} valid request(s); ${analysis.malformed.toLocaleString()} malformed line(s).`,
    `Top endpoint: ${endpoint}.`,
    latency,
    `HTTP responses: 2xx ${analysis.status?.['2xx'] || 0}, 3xx ${analysis.status?.['3xx'] || 0}, 4xx ${analysis.status?.['4xx'] || 0}, 5xx ${serverErrors}.`,
    'Enter incident duration and location manually; they cannot be inferred from this log.'
  ].join(' ').slice(0, 500);

  fieldElement('#incident-title').value = `${source} · ${topEndpoint?.endpoint || 'traffic review'}`.slice(0, 100);
  fieldElement('#incident-category').value = category;
  fieldElement('#incident-impact').value = '';
  fieldElement('#incident-notes').value = notes;
  fieldElement('#incident-traffic-snapshot').value = JSON.stringify({
    valid: analysis.valid,
    malformed: analysis.malformed,
    status: analysis.status,
    errorCodes: analysis.errorCodes,
    average: analysis.average,
    p95: analysis.p95,
    bytes: analysis.bytes,
    botRequests: analysis.botRequests,
    methods: analysis.methods,
    topClients: analysis.topClients?.slice(0, 10) || [],
    busiestHour: analysis.busiestHour,
    peakErrorHour: analysis.peakErrorHour,
    endpoints: analysis.endpoints?.slice(0, 5) || [],
    analysisDepth: analysis.analysisDepth
  });
  saveIncidentDraft();
  fieldStatus('#draft-status', `Incident draft filled from ${source}; review it and add impact duration before saving.`);
}

function clearIncidentDraft() {
  try {
    sessionStorage.removeItem(FIELD_DRAFT_KEY);
    fieldStatus('#draft-status', 'Draft saved in this tab only.');
  } catch (error) {
    console.error('Unable to clear the incident draft', error);
    fieldStatus('#draft-status', 'The saved draft could not be cleared from this tab.');
  }
}

function requestIncidentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject({ code: 0, message: 'Geolocation is unavailable in this browser.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 60000
    });
  });
}

async function captureIncidentLocation() {
  fieldStatus('#incident-location-status', 'Requesting location permission…');
  try {
    const position = await requestIncidentPosition();
    const { latitude, longitude, accuracy } = position.coords;
    fieldState.lastLocation = { latitude, longitude, accuracy };
    fieldElement('#incident-latitude').value = latitude.toFixed(6);
    fieldElement('#incident-longitude').value = longitude.toFixed(6);
    fieldElement('#incident-accuracy').value = Math.round(accuracy);
    fieldStatus('#incident-location-status', `Location captured · ±${Math.round(accuracy)} m accuracy.`);
    saveIncidentDraft();
  } catch (error) {
    const messages = {
      1: 'Location permission was denied. Enter coordinates manually or save with location pending.',
      2: 'The device could not determine a location. Enter coordinates manually or save with location pending.',
      3: 'Location request timed out. Retry, enter coordinates manually, or save with location pending.',
      0: error.message || 'Location is unavailable. Enter coordinates manually or save with location pending.'
    };
    fieldStatus('#incident-location-status', messages[error.code] || 'Location failed unexpectedly. You can still enter coordinates manually.');
  }
}

function validateIncidentCoordinates() {
  const latitudeValue = fieldElement('#incident-latitude').value.trim();
  const longitudeValue = fieldElement('#incident-longitude').value.trim();
  if (Boolean(latitudeValue) !== Boolean(longitudeValue)) {
    fieldStatus('#incident-location-status', 'Enter both latitude and longitude, or leave both blank for location pending.');
    return null;
  }
  if (!latitudeValue) return { latitude: null, longitude: null, accuracy: null };
  const latitude = Number(latitudeValue);
  const longitude = Number(longitudeValue);
  const accuracyValue = fieldElement('#incident-accuracy').value;
  const accuracy = accuracyValue === '' ? null : Number(accuracyValue);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
      (accuracy !== null && (!Number.isFinite(accuracy) || accuracy < 0))) {
    fieldStatus('#incident-location-status', 'Coordinates must be valid latitude/longitude values and accuracy cannot be negative.');
    return null;
  }
  return { latitude, longitude, accuracy };
}

async function submitIncident(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }
  const coordinates = validateIncidentCoordinates();
  if (!coordinates) return;
  let trafficSnapshot = null;
  const snapshotJson = fieldElement('#incident-traffic-snapshot').value;
  if (snapshotJson) {
    try {
      trafficSnapshot = JSON.parse(snapshotJson);
      if (!trafficSnapshot || typeof trafficSnapshot !== 'object' || Array.isArray(trafficSnapshot)) {
        throw new Error('The saved access-log analysis is not a valid object.');
      }
    } catch (error) {
      console.error('Unable to read the saved access-log analysis', error);
      fieldStatus('#draft-status', 'The attached access-log analysis could not be read. Upload the log again before saving.');
      return;
    }
  }
  const editingId = fieldElement('#incident-id').value;
  const previous = editingId ? fieldState.records.find((record) => record.id === Number(editingId)) : null;
  const record = {
    ...(previous || {}),
    ...coordinates,
    trafficSnapshot,
    title: fieldElement('#incident-title').value.trim(),
    category: fieldElement('#incident-category').value,
    impactMinutes: Number(fieldElement('#incident-impact').value),
    notes: fieldElement('#incident-notes').value.trim(),
    timestamp: previous?.timestamp || Date.now(),
    updatedAt: Date.now()
  };

  try {
    if (editingId) {
      record.id = Number(editingId);
      await updateFieldIncident(record);
      fieldStatus('#incident-worker-status', 'Incident note updated in IndexedDB.');
    } else {
      record.createdAt = record.timestamp;
      record.id = await addFieldIncident(record);
      fieldStatus('#incident-worker-status', 'Incident note saved to IndexedDB.');
    }
    form.reset();
    fieldElement('#incident-id').value = '';
    fieldElement('#incident-traffic-snapshot').value = '';
    fieldElement('#save-incident').textContent = 'Save incident note';
    fieldElement('#cancel-incident-edit').hidden = true;
    fieldElement('#incident-category').value = fieldState.settings.defaultCategory;
    clearIncidentDraft();
    await refreshIncidentRecords();
  } catch (error) {
    console.error('Unable to save incident note', error);
    fieldStatus('#incident-worker-status', `Incident note was not saved: ${error.message}`);
  }
}

function editIncident(record) {
  selectIncidentRecord(record, false);
  fieldElement('#incident-id').value = record.id;
  fieldElement('#incident-traffic-snapshot').value = record.trafficSnapshot
    ? JSON.stringify(record.trafficSnapshot)
    : '';
  fieldElement('#incident-title').value = record.title;
  fieldElement('#incident-category').value = record.category;
  fieldElement('#incident-impact').value = record.impactMinutes;
  fieldElement('#incident-notes').value = record.notes || '';
  fieldElement('#incident-latitude').value = record.latitude ?? '';
  fieldElement('#incident-longitude').value = record.longitude ?? '';
  fieldElement('#incident-accuracy').value = record.accuracy ?? '';
  fieldElement('#save-incident').textContent = 'Update incident note';
  fieldElement('#cancel-incident-edit').hidden = false;
  fieldStatus('#field-notes-title', `Editing incident #${record.id}`);
  fieldElement('#incident-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
  saveIncidentDraft();
}

function cancelIncidentEdit() {
  fieldElement('#incident-form').reset();
  fieldElement('#incident-id').value = '';
  fieldElement('#incident-traffic-snapshot').value = '';
  fieldElement('#save-incident').textContent = 'Save incident note';
  fieldElement('#cancel-incident-edit').hidden = true;
  fieldElement('#incident-category').value = fieldState.settings.defaultCategory;
  fieldStatus('#field-notes-title', 'Incident field notes');
  clearIncidentDraft();
}

function renderIncidentRecords(records) {
  fieldState.filteredRecords = records;
  fieldElement('#incident-record-count').textContent =
    `${records.length.toLocaleString()} matching note(s); newest records first.`;
  const list = fieldElement('#incident-record-list');
  if (!records.length) {
    list.innerHTML = '<p class="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No incident notes match these filters.</p>';
    fieldState.recordPage = 1;
    fieldElement('#incident-record-pagination').hidden = true;
    return;
  }
  const pageCount = Math.ceil(records.length / INCIDENT_PAGE_SIZE);
  fieldState.recordPage = Math.min(Math.max(1, fieldState.recordPage), pageCount);
  const firstIndex = (fieldState.recordPage - 1) * INCIDENT_PAGE_SIZE;
  const displayedRecords = records.slice(firstIndex, firstIndex + INCIDENT_PAGE_SIZE);
  list.innerHTML = displayedRecords.map((record) => {
    const location = Number.isFinite(record.latitude) && Number.isFinite(record.longitude)
      ? `${record.latitude.toFixed(4)}, ${record.longitude.toFixed(4)}`
      : 'Location pending';
    const time = new Date(record.timestamp).toLocaleString();
    const selected = record.id === fieldState.selectedRecordId;
    return `<article class="incident-record${selected ? ' is-selected' : ''}">
      <button class="incident-record-select" type="button" data-action="select" data-id="${record.id}" aria-pressed="${selected}">
        <div class="incident-record-main">
          <div class="incident-record-title"><strong>${escapeFieldText(record.title)}</strong><span>${escapeFieldText(CATEGORY_LABELS[record.category] || record.category)}</span></div>
          <p>${escapeFieldText(record.notes || 'No handover note added.')}</p>
          <small>${time} · ${escapeFieldText(location)} · ${Number(record.impactMinutes).toLocaleString()} impact min</small>
        </div>
      </button>
      <div class="incident-record-actions">
        <button type="button" data-action="edit" data-id="${record.id}">Edit</button>
        <button type="button" data-action="delete" data-id="${record.id}">Delete</button>
      </div>
    </article>`;
  }).join('');
  fieldElement('#incident-record-pagination').hidden = pageCount <= 1;
  fieldElement('#incident-record-page').textContent =
    `Page ${fieldState.recordPage} of ${pageCount} · showing ${firstIndex + 1}–${Math.min(firstIndex + INCIDENT_PAGE_SIZE, records.length)} of ${records.length.toLocaleString()}`;
  fieldElement('#incident-record-previous').disabled = fieldState.recordPage === 1;
  fieldElement('#incident-record-next').disabled = fieldState.recordPage === pageCount;
}

function getDateFilter() {
  return {
    category: fieldElement('#incident-filter-category').value,
    from: fieldElement('#incident-filter-from').value,
    to: fieldElement('#incident-filter-to').value
  };
}

async function applyIncidentFilters() {
  try {
    const filter = getDateFilter();
    fieldState.recordPage = 1;
    const records = await queryFieldRecords(filter.category, filter.from, filter.to);
    renderIncidentRecords(records);
    const filterSummary = [
      filter.category ? CATEGORY_LABELS[filter.category] : '',
      filter.from ? `from ${filter.from}` : '',
      filter.to ? `through ${filter.to}` : ''
    ].filter(Boolean).join(' · ');
    fieldStatus('#incident-filter-status', filterSummary ? `Filtered by ${filterSummary}.` : 'Showing the newest incident notes.');
    try {
      sessionStorage.setItem('logpulse-102-filter', JSON.stringify(filter));
    } catch (error) {
      console.error('Unable to save incident filter for this tab', error);
      fieldStatus('#incident-filter-status', 'Filter applied, but this tab could not retain it.');
    }
  } catch (error) {
    console.error('Unable to apply incident filters', error);
    fieldStatus('#incident-filter-status', error.message);
  }
}

async function restoreIncidentFilter() {
  try {
    const saved = sessionStorage.getItem('logpulse-102-filter');
    if (!saved) return;
    const filter = JSON.parse(saved);
    if (INCIDENT_CATEGORIES.includes(filter.category)) fieldElement('#incident-filter-category').value = filter.category;
    if (typeof filter.from === 'string') fieldElement('#incident-filter-from').value = filter.from;
    if (typeof filter.to === 'string') fieldElement('#incident-filter-to').value = filter.to;
  } catch (error) {
    console.error('Unable to restore incident filters', error);
    fieldStatus('#incident-filter-status', 'A previous tab filter could not be restored.');
  }
}

function cancelActiveIncidentWorker() {
  if (!fieldState.activeWorker) return;
  fieldState.activeWorker.terminate();
  fieldState.activeWorker = null;
  const reject = fieldState.rejectWorker;
  fieldState.rejectWorker = null;
  if (reject) reject(new Error('Analysis cancelled.'));
}

function runIncidentWorkerAnalysis() {
  if (!window.Worker) {
    fieldStatus('#incident-worker-status', 'Web Workers are unavailable. Use the main-thread comparison instead.');
    return;
  }
  cancelActiveIncidentWorker();
  const progress = fieldElement('#incident-progress');
  const cancelButton = fieldElement('#cancel-incident-analysis');
  progress.value = 0;
  fieldStatus('#incident-progress-label', 'Starting worker…');
  fieldStatus('#incident-worker-status', `Analysing ${fieldState.records.length.toLocaleString()} incident record(s) in the background.`);
  cancelButton.hidden = false;

  let worker;
  try {
    worker = new Worker('./worker.js');
  } catch (error) {
    cancelButton.hidden = true;
    fieldStatus('#incident-worker-status', `Worker could not start: ${error.message}`);
    return;
  }
  fieldState.activeWorker = worker;

  return new Promise((resolve, reject) => {
    fieldState.rejectWorker = reject;
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') {
        progress.value = data.percent;
        fieldStatus('#incident-progress-label', `${data.percent}%`);
        return;
      }
      worker.terminate();
      fieldState.activeWorker = null;
      fieldState.rejectWorker = null;
      cancelButton.hidden = true;
      fieldElement('#incident-worker-time').textContent = `${data.durationMs.toFixed(1)} ms`;
      renderIncidentAnalysis(data.result);
      fieldStatus('#incident-progress-label', 'Complete');
      fieldStatus('#incident-worker-status', `${data.result.total.toLocaleString()} notes analysed; ${data.result.clusterCount.toLocaleString()} proximity clusters found.`);
      resolve(data.result);
    };
    worker.onerror = (event) => {
      worker.terminate();
      fieldState.activeWorker = null;
      fieldState.rejectWorker = null;
      cancelButton.hidden = true;
      fieldStatus('#incident-worker-status', `Background analysis failed: ${event.message || 'unknown worker error'}`);
      reject(new Error(event.message || 'Background analysis failed.'));
    };
    worker.postMessage({
      type: 'analyse',
      records: fieldState.records,
      settings: {
        radiusMeters: fieldState.settings.radiusMeters,
        impactThresholdMinutes: fieldState.settings.impactThresholdMinutes
      }
    });
  }).catch((error) => {
    if (error.message !== 'Analysis cancelled.') console.error(error);
  });
}

function paletteColors() {
  return fieldState.settings.palette === 'contrast'
    ? ['#005fcc', '#b00020', '#007a3d', '#7938a6', '#a65300', '#006f73']
    : ['#18a999', '#2563eb', '#f59e0b', '#8b5cf6', '#ef4444', '#0f766e'];
}

function renderIncidentAnalysis(analysis) {
  fieldState.analysis = analysis;
  fieldStatus('#incident-located-count', analysis.locatedCount.toLocaleString());
  fieldStatus('#incident-pending-count', analysis.pendingCount.toLocaleString());
  fieldStatus('#incident-cluster-count', analysis.clusterCount.toLocaleString());
  fieldStatus('#incident-alert-count', analysis.impactAlertCount.toLocaleString());
  drawIncidentCanvas(analysis);
  window.dispatchEvent(new CustomEvent('logpulse:incident-analysis', { detail: analysis }));
  const selected = analysis.entries.find((entry) => entry.id === fieldState.selectedRecordId);
  if (selected) publishIncidentSelection(selected);
}

function publishIncidentSelection(record) {
  const analysis = fieldState.analysis?.entries.find((entry) => entry.id === record.id) || null;
  const cluster = analysis?.clusterId ? `Cluster ${analysis.clusterId}` : 'No proximity cluster';
  const alert = analysis ? (analysis.impactAlert ? 'Impact alert' : 'No impact alert') : 'Analysis pending';
  const location = Number.isFinite(record.latitude) && Number.isFinite(record.longitude)
    ? `${record.latitude.toFixed(5)}, ${record.longitude.toFixed(5)}`
    : 'Location pending; no map point';
  fieldStatus('#incident-point-detail',
    `${record.title} · ${CATEGORY_LABELS[record.category] || record.category} · ${record.impactMinutes} impact min · ${cluster} · ${alert} · ${location}`);
  window.dispatchEvent(new CustomEvent('logpulse:incident-selected', {
    detail: { record, analysis }
  }));
}

function selectIncidentRecord(record, scrollToMap = true) {
  fieldState.selectedRecordId = record.id;
  const recordIndex = fieldState.filteredRecords.findIndex((item) => item.id === record.id);
  if (recordIndex >= 0) fieldState.recordPage = Math.floor(recordIndex / INCIDENT_PAGE_SIZE) + 1;
  renderIncidentRecords(fieldState.filteredRecords);
  if (fieldState.analysis) drawIncidentCanvas(fieldState.analysis);
  publishIncidentSelection(record);
  if (scrollToMap) {
    fieldElement('#incident-map-title').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function drawIncidentCanvas(analysis) {
  const canvas = fieldElement('#incident-canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    fieldStatus('#incident-worker-status', 'Canvas 2D is unavailable in this browser.');
    return;
  }
  const bounds = canvas.getBoundingClientRect();
  const width = Math.max(320, bounds.width);
  const height = Math.max(260, bounds.height);
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);

  const panelColor = getComputedStyle(document.body).getPropertyValue('--panel-bg').trim() || '#ffffff';
  const inkColor = getComputedStyle(document.body).getPropertyValue('--ink').trim() || '#102a43';
  context.fillStyle = panelColor;
  context.fillRect(0, 0, width, height);
  const points = analysis.entries.filter((entry) => Number.isFinite(entry.latitude) && Number.isFinite(entry.longitude));
  fieldState.hitTargets = [];
  if (!points.length) {
    context.fillStyle = inkColor;
    context.font = '14px system-ui, sans-serif';
    const selected = analysis.entries.find((entry) => entry.id === fieldState.selectedRecordId);
    context.fillText(
      selected ? 'Selected incident has no location to plot.' : 'Capture or enter a location to plot incident notes.',
      20,
      height / 2
    );
    fieldElement('#incident-canvas').setAttribute('aria-label', 'No located incident notes to plot.');
    return;
  }

  let minLatitude = Math.min(...points.map((point) => point.latitude));
  let maxLatitude = Math.max(...points.map((point) => point.latitude));
  let minLongitude = Math.min(...points.map((point) => point.longitude));
  let maxLongitude = Math.max(...points.map((point) => point.longitude));
  if (minLatitude === maxLatitude) { minLatitude -= 0.0005; maxLatitude += 0.0005; }
  if (minLongitude === maxLongitude) { minLongitude -= 0.0005; maxLongitude += 0.0005; }
  const margin = { left: 56, right: 18, top: 18, bottom: 42 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;

  context.strokeStyle = fieldState.settings.palette === 'contrast' ? '#718096' : '#cbd5e1';
  context.lineWidth = 1;
  context.fillStyle = inkColor;
  context.font = '11px system-ui, sans-serif';
  context.textAlign = 'center';
  for (let tick = 0; tick <= 4; tick += 1) {
    const x = margin.left + plotWidth * tick / 4;
    const y = margin.top + plotHeight * tick / 4;
    context.beginPath();
    context.moveTo(x, margin.top);
    context.lineTo(x, margin.top + plotHeight);
    context.moveTo(margin.left, y);
    context.lineTo(margin.left + plotWidth, y);
    context.stroke();
    context.fillText((minLongitude + (maxLongitude - minLongitude) * tick / 4).toFixed(4), x, height - 19);
    context.textAlign = 'right';
    context.fillText((maxLatitude - (maxLatitude - minLatitude) * tick / 4).toFixed(4), margin.left - 7, y + 4);
    context.textAlign = 'center';
  }
  context.fillText('Longitude', margin.left + plotWidth / 2, height - 4);
  context.save();
  context.translate(13, margin.top + plotHeight / 2);
  context.rotate(-Math.PI / 2);
  context.fillText('Latitude', 0, 0);
  context.restore();

  const colors = paletteColors();
  points.forEach((entry) => {
    const x = margin.left + ((entry.longitude - minLongitude) / (maxLongitude - minLongitude)) * plotWidth;
    const y = margin.top + ((maxLatitude - entry.latitude) / (maxLatitude - minLatitude)) * plotHeight;
    const selected = entry.id === fieldState.selectedRecordId;
    const color = entry.clusterId ? colors[(entry.clusterId - 1) % colors.length] : '#94a3b8';
    context.beginPath();
    context.arc(x, y, selected ? 6 : 4, 0, Math.PI * 2);
    context.fillStyle = color;
    context.fill();
    if (entry.impactAlert) {
      context.beginPath();
      context.arc(x, y, 7, 0, Math.PI * 2);
      context.strokeStyle = '#e11d48';
      context.lineWidth = 2;
      context.stroke();
    }
    if (selected) {
      context.beginPath();
      context.arc(x, y, 12, 0, Math.PI * 2);
      context.strokeStyle = '#fbbf24';
      context.lineWidth = 3;
      context.stroke();
    }
    fieldState.hitTargets.push({ x, y, entry });
  });
  canvas.setAttribute('aria-label', `Scatter map of ${points.length} located incident notes, coloured by proximity cluster.`);
}

function findIncidentPoint(event) {
  const rect = fieldElement('#incident-canvas').getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  let nearest = null;
  let nearestDistance = 13;
  fieldState.hitTargets.forEach((point) => {
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance < nearestDistance) {
      nearest = point;
      nearestDistance = distance;
    }
  });
  return nearest;
}

function showIncidentPoint(event, select) {
  const target = findIncidentPoint(event);
  const tooltip = fieldElement('#incident-map-tooltip');
  if (!target) {
    tooltip.hidden = true;
    return;
  }
  const { entry } = target;
  if (select) {
    selectIncidentRecord(entry, false);
  } else {
    const description = `${entry.title} · ${CATEGORY_LABELS[entry.category] || entry.category} · ${entry.impactMinutes} impact min${entry.clusterId ? ` · cluster ${entry.clusterId}` : ' · isolated'}`;
    tooltip.textContent = description;
    tooltip.style.left = `${Math.max(4, target.x + 10)}px`;
    tooltip.style.top = `${Math.max(4, target.y - 36)}px`;
    tooltip.hidden = false;
  }
}

async function refreshIncidentRecords() {
  try {
    fieldState.records = await readFieldRecords();
    if (!fieldState.records.some((record) => record.id === fieldState.selectedRecordId)) {
      fieldState.selectedRecordId = null;
    }
    fieldStatus('#incident-record-count', `${fieldState.records.length.toLocaleString()} incident note(s) in IndexedDB.`);
    await applyIncidentFilters();
    await runIncidentWorkerAnalysis();
  } catch (error) {
    console.error('Unable to refresh incident notes', error);
    fieldStatus('#field-db-status', 'Database error');
    fieldStatus('#incident-worker-status', `Incident records could not be loaded: ${error.message}`);
  }
}

function randomGenerator(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function makeIncidentTestData(origin) {
  const random = randomGenerator(REGISTER_NUMBER);
  const categories = INCIDENT_CATEGORIES;
  const titles = [
    'API latency report', 'Elevated server errors', 'Service availability check',
    'Capacity warning', 'Operator handover observation'
  ];
  return Array.from({ length: GENERATED_RECORDS }, (_, index) => {
    const group = index % 20;
    const column = group % 5;
    const row = Math.floor(group / 5);
    const eastMeters = (column - 2) * 260 + (random() - 0.5) * 35;
    const northMeters = (row - 1.5) * 260 + (random() - 0.5) * 35;
    const latitude = origin.latitude + northMeters / 111320;
    const longitudeScale = 111320 * Math.max(0.01, Math.cos(origin.latitude * Math.PI / 180));
    return {
      title: `${titles[index % titles.length]} ${index + 1}`,
      category: categories[index % categories.length],
      impactMinutes: Math.floor(random() * 90),
      notes: `Generated local stress-test record ${index + 1} of ${GENERATED_RECORDS}.`,
      latitude,
      longitude: origin.longitude + eastMeters / longitudeScale,
      accuracy: 10 + Math.round(random() * 40),
      timestamp: Date.now() - Math.floor(random() * 30 * 24 * 60 * 60 * 1000),
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
  });
}

function addIncidentBatch(records) {
  return new Promise((resolve, reject) => {
    let transaction;
    try {
      transaction = fieldState.database.transaction('incidents', 'readwrite');
      const store = transaction.objectStore('incidents');
      records.forEach((record) => store.add(record));
    } catch (error) {
      reject(error);
      return;
    }
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('The test-data transaction failed.'));
    transaction.onabort = () => reject(transaction.error || new Error('The test-data transaction was aborted.'));
  });
}

async function generateIncidentData() {
  const latitudeText = fieldElement('#incident-latitude').value;
  const longitudeText = fieldElement('#incident-longitude').value;
  if (Boolean(latitudeText) !== Boolean(longitudeText)) {
    fieldStatus('#generate-incidents-status', 'Enter both origin coordinates, or clear both fields before generating test data.');
    return;
  }
  const manualOrigin = latitudeText && longitudeText
    ? { latitude: Number(latitudeText), longitude: Number(longitudeText) }
    : null;
  if (manualOrigin && (!Number.isFinite(manualOrigin.latitude) || manualOrigin.latitude < -90 ||
      manualOrigin.latitude > 90 || !Number.isFinite(manualOrigin.longitude) ||
      manualOrigin.longitude < -180 || manualOrigin.longitude > 180)) {
    fieldStatus('#generate-incidents-status', 'The test-data origin must use valid latitude and longitude coordinates.');
    return;
  }
  const center = manualOrigin || fieldState.lastLocation ||
    fieldState.records.find((record) => Number.isFinite(record.latitude) && Number.isFinite(record.longitude));
  if (!center) {
    fieldStatus('#generate-incidents-status', 'Capture your location or enter both coordinates before generating test data.');
    return;
  }

  const button = fieldElement('#generate-incidents');
  button.disabled = true;
  fieldStatus('#generate-incidents-status', `Generating ${GENERATED_RECORDS.toLocaleString()} records…`);
  const startedAt = performance.now();
  try {
    const records = makeIncidentTestData(center);
    await addIncidentBatch(records);
    const elapsed = performance.now() - startedAt;
    fieldStatus('#generate-incidents-status', `${records.length.toLocaleString()} records saved in one transaction (${elapsed.toFixed(1)} ms).`);
    await refreshIncidentRecords();
  } catch (error) {
    console.error('Unable to generate incident test data', error);
    fieldStatus('#generate-incidents-status', `Test data was not saved: ${error.message}`);
  } finally {
    button.disabled = false;
  }
}

async function runIncidentMainThreadAnalysis() {
  cancelActiveIncidentWorker();
  fieldStatus('#incident-worker-status', 'Running the same proximity analysis on the main thread; the page may pause.');
  fieldStatus('#incident-progress-label', 'Main thread');
  await new Promise((resolve) => requestAnimationFrame(resolve));
  const startedAt = performance.now();
  try {
    const analysis = window.LogPulseIncidentAnalysis.analyseIncidents(
      fieldState.records,
      fieldState.settings.radiusMeters,
      fieldState.settings.impactThresholdMinutes,
      (percent) => {
        fieldElement('#incident-progress').value = percent;
      }
    );
    const elapsed = performance.now() - startedAt;
    fieldStatus('#incident-main-time', `${elapsed.toFixed(1)} ms`);
    renderIncidentAnalysis(analysis);
    fieldStatus('#incident-progress-label', 'Main-thread run complete');
    fieldStatus('#incident-worker-status', `${analysis.total.toLocaleString()} notes analysed on the main thread. The UI was blocked during computation.`);
  } catch (error) {
    console.error('Main-thread incident analysis failed', error);
    fieldStatus('#incident-worker-status', `Main-thread analysis failed: ${error.message}`);
  }
}

function exportIncidentCanvas() {
  const canvas = fieldElement('#incident-canvas');
  if (!fieldState.analysis) {
    fieldStatus('#incident-worker-status', 'Run an analysis before exporting the map.');
    return;
  }
  canvas.toBlob((blob) => {
    if (!blob) {
      fieldStatus('#incident-worker-status', 'The browser could not export the Canvas image.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'logpulse-incident-map.png';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

async function estimateIncidentStorage() {
  if (!navigator.storage?.estimate) {
    fieldStatus('#incident-filter-status', 'Storage estimates are unavailable in this browser.');
    return;
  }
  try {
    const estimate = await navigator.storage.estimate();
    const used = estimate.usage || 0;
    const quota = estimate.quota || 0;
    fieldStatus('#incident-filter-status', `Browser storage: ${(used / 1048576).toFixed(1)} MB used of ${(quota / 1048576).toFixed(1)} MB available.`);
  } catch (error) {
    console.error('Unable to estimate browser storage', error);
    fieldStatus('#incident-filter-status', `Storage estimate failed: ${error.message}`);
  }
}

function setNetworkStatus() {
  const online = navigator.onLine;
  const element = fieldElement('#field-network-status');
  if (!element) return;
  element.textContent = online ? 'Online' : 'Offline · local notes available';
  element.classList.toggle('network-offline', !online);
}

async function registerLogPulseServiceWorker() {
  const status = fieldElement('#service-worker-status');
  if (!('serviceWorker' in navigator)) {
    status.textContent = 'Service Workers are unavailable; offline app-shell caching is disabled.';
    return;
  }
  if (!window.isSecureContext) {
    status.textContent = 'Open on localhost or HTTPS to activate offline caching.';
    return;
  }
  try {
    const registration = await navigator.serviceWorker.register('./service-worker.js');
    await navigator.serviceWorker.ready;
    status.textContent = `Offline shell active · ${registration.active ? 'controlling app' : 'installed'}.`;
  } catch (error) {
    console.error('Unable to register the LogPulse service worker', error);
    status.textContent = `Offline shell could not start: ${error.message}`;
  }
}

function bindIncidentControls() {
  fieldElement('#incident-form').addEventListener('submit', submitIncident);
  fieldElement('#incident-form').addEventListener('input', saveIncidentDraft);
  fieldElement('#incident-form').addEventListener('change', saveIncidentDraft);
  fieldElement('#cancel-incident-edit').addEventListener('click', cancelIncidentEdit);
  fieldElement('#incident-location-button').addEventListener('click', captureIncidentLocation);
  fieldElement('#incident-settings-form').addEventListener('submit', saveFieldSettings);
  fieldElement('#reset-incident-settings').addEventListener('click', resetFieldSettings);
  fieldElement('#generate-incidents').addEventListener('click', generateIncidentData);
  fieldElement('#run-incident-analysis').addEventListener('click', () => runIncidentWorkerAnalysis());
  fieldElement('#compare-incident-main').addEventListener('click', runIncidentMainThreadAnalysis);
  fieldElement('#cancel-incident-analysis').addEventListener('click', () => {
    cancelActiveIncidentWorker();
    fieldElement('#cancel-incident-analysis').hidden = true;
    fieldStatus('#incident-progress-label', 'Cancelled');
    fieldStatus('#incident-worker-status', 'Worker analysis cancelled.');
  });
  fieldElement('#export-incident-map').addEventListener('click', exportIncidentCanvas);
  fieldElement('#incident-storage-estimate').addEventListener('click', estimateIncidentStorage);
  window.addEventListener('logpulse:log-analysis', (event) => {
    autofillIncidentFromLog(event.detail);
  });
  fieldElement('#toggle-incident-records').addEventListener('click', (event) => {
    const content = fieldElement('#incident-record-content');
    const expanded = event.currentTarget.getAttribute('aria-expanded') === 'true';
    event.currentTarget.setAttribute('aria-expanded', String(!expanded));
    event.currentTarget.textContent = expanded ? 'Expand records' : 'Collapse records';
    content.hidden = expanded;
  });
  fieldElement('#incident-record-previous').addEventListener('click', () => {
    if (fieldState.recordPage <= 1) return;
    fieldState.recordPage -= 1;
    renderIncidentRecords(fieldState.filteredRecords);
  });
  fieldElement('#incident-record-next').addEventListener('click', () => {
    const pageCount = Math.ceil(fieldState.filteredRecords.length / INCIDENT_PAGE_SIZE);
    if (fieldState.recordPage >= pageCount) return;
    fieldState.recordPage += 1;
    renderIncidentRecords(fieldState.filteredRecords);
  });
  ['#incident-filter-category', '#incident-filter-from', '#incident-filter-to'].forEach((selector) => {
    fieldElement(selector).addEventListener('change', applyIncidentFilters);
  });
  fieldElement('#clear-incident-filters').addEventListener('click', () => {
    fieldElement('#incident-filter-category').value = '';
    fieldElement('#incident-filter-from').value = '';
    fieldElement('#incident-filter-to').value = '';
    applyIncidentFilters();
  });
  fieldElement('#incident-record-list').addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const record = fieldState.records.find((item) => item.id === Number(button.dataset.id));
    if (!record) {
      fieldStatus('#incident-filter-status', 'That incident note is no longer available. Refresh the list.');
      return;
    }
    if (button.dataset.action === 'select') {
      selectIncidentRecord(record);
      return;
    }
    if (button.dataset.action === 'edit') {
      editIncident(record);
      return;
    }
    if (!window.confirm(`Delete incident note "${record.title}"?`)) return;
    try {
      await deleteFieldIncident(record.id);
      await refreshIncidentRecords();
      fieldStatus('#incident-filter-status', `Incident note #${record.id} deleted.`);
    } catch (error) {
      console.error('Unable to delete incident note', error);
      fieldStatus('#incident-filter-status', `Delete failed: ${error.message}`);
    }
  });
  fieldElement('#incident-canvas').addEventListener('pointermove', (event) => showIncidentPoint(event, false));
  fieldElement('#incident-canvas').addEventListener('pointerleave', () => {
    fieldElement('#incident-map-tooltip').hidden = true;
  });
  fieldElement('#incident-canvas').addEventListener('click', (event) => showIncidentPoint(event, true));
  window.addEventListener('resize', () => {
    if (fieldState.analysis) drawIncidentCanvas(fieldState.analysis);
  });
  window.addEventListener('online', setNetworkStatus);
  window.addEventListener('offline', setNetworkStatus);
  window.addEventListener('beforeunload', saveIncidentDraft);
}

async function initialiseIncidentFieldNotes() {
  loadFieldSettings();
  restoreIncidentDraft();
  await restoreIncidentFilter();
  bindIncidentControls();
  setNetworkStatus();
  registerLogPulseServiceWorker();
  try {
    const visits = Number(sessionStorage.getItem('logpulse-102-visits') || 0) + 1;
    sessionStorage.setItem('logpulse-102-visits', String(visits));
    fieldStatus('#field-visit-count', String(visits));
  } catch (error) {
    console.error('Unable to update the tab visit count', error);
    fieldStatus('#field-visit-count', '—');
  }
  window.setInterval(saveIncidentDraft, DRAFT_INTERVAL_MS);
  try {
    fieldState.database = await openFieldDatabase();
    fieldStatus('#field-db-status', 'IndexedDB v2 ready');
    await refreshIncidentRecords();
  } catch (error) {
    console.error('Unable to initialise incident field notes', error);
    fieldStatus('#field-db-status', 'Storage unavailable');
    fieldStatus('#incident-worker-status', `Field-note storage could not start: ${error.message}`);
  }
}

document.addEventListener('DOMContentLoaded', initialiseIncidentFieldNotes);
