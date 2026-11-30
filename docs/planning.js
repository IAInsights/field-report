export function usesPlanningLocations(report) {
  return report.config?.mode === 'shift' &&
    (report.slug === 'extime-hospitality' || report.config.terminal_source === 'gi_schedule');
}

// Preserve an existing catalogue key so destinations scoped to that place still match.
export function planningLocationKey(config, location, locations) {
  const terminals = config.terminals || [];
  const linked = terminals.filter(t => String(t.gi_store_id) === String(location.id));
  if (linked.length === 1) return linked[0].value;
  if (linked.length > 1) return 'gi_' + location.id;
  const name = String(location.store || '').trim().toLowerCase();
  if (!name || locations?.filter(p => String(p.store || '').trim().toLowerCase() === name).length !== 1) return 'gi_' + location.id;
  const legacy = terminals.filter(t => t.gi_store_id == null && t.label.trim().toLowerCase() === name);
  return legacy.length === 1 ? legacy[0].value : 'gi_' + location.id;
}
