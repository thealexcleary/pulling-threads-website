import { slugify, excerptFrom, sanitizeHtml } from './episodes.mjs';
import { normTitle } from './thumbnails.mjs';

// Total episode number = offset + the feed's episode number for that season. Only seasons whose feed numbers are
// reliable belong here (season 2's aren't, but those titles carry their own #NNN). Later seasons don't need a line: the
// pipeline adds each new episode to the registry.
const SEASON_OFFSET = { 3: 57 };

const titleNumber = (title) => {
  const m = String(title).match(/^\s*#0*(\d+)\b/);
  return m ? Number(m[1]) : null;
};

// The real episode number, or null. It never falls back to counting: a gap in the feed used to shift every number.
export function resolveNumber({ title, season, episode }, registry) {
  const known = registry.find((r) => r.title && normTitle(r.title) === normTitle(title));
  if (known) return known.number;
  const inTitle = titleNumber(title);
  if (inTitle !== null) return inTitle;
  // "E109-S4E1" says it too, so a title changed later in Spotify keeps its number and picture. Not season 2: its
  // feed numbers are wrong.
  const byId = season >= 3 && episode && registry.find((r) => r.id?.endsWith(`-S${season}E${episode}`));
  if (byId) return byId.number;
  if (episode && SEASON_OFFSET[season] !== undefined) return SEASON_OFFSET[season] + Number(episode);
  return null;
}

export function isHidden(item, registry) {
  const number = resolveNumber(item, registry);
  return number !== null && registry.some((r) => r.hidden && r.number === number);
}

const labelFor = (number, title) => {
  if (number !== null) return `EP ${number}`;
  return /^\s*#?bonus\b/i.test(title) ? 'Bonus' : '';
};

// Feed episodes plus registry episodes the feed is missing, minus hidden ones, newest first.
export function mergeEpisodes(feedEpisodes, registry) {
  const byNumber = new Map(registry.map((r) => [r.number, r]));
  const episodes = feedEpisodes.filter((ep) => !isHidden(ep, registry)).map((ep) => {
    const number = resolveNumber(ep, registry);
    const known = number === null ? undefined : byNumber.get(number);
    return {
      ...ep, number, label: labelFor(number, ep.title),
      youtubeId: known?.youtubeId ?? null, spotifyId: known?.spotifyId ?? null,
    };
  });

  const listed = new Set(episodes.map((ep) => ep.number));
  for (const r of registry) {
    if (r.hidden || listed.has(r.number) || !r.pubDate) continue;
    const descriptionHtml = sanitizeHtml(r.descriptionHtml ?? '');
    episodes.push({
      number: r.number, label: labelFor(r.number, r.title), slug: slugify(r.title), title: r.title,
      descriptionHtml, excerpt: excerptFrom(descriptionHtml), pubDate: r.pubDate, duration: r.duration ?? '',
      audioUrl: null, youtubeId: r.youtubeId ?? null, spotifyId: r.spotifyId ?? null,
    });
  }
  return episodes.sort((a, b) => b.pubDate.localeCompare(a.pubDate));
}
