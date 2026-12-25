/** Defines which Watcher training material a verified caller may retrieve. */
export function getWatcherKnowledgeAccess(isAdmin: boolean) {
  return {
    includeGlobalTraining: isAdmin,
  };
}

/** Global chapter context is only safe when an administrator omits sanctuary scope. */
export function canReadUnscopedWatcherChapters(
  isAdmin: boolean,
  hasSanctuaryScope: boolean,
  primaryRoomFallback: boolean,
): boolean {
  return isAdmin && (!hasSanctuaryScope || primaryRoomFallback);
}
