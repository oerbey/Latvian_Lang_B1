let guarded = false;

function warn(event) {
  event.preventDefault();
}

/**
 * Let the browser ask before it closes or reloads a tab that holds the only copy of some answers.
 * The listener exists only while it is needed, because it can keep a page out of the back cache.
 * @param {boolean} active
 */
export function guardUnsaved(active) {
  if (active === guarded) return;
  guarded = active;
  if (active) window.addEventListener('beforeunload', warn);
  else window.removeEventListener('beforeunload', warn);
}
