importScripts('analysis.js');

self.onmessage = ({ data }) => {
  if (data.type !== 'analyse') return;
  const startedAt = performance.now();
  const result = self.LogPulseIncidentAnalysis.analyseIncidents(
    data.records,
    data.settings.radiusMeters,
    data.settings.impactThresholdMinutes,
    (percent) => self.postMessage({ type: 'progress', percent })
  );
  self.postMessage({
    type: 'complete',
    durationMs: performance.now() - startedAt,
    result
  });
};
