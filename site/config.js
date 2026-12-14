// Where the landing page reads releases from. Change `repo` if the installers move to another repository.
// The page first asks GitHub directly (works when that repository is public), then falls back to
// release.json, which the "Landing page" workflow writes on every release (works for private ones too).
window.DRAFTROOM = {
  repo: "sarvan-2187/DraftRoom",
};
