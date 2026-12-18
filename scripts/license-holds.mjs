export function parseHeldSourceIds(value = '[]') {
  let ids;
  try {
    ids = JSON.parse(value);
  } catch (error) {
    throw new Error(`FILLPROMPT_LICENSE_HOLD_SOURCES must be a JSON array: ${error.message}`);
  }
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id))) {
    throw new Error('FILLPROMPT_LICENSE_HOLD_SOURCES must be a JSON array of source IDs');
  }
  return new Set(ids);
}

export function retainHeldRows(importedRows, lastGoodRows, heldSourceIds) {
  if (!Array.isArray(importedRows) || !Array.isArray(lastGoodRows)) {
    throw new TypeError('Prompt rows and last-good rows must be arrays');
  }
  const held = heldSourceIds instanceof Set ? heldSourceIds : new Set(heldSourceIds);
  return [
    ...importedRows.filter((row) => !held.has(row.source)),
    ...lastGoodRows.filter((row) => held.has(row.source)),
  ];
}
