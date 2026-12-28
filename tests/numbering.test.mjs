import { describe, it, expect } from 'vitest';
import { resolveNumber, isHidden, mergeEpisodes } from '../scripts/lib/numbering.mjs';

const registry = [
  { number: 100, id: 'E100-S3E43', title: 'The Banker Who Quit His Job To Run A Backyard Ultra Empire', spotifyId: 'sp100', youtubeId: 'yt100' },
  { number: 85, id: 'E85-S3E28', title: 'The Greatest Heist In Mining History', spotifyId: 'sp85', youtubeId: 'yt85',
    pubDate: '2026-07-19T19:00:00.000Z', duration: '1 hr 8 min', descriptionHtml: '<p>Two brothers swap theft stories.</p>' },
  { number: 59, id: 'E59-S3E2', hidden: true },
];
const feedEp = (title, season, episode, extra = {}) => ({
  title, season, episode, slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  descriptionHtml: '<p>x</p>', excerpt: 'x', pubDate: '2026-12-27T18:00:00.000Z', duration: '1 hr', audioUrl: 'https://a/b.mp3', youtubeId: null, ...extra,
});

describe('resolveNumber', () => {
  it('counts season 3 from 57', () => {
    expect(resolveNumber({ title: 'Heaps Normal Finally Cracked', season: 3, episode: 51 }, registry)).toBe(108);
  });
  it('trusts a number in the title over the season tag', () => {
    expect(resolveNumber({ title: "#042 - Backyard ultra world record", season: 2, episode: 24 }, registry)).toBe(42);
    expect(resolveNumber({ title: '#058 – We Built Something', season: 3, episode: 1 }, registry)).toBe(58);
  });
  it('uses the registry title when the feed has no season', () => {
    expect(resolveNumber({ title: 'The greatest heist in mining history!', season: null, episode: null }, registry)).toBe(85);
  });
  it('keeps the number when a title is changed later in Spotify', () => {
    const reg = [...registry, { number: 109, id: 'E109-S4E1', title: 'First one of the new year' }];
    expect(resolveNumber({ title: 'Something else now', season: 4, episode: 1 }, reg)).toBe(109);
    expect(resolveNumber({ title: 'Something else now', season: 4, episode: 11 }, reg)).toBeNull();
  });
  it('gives no number rather than guessing', () => {
    expect(resolveNumber({ title: '#Bonus - Find That Dog', season: 2, episode: null }, registry)).toBeNull();
    expect(resolveNumber({ title: 'First one of the new year', season: 4, episode: 1 }, registry)).toBeNull();
  });
});

describe('isHidden', () => {
  it('drops E59 however it is labelled', () => {
    expect(isHidden({ title: 'Anything at all', season: 3, episode: 2 }, registry)).toBe(true);
    expect(isHidden({ title: '#059 - Something', season: null, episode: null }, registry)).toBe(true);
    expect(isHidden({ title: '#59 Something', season: null, episode: null }, registry)).toBe(true);
  });
  it('leaves everything else alone', () => {
    expect(isHidden({ title: '#590 - Far future', season: 9, episode: 9 }, registry)).toBe(false);
    expect(isHidden({ title: '#058 – We Built Something', season: 3, episode: 1 }, registry)).toBe(false);
    expect(isHidden({ title: '#Bonus - Find That Dog', season: 2, episode: null }, registry)).toBe(false);
  });
});

describe('mergeEpisodes', () => {
  const feed = [
    feedEp('Heaps Normal Finally Cracked', 3, 51),
    feedEp('The Banker Who Quit His Job To Run A Mackyard Ultra Empire', 3, 43, { pubDate: '2026-11-01T18:00:00.000Z' }),
    feedEp('Goals', 3, 2, { pubDate: '2026-01-18T18:00:00.000Z' }),
    feedEp('#Bonus - Find That Dog', 2, null, { pubDate: '2025-08-20T00:00:00.000Z' }),
  ];
  const out = mergeEpisodes(feed, registry);
  const by = (n) => out.find((e) => e.number === n);

  it('matches pictures by number even when the titles differ', () => {
    expect(by(100).youtubeId).toBe('yt100');
    expect(by(100).spotifyId).toBe('sp100');
  });
  it('adds an episode the feed is missing', () => {
    expect(by(85)).toMatchObject({ slug: 'the-greatest-heist-in-mining-history', label: 'EP 85', excerpt: 'Two brothers swap theft stories.' });
  });
  it('never lists E59', () => {
    expect(out.some((e) => e.title === 'Goals' || e.number === 59)).toBe(false);
  });
  it('labels a bonus without a number, and gives it nobody else\'s picture', () => {
    const b = out.find((e) => e.title.includes('Bonus'));
    expect(b).toMatchObject({ number: null, label: 'Bonus', youtubeId: null, spotifyId: null });
  });
  it('is newest first', () => {
    expect(out.map((e) => e.number)).toEqual([108, 100, 85, null]);
  });
  it('lists an episode once when it comes back to the feed', () => {
    const back = mergeEpisodes([...feed, feedEp('The Greatest Heist In Mining History', 3, 28)], registry);
    expect(back.filter((e) => e.number === 85)).toHaveLength(1);
  });
  it('shows an unnumbered new episode without a label', () => {
    const [e] = mergeEpisodes([feedEp('First one of the new year', 4, 1)], []);
    expect(e).toMatchObject({ number: null, label: '' });
  });
});
