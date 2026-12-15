export function proposalLink(slug) {
  return `${window.location.origin}/p/${encodeURIComponent(slug)}`;
}
