const SAMPLE_LOG = [
  '10.0.0.1 - - [18/Nov/2026:09:00:00 +0000] "GET / HTTP/1.1" 200 512 "-" "Chrome" 120',
  '10.0.0.2 - - [18/Nov/2026:09:00:02 +0000] "GET /api/search HTTP/1.1" 200 1024 "-" "Chrome" 842',
  '10.0.0.3 - - [18/Nov/2026:09:00:04 +0000] "POST /api/checkout HTTP/1.1" 500 128 "-" "Chrome" 1200',
  '10.0.0.4 - - [18/Nov/2026:09:00:06 +0000] "GET /assets/app.js HTTP/1.1" 304 256 "-" "Chrome" 42',
  'malformed line without an HTTP request'
].join('\n');

const state = {
  analysis: null,
  database: null,
  worker: null,
  workerUrl: null
};

const $ = (selector) => document.querySelector(selector);

function setText(selector, value) {
  const element = $(selector);
  if (element) element.textContent = value;
}

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / (1024 ** unitIndex)).toFixed(unitIndex ? 1 : 0)} ${units[unitIndex]}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  })[character]);
}

function showStatus(message, isError = false) {
  const element = $('#upload-status');
  if (!element) return;
  element.textContent = message;
  element.classList.toggle('text-red-600', isError);
  element.classList.toggle('text-slate-500', !isError);
}

function safelyStore(storage, key, value) {
  try {
    storage.setItem(key, value);
    return true;
  } catch (error) {
    console.error(`Unable to save ${key}`, error);
    return false;
  }
}

function loadPreferences() {
  try {
    $('#theme-toggle').checked = localStorage.getItem('logpulse-theme') === 'dark';
    $('#motion-toggle').checked = localStorage.getItem('logpulse-motion') === 'reduced';
  } catch (error) {
    console.error('Unable to read display preferences', error);
  }
}

function bindPreferences() {
  [['#theme-toggle', 'logpulse-theme', 'dark', 'light'],
    ['#motion-toggle', 'logpulse-motion', 'reduced', 'full']].forEach(([selector, key, enabled, disabled]) => {
    $(selector).addEventListener('change', (event) => {
      if (!safelyStore(localStorage, key, event.target.checked ? enabled : disabled)) {
        showStatus('Display preference could not be saved.', true);
      }
    });
  });
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const request = indexedDB.open('logpulse-db', 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains('analyses')) {
        const store = database.createObjectStore('analyses', { keyPath: 'id', autoIncrement: true });
        store.createIndex('createdAt', 'createdAt');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Unable to open IndexedDB.'));
  });
}

function saveAnalysis(analysis) {
  return new Promise((resolve, reject) => {
    const transaction = state.database.transaction('analyses', 'readwrite');
    const request = transaction.objectStore('analyses').add(analysis);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Unable to save analysis.'));
  });
}

function getLatestAnalysis() {
  return new Promise((resolve, reject) => {
    const transaction = state.database.transaction('analyses', 'readonly');
    const request = transaction.objectStore('analyses').getAll();
    request.onsuccess = () => resolve(request.result.sort((a, b) => b.createdAt - a.createdAt)[0] || null);
    request.onerror = () => reject(request.error || new Error('Unable to retrieve saved analysis.'));
  });
}

function updateAnalysis(analysis) {
  return new Promise((resolve, reject) => {
    const request = state.database.transaction('analyses', 'readwrite').objectStore('analyses').put(analysis);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Unable to update analysis.'));
  });
}

function deleteAnalysis(id) {
  return new Promise((resolve, reject) => {
    const request = state.database.transaction('analyses', 'readwrite').objectStore('analyses').delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error || new Error('Unable to delete analysis.'));
  });
}

function createWorker() {
  const workerSource = `
    let result;
    const reset = () => {
      result = {
        total: 0, valid: 0, malformed: 0, bytes: 0, botRequests: 0,
        status: new Map([['2xx', 0], ['3xx', 0], ['4xx', 0], ['5xx', 0]]),
        errorCodes: new Map(),
        endpoints: new Map(), methods: new Set(), clients: new Map(),
        hourly: new Map(), latencyBuckets: new Map([
          ['<100ms', 0], ['100-499ms', 0], ['500-999ms', 0],
          ['1-2s', 0], ['>2s', 0]
        ]), latencyCount: 0, latencySum: 0
      };
    };
    const addLines = (lines) => {
      const pattern = /^(\\S+)\\s+\\S+\\s+\\S+\\s+\\[([^\\]]+)\\]\\s+"(\\S+)\\s+([^"]*?)\\s+HTTP\\/[^"]+"\\s+(\\d{3})\\s+(\\S+)\\s+"([^"]*)"\\s+"([^"]*)"(?:\\s+(\\S+))?/;
      lines.forEach((line) => {
        result.total += 1;
        const match = line.match(pattern);
        if (!match) {
          result.malformed += 1;
          return;
        }
        const [, client, timestamp, method, requestTarget, statusText, bytesText, referrer, userAgent, trailing] = match;
        const endpoint = requestTarget.trim().split('?')[0] || '/';
        const code = Number(statusText);
        result.methods.add(method);
        result.valid += 1;
        result.bytes += bytesText === '-' ? 0 : Number(bytesText) || 0;
        result.clients.set(client, (result.clients.get(client) || 0) + 1);
        if (/bot|crawler|spider/i.test(userAgent)) result.botRequests += 1;

        const hourMatch = timestamp.match(/(\\d{2})\\/([A-Za-z]{3})\\/(\\d{4}):(\\d{2})/);
        const hourKey = hourMatch ? hourMatch[3] + '-' + hourMatch[2] + '-' + hourMatch[1] + ' ' + hourMatch[4] + ':00' : 'unknown';
        const hourly = result.hourly.get(hourKey) || { requests: 0, errors: 0 };
        hourly.requests += 1;
        if (code >= 400) hourly.errors += 1;
        result.hourly.set(hourKey, hourly);

        let latency = 0;
        if (trailing && /^\\d+(?:\\.\\d+)?$/.test(trailing)) latency = Number(trailing);
        if (latency > 0) {
          result.latencyCount += 1;
          result.latencySum += latency;
          const bucket = latency < 100 ? '<100ms' : latency < 500 ? '100-499ms' :
            latency < 1000 ? '500-999ms' : latency < 2000 ? '1-2s' : '>2s';
          result.latencyBuckets.set(bucket, result.latencyBuckets.get(bucket) + 1);
        }
        const bucket = code < 300 ? '2xx' : code < 400 ? '3xx' : code < 500 ? '4xx' : '5xx';
        result.status.set(bucket, result.status.get(bucket) + 1);
        if (code >= 400) result.errorCodes.set(code, (result.errorCodes.get(code) || 0) + 1);
        const entry = result.endpoints.get(endpoint) || { requests: 0, latency: 0, latencyCount: 0, errors: 0, slow: 0, status: new Map() };
        entry.requests += 1;
        if (latency > 0) {
          entry.latency += latency;
          entry.latencyCount += 1;
          if (latency >= 1000) entry.slow += 1;
        }
        if (code >= 400) entry.errors += 1;
        entry.status.set(bucket, (entry.status.get(bucket) || 0) + 1);
        result.endpoints.set(endpoint, entry);
      });
    };
    const finish = () => {
      const bucketValues = Object.fromEntries(result.latencyBuckets);
      let remaining = Math.ceil(result.latencyCount * 0.95);
      let p95 = 0;
      for (const [name, count] of [['<100ms', bucketValues['<100ms']], ['100-499ms', bucketValues['100-499ms']], ['500-999ms', bucketValues['500-999ms']], ['1-2s', bucketValues['1-2s']], ['>2s', bucketValues['>2s']]]) {
        remaining -= count;
        if (remaining <= 0) { p95 = name === '<100ms' ? 100 : name === '100-499ms' ? 499 : name === '500-999ms' ? 999 : name === '1-2s' ? 2000 : 2001; break; }
      }
      const hourly = Array.from(result.hourly, ([hour, values]) => ({ hour, ...values })).sort((a, b) => a.hour.localeCompare(b.hour));
      const busiestHour = hourly.reduce((best, row) => row.requests > (best?.requests || 0) ? row : best, null);
      const peakErrorHour = hourly.reduce((best, row) => row.errors > (best?.errors || 0) ? row : best, null);
      const endpointRows = Array.from(result.endpoints, ([endpoint, entry]) => ({
        endpoint,
        requests: entry.requests,
        average: entry.latencyCount ? entry.latency / entry.latencyCount : null,
        latencyCount: entry.latencyCount,
        slow: entry.slow,
        errorRate: (entry.errors / entry.requests) * 100,
        status: Object.fromEntries(entry.status)
      })).sort((a, b) => b.requests - a.requests);
      const topClients = Array.from(result.clients, ([client, requests]) => ({ client, requests })).sort((a, b) => b.requests - a.requests).slice(0, 10);
      self.postMessage({
        total: result.total,
        valid: result.valid,
        malformed: result.malformed,
        average: result.latencyCount ? result.latencySum / result.latencyCount : 0,
        p95,
        bytes: result.bytes,
        status: Object.fromEntries(result.status),
        errorCodes: Object.fromEntries(result.errorCodes),
        methods: Array.from(result.methods),
        botRequests: result.botRequests,
        topClients,
        hourly,
        busiestHour,
        peakErrorHour,
        latencyBuckets: bucketValues,
        endpoints: endpointRows,
        analysisDepth: {
          hasLatencyData: result.latencyCount > 0,
          hasTimestampData: hourly.some((row) => row.hour !== 'unknown'),
          uniqueEndpoints: endpointRows.length,
          uniqueClients: result.clients.size
        }
      });
    };
    self.onmessage = ({ data }) => {
      if (data.type === 'start') reset();
      if (data.type === 'chunk') addLines(data.lines);
      if (data.type === 'finish' || !data.type) {
        if (!data.type) {
          reset();
          addLines(data.lines);
        }
        finish();
      }
    };
  `;
  state.workerUrl = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
  state.worker = new Worker(state.workerUrl);
}

function analyzeLines(lines) {
  return new Promise((resolve, reject) => {
    if (!state.worker) {
      reject(new Error('Web Worker could not be started.'));
      return;
    }

    const handleMessage = (event) => {
      state.worker.removeEventListener('message', handleMessage);
      state.worker.removeEventListener('error', handleError);
      resolve(event.data);
    };
    const handleError = () => {
      state.worker.removeEventListener('message', handleMessage);
      state.worker.removeEventListener('error', handleError);
      reject(new Error('Background log processing failed.'));
    };
    state.worker.addEventListener('message', handleMessage);
    state.worker.addEventListener('error', handleError);
    state.worker.postMessage({ lines });
  });
}

function analyzeFile(file) {
  if (!file.stream || !window.TextDecoderStream) {
    return file.text().then((text) => analyzeLines(text.split(/\r?\n/).filter(Boolean)));
  }
  return new Promise(async (resolve, reject) => {
    const handleMessage = (event) => {
      cleanup();
      resolve(event.data);
    };
    const handleError = () => {
      cleanup();
      reject(new Error('Background log processing failed.'));
    };
    const cleanup = () => {
      state.worker.removeEventListener('message', handleMessage);
      state.worker.removeEventListener('error', handleError);
    };
    try {
      state.worker.addEventListener('message', handleMessage);
      state.worker.addEventListener('error', handleError);
      state.worker.postMessage({ type: 'start' });
      const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
      let remainder = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const lines = `${remainder}${value}`.split(/\r?\n/);
        remainder = lines.pop() || '';
        const batch = lines.map((line) => line.trim()).filter(Boolean);
        if (batch.length) state.worker.postMessage({ type: 'chunk', lines: batch });
      }
      if (remainder.trim()) state.worker.postMessage({ type: 'chunk', lines: [remainder.trim()] });
      state.worker.postMessage({ type: 'finish' });
    } catch (error) {
      cleanup();
      reject(new Error(`Unable to read ${file.name}: ${error.message}`));
    }
  });
}

function renderAnalysis(analysis) {
  state.analysis = analysis;
  setText('#metric-requests', analysis.valid.toLocaleString());
  setText('#metric-average', analysis.analysisDepth?.hasLatencyData ? `${Math.round(analysis.average)} ms` : 'N/A');
  setText('#metric-p95', analysis.analysisDepth?.hasLatencyData ? `${Math.round(analysis.p95)} ms` : 'N/A');
  setText('#metric-malformed', analysis.malformed.toLocaleString());
  setText('#status-chart-title', 'HTTP Status Distribution');
  setText('#status-chart-description', 'Status code results are calculated in a Web Worker.');
  setText('#endpoint-title', 'Top Requested Endpoints');
  setText('#endpoint-analysis-context', analysis.sourceName
    ? `Access-log analysis · ${analysis.sourceName}`
    : 'Access-log endpoint statistics.');
  setText('#endpoint-name-heading', 'Endpoint');
  setText('#endpoint-count-heading', 'Requests');
  setText('#endpoint-latency-heading', 'Average Latency');
  setText('#endpoint-errors-heading', 'Error Rate');

  const max = Math.max(...Object.values(analysis.status), 1);
  document.querySelectorAll('.status-bar').forEach((bar) => {
    const count = analysis.status[bar.dataset.status] || 0;
    bar.style.height = `${Math.max(4, Math.round((count / max) * 160))}px`;
    bar.title = `${bar.dataset.status}: ${count}`;
    bar.setAttribute('aria-label', `${bar.dataset.status}: ${count}`);
  });

  const rows = analysis.endpoints.slice(0, 5).map((row) => `
    <tr>
      <td class="px-5 py-4 font-mono">${row.endpoint}</td>
      <td class="px-5 py-4">${row.requests}</td>
      <td class="px-5 py-4">${row.average === null ? 'N/A' : `${Math.round(row.average)} ms`}</td>
      <td class="px-5 py-4">${row.errorRate.toFixed(1)}%</td>
    </tr>`).join('');
  $('#endpoint-table').innerHTML = rows || '<tr><td class="px-5 py-4 text-slate-500" colspan="4">No valid requests found.</td></tr>';
  setText('.filter-row[data-signal="5xx"]', `5xx failures · ${analysis.status['5xx']} requests`);
  setText('.filter-row[data-signal="slow"]', `Slow requests · ${analysis.p95 >= 800 ? 'p95 exceeds 800 ms' : 'within target'}`);
  setText('.filter-row[data-signal="clean"]', `Clean traffic · ${analysis.status['2xx']} successful requests`);
  const errorCount = (analysis.status['4xx'] || 0) + (analysis.status['5xx'] || 0);
  const errorCodes = Object.entries(analysis.errorCodes || {})
    .sort((first, second) => Number(first[0]) - Number(second[0]))
    .map(([code, count]) => `${code} × ${count.toLocaleString()}`)
    .join(', ');
  $('#error-spikes').innerHTML = `
    <div class="border-l-4 border-red-400 pl-3">
      <p class="font-bold">${errorCount ? `${errorCount.toLocaleString()} HTTP errors` : 'No HTTP error spike'}</p>
      <p class="text-sm text-slate-500">${analysis.status['4xx']} client errors and ${analysis.status['5xx']} server errors.</p>
      <p class="text-sm text-slate-500">${errorCodes ? `HTTP codes: ${errorCodes}` : 'No individual HTTP error codes.'}</p>
    </div>
    <div class="border-l-4 border-amber-400 pl-3">
      <p class="font-bold">${analysis.peakErrorHour?.hour || 'No hourly peak'}</p>
      <p class="text-sm text-slate-500">${analysis.peakErrorHour ? `${analysis.peakErrorHour.errors.toLocaleString()} errors in the peak hour.` : 'Timestamp data was unavailable.'}</p>
    </div>`;

  const topEndpoint = analysis.endpoints[0];
  $('#deep-analysis-grid').innerHTML = `
    <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Unique endpoints</p><p class="mt-1 text-xl font-black">${analysis.analysisDepth?.uniqueEndpoints?.toLocaleString() || 0}</p></div>
    <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Unique clients</p><p class="mt-1 text-xl font-black">${analysis.analysisDepth?.uniqueClients?.toLocaleString() || 0}</p></div>
    <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Busiest hour</p><p class="mt-1 text-sm font-black">${analysis.busiestHour?.hour || 'Unknown'} · ${analysis.busiestHour?.requests?.toLocaleString() || 0} requests</p></div>
    <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Bot traffic</p><p class="mt-1 text-xl font-black">${(analysis.botRequests || 0).toLocaleString()}</p></div>
    <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Transferred bytes</p><p class="mt-1 text-sm font-black">${formatBytes(analysis.bytes || 0)}</p></div>
    <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Top endpoint</p><p class="mt-1 truncate text-sm font-black" title="${escapeHtml(topEndpoint?.endpoint || 'N/A')}">${escapeHtml(topEndpoint?.endpoint || 'N/A')}</p></div>`;
  setText('#deep-analysis-status', `${analysis.methods.join(', ') || 'Unknown'} methods; ${topEndpoint ? `${topEndpoint.requests.toLocaleString()} requests to the busiest endpoint.` : 'No endpoint data.'}`);
  setText('#top-clients-context', 'Largest source IP activity in this log.');
  $('#top-clients').innerHTML = (analysis.topClients || []).map((client) =>
    `<li class="flex justify-between gap-3 rounded-lg bg-slate-50 p-2"><span class="font-mono">${escapeHtml(client.client)}</span><strong>${client.requests.toLocaleString()}</strong></li>`
  ).join('') || '<li class="text-slate-500">No client data available.</li>';
}

function incidentTrafficSnapshot(record) {
  const saved = record.trafficSnapshot;
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) return saved;
  if (typeof saved === 'string' && saved) {
    try {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
      throw new Error('The saved traffic snapshot is not an object.');
    } catch (error) {
      console.error('Unable to read the incident traffic snapshot', error);
    }
  }

  const notes = String(record.notes || '');
  const statusMatch = notes.match(/HTTP responses:\s*2xx\s*(\d+),\s*3xx\s*(\d+),\s*4xx\s*(\d+),\s*5xx\s*(\d+)/i);
  if (!statusMatch) return null;
  const requestsMatch = notes.match(/(\d+) valid request\(s\);\s*(\d+) malformed line\(s\)/i);
  const endpointMatch = notes.match(/Top endpoint:\s*(.+?)\s*\(([\d,]+) requests\)/i);
  const latencyMatch = notes.match(/Average latency\s*([\d,]+)\s*ms;\s*p95\s*([\d,]+)\s*ms/i);
  const endpoint = endpointMatch ? endpointMatch[1] : null;
  const valid = requestsMatch ? Number(requestsMatch[1]) : 0;
  return {
    valid,
    malformed: requestsMatch ? Number(requestsMatch[2]) : 0,
    status: {
      '2xx': Number(statusMatch[1]),
      '3xx': Number(statusMatch[2]),
      '4xx': Number(statusMatch[3]),
      '5xx': Number(statusMatch[4])
    },
    errorCodes: {},
    average: latencyMatch ? Number(latencyMatch[1].replace(/,/g, '')) : 0,
    p95: latencyMatch ? Number(latencyMatch[2].replace(/,/g, '')) : 0,
    bytes: 0,
    botRequests: 0,
    methods: [],
    topClients: [],
    busiestHour: null,
    peakErrorHour: null,
    endpoints: endpoint ? [{
      endpoint,
      requests: Number(endpointMatch[2].replace(/,/g, '')),
      average: latencyMatch ? Number(latencyMatch[1].replace(/,/g, '')) : null,
      errorRate: 0
    }] : [],
    analysisDepth: {
      hasLatencyData: Boolean(latencyMatch),
      uniqueEndpoints: endpoint ? 1 : 0,
      uniqueClients: 0
    }
  };
}

function renderSelectedIncidentTraffic(event) {
  const { record, analysis } = event.detail || {};
  if (!record) return;
  const snapshot = incidentTrafficSnapshot(record);
  const status = snapshot?.status || {};
  const statusValues = ['2xx', '3xx', '4xx', '5xx'].map((bucket) => Math.max(0, Number(status[bucket]) || 0));
  const max = Math.max(...statusValues, 1);

  setText('#status-chart-title', 'Selected Incident · HTTP Status');
  setText('#status-chart-description', snapshot
    ? `HTTP response counts saved with ${record.title}.`
    : `No HTTP response breakdown is stored with ${record.title}.`);
  document.querySelectorAll('.status-bar').forEach((bar, index) => {
    const bucket = bar.dataset.status;
    const count = statusValues[index];
    bar.style.height = `${count ? Math.max(4, Math.round((count / max) * 160)) : 4}px`;
    bar.title = `${bucket}: ${count}`;
    bar.setAttribute('aria-label', `${bucket}: ${count}`);
  });

  const category = escapeHtml(record.category || 'other');
  const impact = Math.max(0, Number(record.impactMinutes) || 0);
  const clientErrors = Number(status['4xx']) || 0;
  const serverErrors = Number(status['5xx']) || 0;
  const errorContent = snapshot
    ? `<div class="border-l-4 border-red-400 pl-3">
        <p class="font-bold">${(clientErrors + serverErrors).toLocaleString()} HTTP errors · ${escapeHtml(record.title)}</p>
        <p class="text-sm text-slate-500">${clientErrors.toLocaleString()} client errors and ${serverErrors.toLocaleString()} server errors in the saved log snapshot.</p>
      <p class="text-sm text-slate-500">${Object.entries(snapshot.errorCodes || {}).filter(([, count]) => Number(count) > 0).sort((first, second) => Number(first[0]) - Number(second[0])).map(([code, count]) => `${escapeHtml(code)} × ${(Number(count) || 0).toLocaleString()}`).join(', ') || 'No individual HTTP error codes were saved.'}</p>
      </div>
      <div class="border-l-4 border-amber-400 pl-3">
        <p class="font-bold">${analysis?.impactAlert ? 'Impact alert' : 'Incident impact'}</p>
        <p class="text-sm text-slate-500">${impact.toLocaleString()} impact minutes${analysis?.impactAlert ? ' · exceeds the configured threshold' : ''}${snapshot.peakErrorHour?.hour ? ` · peak error hour ${escapeHtml(snapshot.peakErrorHour.hour)}` : ''}.</p>
      </div>`
    : `<div class="border-l-4 border-amber-400 pl-3">
        <p class="font-bold">${escapeHtml(record.title)} · ${category}</p>
        <p class="text-sm text-slate-500">This handover has no saved HTTP error-code breakdown.</p>
      </div>
      <div class="border-l-4 ${analysis?.impactAlert ? 'border-red-400' : 'border-slate-300'} pl-3">
        <p class="font-bold">${analysis?.impactAlert ? 'Impact alert' : 'Incident impact'}</p>
        <p class="text-sm text-slate-500">${impact.toLocaleString()} impact minutes${analysis?.impactAlert ? ' · exceeds the configured threshold' : ''}.</p>
      </div>`;
  $('#error-spikes').innerHTML = errorContent;

  if (snapshot) {
    const topEndpoint = snapshot.endpoints?.[0];
    const uniqueEndpoints = Number(snapshot.analysisDepth?.uniqueEndpoints) || snapshot.endpoints?.length || 0;
    const uniqueClients = Number(snapshot.analysisDepth?.uniqueClients) || 0;
    $('#deep-analysis-grid').innerHTML = `
      <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Unique endpoints</p><p class="mt-1 text-xl font-black">${uniqueEndpoints.toLocaleString()}</p></div>
      <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Unique clients</p><p class="mt-1 text-xl font-black">${uniqueClients.toLocaleString()}</p></div>
      <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Busiest hour</p><p class="mt-1 text-sm font-black">${escapeHtml(snapshot.busiestHour?.hour || 'Unknown')} · ${(Number(snapshot.busiestHour?.requests) || 0).toLocaleString()} requests</p></div>
      <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Bot traffic</p><p class="mt-1 text-xl font-black">${(Number(snapshot.botRequests) || 0).toLocaleString()}</p></div>
      <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Transferred bytes</p><p class="mt-1 text-sm font-black">${formatBytes(Number(snapshot.bytes) || 0)}</p></div>
      <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Top endpoint</p><p class="mt-1 truncate text-sm font-black" title="${escapeHtml(topEndpoint?.endpoint || 'N/A')}">${escapeHtml(topEndpoint?.endpoint || 'N/A')}</p></div>`;
    setText('#deep-analysis-status',
      `${record.title} · ${snapshot.methods?.join(', ') || 'Method data unavailable'} · saved access-log snapshot.`);
    setText('#top-clients-context', `Source clients saved with ${record.title}.`);
    $('#top-clients').innerHTML = (snapshot.topClients || []).map((client) =>
      `<li class="flex justify-between gap-3 rounded-lg bg-slate-50 p-2"><span class="font-mono">${escapeHtml(client.client)}</span><strong>${(Number(client.requests) || 0).toLocaleString()}</strong></li>`
    ).join('') || '<li class="text-slate-500">No client data was saved with this incident.</li>';
    return;
  }

  const cluster = analysis?.clusterId ? `Cluster ${analysis.clusterId}` : 'No proximity cluster';
  const location = Number.isFinite(record.latitude) && Number.isFinite(record.longitude)
    ? `${record.latitude.toFixed(5)}, ${record.longitude.toFixed(5)}`
    : 'Location pending';
  const topEndpoint = String(record.notes || '').match(/Top endpoint:\s*(.+?)(?:\.|$)/i)?.[1] || 'Not recorded';
  $('#deep-analysis-grid').innerHTML = `
    <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Incident category</p><p class="mt-1 text-sm font-black">${category}</p></div>
    <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Impact duration</p><p class="mt-1 text-xl font-black">${impact.toLocaleString()} min</p></div>
    <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Impact alert</p><p class="mt-1 text-sm font-black">${analysis?.impactAlert ? 'Yes' : 'No'}</p></div>
    <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Proximity</p><p class="mt-1 text-sm font-black">${escapeHtml(cluster)}</p></div>
    <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Location</p><p class="mt-1 text-sm font-black">${escapeHtml(location)}</p></div>
    <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">Endpoint evidence</p><p class="mt-1 truncate text-sm font-black" title="${escapeHtml(topEndpoint)}">${escapeHtml(topEndpoint)}</p></div>`;
  setText('#deep-analysis-status', `Selected handover record · ${record.title} · No traffic snapshot is attached.`);
  setText('#top-clients-context', `Client data for ${record.title}.`);
  $('#top-clients').innerHTML = '<li class="text-slate-500">No source-client identities were stored with this handover record.</li>';
}

function renderIncidentEndpointSummary(analysis) {
  const labels = {
    '5xx': '5xx errors',
    latency: 'Latency',
    availability: 'Availability',
    capacity: 'Capacity',
    other: 'Other'
  };
  const categories = new Map();
  (analysis.entries || []).forEach((entry) => {
    const category = labels[entry.category] ? entry.category : 'other';
    const summary = categories.get(category) || { count: 0, impactTotal: 0, alerts: 0 };
    summary.count += 1;
    summary.impactTotal += Number(entry.impactMinutes) || 0;
    if (entry.impactAlert) summary.alerts += 1;
    categories.set(category, summary);
  });

  setText('#endpoint-title', 'Incident Analysis by Category');
  setText('#endpoint-analysis-context',
    `${analysis.total.toLocaleString()} incident notes · grouped from the latest proximity analysis.`);
  setText('#endpoint-name-heading', 'Incident Category');
  setText('#endpoint-count-heading', 'Notes');
  setText('#endpoint-latency-heading', 'Average Impact');
  setText('#endpoint-errors-heading', 'Impact Alerts');
  const rows = [...categories.entries()]
    .sort((first, second) => second[1].count - first[1].count)
    .map(([category, summary]) => `
      <tr class="incident-analysis-row" data-incident-category="${escapeHtml(category)}">
        <td class="px-5 py-4 font-semibold">${escapeHtml(labels[category])}</td>
        <td class="px-5 py-4">${summary.count.toLocaleString()}</td>
        <td class="px-5 py-4">${(summary.impactTotal / summary.count).toFixed(1)} min</td>
        <td class="px-5 py-4">${summary.alerts.toLocaleString()} (${((summary.alerts / summary.count) * 100).toFixed(1)}%)</td>
      </tr>`).join('');
  $('#endpoint-table').innerHTML = rows ||
    '<tr><td class="px-5 py-4 text-slate-500" colspan="4">No incident analysis is available.</td></tr>';
}

function highlightIncidentEndpoint(event) {
  const { record, analysis } = event.detail || {};
  if (!record) return;
  if (!document.querySelector('.incident-analysis-row') && analysis) {
    renderIncidentEndpointSummary({ entries: [analysis], total: 1 });
  }
  document.querySelectorAll('.incident-analysis-row').forEach((row) => {
    row.classList.toggle('is-selected', row.dataset.incidentCategory === record.category);
  });
  const details = [
    `Selected incident: ${record.title}`,
    record.category,
    analysis?.clusterId ? `cluster ${analysis.clusterId}` : 'not in a proximity cluster',
    analysis?.impactAlert ? 'impact alert' : 'no impact alert'
  ];
  setText('#endpoint-analysis-context', details.join(' · '));
}

function publishLogAnalysis(analysis) {
  window.dispatchEvent(new CustomEvent('logpulse:log-analysis', { detail: analysis }));
}

async function processLog(text, sourceName) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) throw new Error('The selected log is empty.');
  showStatus(`Processing ${sourceName} in the background...`);
  const analysis = await analyzeLines(lines);
  analysis.createdAt = Date.now();
  analysis.sourceName = sourceName;
  renderAnalysis(analysis);
  publishLogAnalysis(analysis);
  try {
    analysis.id = await saveAnalysis(analysis);
    safelyStore(sessionStorage, 'logpulse-last-source', sourceName);
    showStatus(`${sourceName}: ${analysis.valid} requests processed; ${analysis.malformed} malformed line(s).`);
  } catch (error) {
    console.error(error);
    showStatus('Analysis completed, but it could not be saved to IndexedDB.', true);
  }
}

function bindUpload() {
  $('#log-file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      showStatus(`Reading ${file.name} in small chunks...`);
      const analysis = await analyzeFile(file);
      analysis.createdAt = Date.now();
      analysis.sourceName = file.name;
      renderAnalysis(analysis);
      publishLogAnalysis(analysis);
      analysis.id = await saveAnalysis(analysis);
      safelyStore(sessionStorage, 'logpulse-last-source', file.name);
      showStatus(`${file.name}: ${analysis.valid} requests processed; ${analysis.malformed} malformed line(s).`);
    } catch (error) {
      console.error(error);
      showStatus(error.message, true);
    }
  });
  $('#sample-log').addEventListener('click', () => processLog(SAMPLE_LOG, 'sample.log').catch((error) => showStatus(error.message, true)));
}

function bindFilters() {
  document.querySelectorAll('input[name="signal"]').forEach((input) => input.addEventListener('change', (event) => {
    safelyStore(sessionStorage, 'logpulse-filter', event.target.parentElement.textContent.trim());
  }));
  $('#reset-filter').addEventListener('click', () => {
    document.querySelectorAll('input[name="signal"]').forEach((input) => {
      input.checked = false;
    });
    try {
      sessionStorage.removeItem('logpulse-filter');
    } catch (error) {
      console.error('Unable to clear session filter', error);
    }
  });
  try {
    const savedFilter = sessionStorage.getItem('logpulse-filter');
    const input = [...document.querySelectorAll('input[name="signal"]')]
      .find((candidate) => candidate.parentElement.textContent.trim() === savedFilter);
    if (input) input.checked = true;
  } catch (error) {
    console.error('Unable to restore session filter', error);
  }
}

function bindLocation() {
  $('#location-button').addEventListener('click', () => {
    if (!navigator.geolocation) {
      setText('#location-status', 'Geolocation is unavailable in this browser.');
      return;
    }
    setText('#location-status', 'Requesting location permission...');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setText('#location-status', `Location ready: ${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}`),
      (error) => setText('#location-status', error.code === 1 ? 'Location permission was denied.' : 'Location is currently unavailable.'),
      { enableHighAccuracy: false, timeout: 10000 }
    );
  });
}

function bindWorkerDemo() {
  $('#worker-button').addEventListener('click', async () => {
    const lines = Array.from({ length: 50000 }, (_, index) => `127.0.0.1 - - [18/Nov/2026:09:00:00 +0000] "GET /stress/${index % 20} HTTP/1.1" ${index % 10 === 0 ? 500 : 200} 512 "-" "Worker" ${50 + (index % 900)}`);
    setText('#worker-status', 'Processing 50,000 records without blocking the page...');
    try {
      const result = await analyzeLines(lines);
      setText('#worker-status', `Worker complete: ${result.valid.toLocaleString()} records processed.`);
    } catch (error) {
      console.error(error);
      setText('#worker-status', error.message);
    }
  });
}

function bindExport() {
  $('#export-report').addEventListener('click', () => {
    if (!state.analysis) {
      showStatus('Load a log before exporting a report.', true);
      return;
    }
    const blob = new Blob([JSON.stringify(state.analysis, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'logpulse-report.json';
    link.click();
    URL.revokeObjectURL(link.href);
  });
}

function bindClipboard() {
  $('#copy-summary').addEventListener('click', async () => {
    if (!state.analysis) {
      showStatus('Load a log before copying a summary.', true);
      return;
    }
    const analysis = state.analysis;
    const topEndpoint = analysis.endpoints[0];
    const summary = [
      `LogPulse analysis: ${analysis.sourceName || 'Unsaved log'}`,
      `Requests: ${analysis.valid.toLocaleString()}`,
      `Malformed lines: ${analysis.malformed.toLocaleString()}`,
      `HTTP 4xx/5xx: ${analysis.status['4xx']} / ${analysis.status['5xx']}`,
      `Unique endpoints: ${analysis.analysisDepth?.uniqueEndpoints || 0}`,
      `Unique clients: ${analysis.analysisDepth?.uniqueClients || 0}`,
      `Bot requests: ${analysis.botRequests || 0}`,
      `Top endpoint: ${topEndpoint?.endpoint || 'N/A'} (${topEndpoint?.requests || 0} requests)`,
      `Busiest hour: ${analysis.busiestHour?.hour || 'Unknown'}`
    ].join('\n');

    if (!navigator.clipboard?.writeText) {
      showStatus('The Clipboard API is unavailable in this browser.', true);
      return;
    }
    try {
      await navigator.clipboard.writeText(summary);
      showStatus('Incident summary copied to the clipboard.');
    } catch (error) {
      console.error(error);
      showStatus('Clipboard access was denied. Copying the summary failed.', true);
    }
  });
}

function bindHandoverForm() {
  $('.contact-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!event.currentTarget.checkValidity()) {
      event.currentTarget.reportValidity();
      return;
    }
    showStatus(`Handover prepared for ${$('#oncall-email').value}.`);
  });
}

function bindIncidentVisualisations() {
  window.addEventListener('logpulse:incident-analysis', (event) => {
    if (!event.detail.total) {
      if (state.analysis) renderAnalysis(state.analysis);
      return;
    }
    renderIncidentEndpointSummary(event.detail);
  });
  window.addEventListener('logpulse:incident-selected', (event) => {
    highlightIncidentEndpoint(event);
    renderSelectedIncidentTraffic(event);
  });
}

async function initialise() {
  loadPreferences();
  bindPreferences();
  bindUpload();
  bindFilters();
  bindLocation();
  bindWorkerDemo();
  bindExport();
  bindClipboard();
  bindHandoverForm();
  bindIncidentVisualisations();
  createWorker();
  try {
    state.database = await openDatabase();
    setText('#engine-status', 'Processing engine online · IndexedDB connected');
    const latest = await getLatestAnalysis();
    if (latest) {
      renderAnalysis(latest);
      showStatus(`Restored ${latest.sourceName} from IndexedDB.`);
    }
  } catch (error) {
    console.error(error);
    setText('#engine-status', 'Storage unavailable');
    showStatus('IndexedDB is unavailable; analysis still works for this session.', true);
  }
}

window.addEventListener('DOMContentLoaded', initialise);
