export const normTitle = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function thumbnailUrl(episode, showImage) {
  return episode.youtubeId
    ? `https://i.ytimg.com/vi/${episode.youtubeId}/hqdefault.jpg`
    : showImage;
}

// The live channel feed is the source of truth: an exact title match replaces a stored id
// (covers deleted and re-uploaded videos, which has happened to E83 and E86).
export function matchUploads(episodes, uploads) {
  const byTitle = new Map(uploads.map(u => [normTitle(u.title), u.videoId]));
  for (const ep of episodes) ep.youtubeId = byTitle.get(normTitle(ep.title)) ?? ep.youtubeId ?? null;
}
