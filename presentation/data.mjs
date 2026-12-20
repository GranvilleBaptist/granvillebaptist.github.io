import { parseEvents } from '../assets/js/events.mjs';
import { parseNews, parseVerse, selectHomeNews } from '../assets/js/news.mjs';
import { parseChurchInfo } from '../assets/js/site.mjs';
import { parsePhotoManifest } from '../assets/js/gallery.mjs';
import { churchToday, upcomingDays } from '../assets/js/upcoming.mjs';

export const DURATIONS = Object.freeze({ welcome: 10000, verse: 30000, news: 15000, events: 15000, special: 20000, missions: 15000, photo: 10000 });
const fullDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' });
const siteRoot = new URL('../', import.meta.url);

export function splitText(value, limit = 550) {
  const words = String(value || '').trim().split(/\s+/).filter(Boolean);
  const pages = [];
  let page = '';
  for (const word of words) {
    if (page && page.length + word.length + 1 > limit) { pages.push(page); page = ''; }
    page += (page ? ' ' : '') + word;
  }
  if (page) pages.push(page);
  return pages.length ? pages : [''];
}

function pagesFor(slide) {
  const pages = splitText(slide.body);
  return pages.map((body, index) => ({ ...slide, body, id: `${slide.id}:${index}`, page: pages.length > 1 ? `${index + 1} / ${pages.length}` : '' }));
}

export function buildSlides(snapshot, today = churchToday()) {
  const { brand = {}, info = new Map(), verse, news = [], events = [], photos = [] } = snapshot;
  const title = brand.title || 'Granville Baptist Church';
  const welcome = { id: 'welcome', kind: 'welcome', label: brand.eyebrow || 'Welcome', title, body: brand.tagline || '', address: info.get('address') || '', duration: DURATIONS.welcome };
  const translation = info.get('verse.translation') || '';
  const reference = [verse?.title, translation && !verse?.title?.includes(translation) ? `(${translation})` : ''].filter(Boolean).join(' ');
  const verses = verse ? pagesFor({ id: 'verse', kind: 'verse', label: 'Verse of the Week', title: '', body: verse.body, reference, duration: DURATIONS.verse }) : [];
  const allDays = upcomingDays(events, today, info);
  const allEvents = allDays.flatMap(({ date, events: entries }) => entries.map(event => ({ ...event, date: date.toISOString().slice(0, 10) })));
  const selected = allEvents.map((event, index) => ({ ...event, order: index }))
    .sort((a, b) => Number(b.canceled) - Number(a.canceled) || a.order - b.order).slice(0, 10)
    .sort((a, b) => a.order - b.order);
  const eventSlides = [];
  for (const { date } of allDays) {
    const key = date.toISOString().slice(0, 10);
    const entries = selected.filter(event => event.date === key);
    for (let index = 0; index < entries.length; index += 3) {
      const rows = entries.slice(index, index + 3);
      const changed = rows.some(event => event.canceled);
      const special = changed || rows.some(event => event.recurrence === 'dated');
      eventSlides.push({ id: `events:${key}:${index}`, kind: special ? 'special' : 'events', label: changed ? 'Schedule Update' : 'Coming Up at GBC', title: fullDate.format(date), rows, duration: special ? DURATIONS.special : DURATIONS.events });
    }
  }
  const todayKey = today.toISOString().slice(0, 10);
  const newsSlides = selectHomeNews(news, Infinity).filter(item => {
    const expires = info.get(`news_date.${item.title}`);
    if (expires && expires < todayKey) return false;
    const related = info.get(`news_event.${item.title}`);
    return !related || !allEvents.some(event => event.sourceTitle === related && (!expires || event.date === expires));
  }).flatMap(item => {
    const displayedTitle = info.get(`news_label.${item.title}`) || item.title;
    const missions = /mission|outreach|tithe/i.test(item.title + ' ' + displayedTitle);
    const kind = missions ? 'missions' : item.highlighted ? 'special' : 'news';
    return pagesFor({ id: `news:${item.title}`, kind, label: missions ? 'Missions & Outreach' : item.highlighted ? 'Church Announcement' : 'Church News', title: displayedTitle, body: item.body, duration: DURATIONS[kind] });
  });
  const updates = [...newsSlides.filter(slide => slide.kind === 'missions'), ...eventSlides, ...newsSlides.filter(slide => slide.kind !== 'missions')];
  const textSlides = [welcome, ...verses];
  updates.forEach((slide, index) => {
    textSlides.push(slide);
    if ((index + 1) % 3 === 0) textSlides.push(...verses.map(verseSlide => ({ ...verseSlide, id: `${verseSlide.id}:return:${index}` })));
  });
  if (updates.length && updates.length % 3) textSlides.push(...verses.map(slide => ({ ...slide, id: `${slide.id}:return:end` })));
  const slides = [];
  textSlides.forEach((slide, index) => {
    slides.push(slide);
    if (photos.length && slide.kind !== 'welcome') slides.push({ id: `photo:${index}`, kind: 'photo', duration: DURATIONS.photo });
  });
  if (photos.length && slides.length === 1) slides.push({ id: 'photo:only', kind: 'photo', duration: DURATIONS.photo });
  return slides;
}

export class PhotoQueue {
  constructor() { this.seen = new Set(); this.last = ''; }
  next(photos) {
    if (!photos.length) return '';
    const available = new Set(photos);
    this.seen = new Set([...this.seen].filter(name => available.has(name)));
    let remaining = photos.filter(name => !this.seen.has(name));
    if (!remaining.length) {
      this.seen.clear();
      remaining = photos.filter(name => name !== this.last);
      if (!remaining.length) remaining = photos;
    }
    const next = remaining[0];
    this.seen.add(next);
    this.last = next;
    return next;
  }
}

export function reconcileSlides(previous, next, index) {
  const current = previous[index];
  const found = next.findIndex(slide => slide.id === current?.id);
  const nextIndex = found >= 0 ? found : Math.min(index, next.length - 1);
  return { index: Math.max(0, nextIndex), changed: JSON.stringify(current) !== JSON.stringify(next[nextIndex]) };
}

export class ContentStore {
  constructor({ fetcher = (...args) => globalThis.fetch(...args), brand = {}, parseWelcome } = {}) {
    this.fetcher = fetcher;
    this.parseWelcome = parseWelcome;
    this.snapshot = { brand, info: new Map(), news: [], events: [], verse: null, photos: [] };
    this.pending = null;
  }
  refresh() {
    if (this.pending) return this.pending;
    this.pending = this.read().finally(() => { this.pending = null; });
    return this.pending;
  }
  async read() {
    const definitions = [
      ['events', 'church/events.csv', parseEvents],
      ['news', 'church/news.csv', parseNews],
      ['verse', 'church/verseoftheweek.csv', parseVerse],
      ['info', 'church/church-info.csv', text => text.trim() ? parseChurchInfo(text) : new Map()],
      ['photos', 'photos/gallery/photos.json', text => text.trim() ? parsePhotoManifest(text) : []],
    ];
    if (this.parseWelcome) definitions.push(['brand', 'index.html', this.parseWelcome]);
    const failed = [];
    await Promise.all(definitions.map(async ([key, path, parse]) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await this.fetcher(new URL(path, siteRoot), { cache: 'no-cache', signal: controller.signal });
        if (!response.ok) throw new Error(String(response.status));
        const value = parse(await response.text());
        this.snapshot[key] = value;
      } catch { failed.push(path); }
      finally { clearTimeout(timeout); }
    }));
    return { snapshot: this.snapshot, failed };
  }
}
