export function safeReplayExportFilename(recordId) {
  const safeId = String(recordId || "match")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 48);
  return `hex-snake-replay-${safeId || "match"}.json`;
}

export function buildReplayExportPayload(record, normalizeRecord = (value) => value) {
  return {
    format: "hex-snake-replay",
    version: 1,
    exportedAt: new Date().toISOString(),
    record: normalizeRecord(record),
  };
}

export function parseImportedReplayPayload(
  rawText,
  {
    maxSnapshots = 900,
    normalizeRecord = (value) => value,
    titleFor = () => "",
  } = {},
) {
  if (typeof rawText !== "string" || !rawText.trim()) {
    return { ok: false, error: "匯入失敗：檔案內容為空。" };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "匯入失敗：JSON 格式無效。" };
  }
  const candidate =
    parsed && typeof parsed === "object" && parsed.record && typeof parsed.record === "object"
      ? parsed.record
      : parsed;
  if (!candidate || typeof candidate !== "object" || !Array.isArray(candidate.snapshots) || candidate.snapshots.length < 2) {
    return { ok: false, error: "匯入失敗：缺少有效重播影格資料。" };
  }
  const firstFrame = candidate.snapshots[0];
  if (!firstFrame || typeof firstFrame !== "object" || !Array.isArray(firstFrame.snake)) {
    return { ok: false, error: "匯入失敗：重播影格格式不相容。" };
  }
  const normalized = normalizeRecord({
    ...candidate,
    id:
      typeof candidate.id === "string" && candidate.id.trim()
        ? candidate.id.trim()
        : `replay-import-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: candidate.createdAt || new Date().toISOString(),
    snapshots: candidate.snapshots.slice(0, maxSnapshots),
  });
  if (!normalized.title) normalized.title = titleFor(normalized);
  return { ok: true, record: normalized };
}
