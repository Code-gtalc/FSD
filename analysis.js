(function (root) {
  function haversineMeters(first, second) {
    const radians = (degrees) => degrees * Math.PI / 180;
    const latitudeDelta = radians(second.latitude - first.latitude);
    const longitudeDelta = radians(second.longitude - first.longitude);
    const firstLatitude = radians(first.latitude);
    const secondLatitude = radians(second.latitude);
    const value = Math.sin(latitudeDelta / 2) ** 2 +
      Math.cos(firstLatitude) * Math.cos(secondLatitude) *
      Math.sin(longitudeDelta / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
  }

  function analyseIncidents(records, radiusMeters, impactThreshold, onProgress) {
    const parent = new Int32Array(records.length);
    const rank = new Uint8Array(records.length);
    const located = [];
    const cells = new Map();
    const progress = typeof onProgress === 'function' ? onProgress : () => {};
    let originLatitude = 0;
    let originLongitude = 0;
    const radius = Math.max(1, Number(radiusMeters) || 152);

    records.forEach((record, index) => {
      parent[index] = index;
      if (Number.isFinite(record.latitude) && Number.isFinite(record.longitude) &&
          record.latitude >= -90 && record.latitude <= 90 &&
          record.longitude >= -180 && record.longitude <= 180) {
        located.push(index);
        originLatitude += record.latitude;
        originLongitude += record.longitude;
      }
    });
    if (located.length) {
      originLatitude /= located.length;
      originLongitude /= located.length;
    }

    function find(index) {
      let rootIndex = index;
      while (parent[rootIndex] !== rootIndex) {
        parent[rootIndex] = parent[parent[rootIndex]];
        rootIndex = parent[rootIndex];
      }
      return rootIndex;
    }

    function join(first, second) {
      let firstRoot = find(first);
      let secondRoot = find(second);
      if (firstRoot === secondRoot) return;
      if (rank[firstRoot] < rank[secondRoot]) [firstRoot, secondRoot] = [secondRoot, firstRoot];
      parent[secondRoot] = firstRoot;
      if (rank[firstRoot] === rank[secondRoot]) rank[firstRoot] += 1;
    }

    const longitudeScale = 111320 * Math.max(0.01, Math.cos(originLatitude * Math.PI / 180));
    for (let position = 0; position < located.length; position += 1) {
      const index = located[position];
      const record = records[index];
      const x = (record.longitude - originLongitude) * longitudeScale;
      const y = (record.latitude - originLatitude) * 111320;
      const cellX = Math.floor(x / radius);
      const cellY = Math.floor(y / radius);

      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          const neighbours = cells.get(`${cellX + dx}:${cellY + dy}`);
          if (!neighbours) continue;
          neighbours.forEach((otherIndex) => {
            if (haversineMeters(record, records[otherIndex]) <= radius) join(index, otherIndex);
          });
        }
      }
      const cellKey = `${cellX}:${cellY}`;
      if (!cells.has(cellKey)) cells.set(cellKey, []);
      cells.get(cellKey).push(index);
      const interval = Math.max(1, Math.floor(located.length / 20));
      if (position % interval === 0) {
        progress(10 + Math.floor(position / Math.max(1, located.length) * 80));
      }
    }

    const sizes = new Map();
    located.forEach((index) => {
      const rootIndex = find(index);
      sizes.set(rootIndex, (sizes.get(rootIndex) || 0) + 1);
    });
    const groupIds = new Map();
    let nextId = 1;
    sizes.forEach((size, rootIndex) => {
      if (size > 1) {
        groupIds.set(rootIndex, nextId);
        nextId += 1;
      }
    });

    const entries = records.map((record, index) => ({
      ...record,
      clusterId: groupIds.get(find(index)) || null,
      impactAlert: Number(record.impactMinutes) > Number(impactThreshold)
    }));
    const clusterCount = new Set(entries.map((entry) => entry.clusterId).filter(Boolean)).size;
    progress(100);
    return {
      entries,
      total: entries.length,
      locatedCount: located.length,
      pendingCount: entries.length - located.length,
      clusterCount,
      impactAlertCount: entries.filter((entry) => entry.impactAlert).length,
      radiusMeters: radius
    };
  }

  root.LogPulseIncidentAnalysis = { analyseIncidents, haversineMeters };
})(typeof self === 'undefined' ? window : self);
