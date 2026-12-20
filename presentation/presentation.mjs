import { buildSlides, ContentStore, PhotoQueue } from './data.mjs';
import { Playback } from './playback.mjs';
import { churchToday } from '../assets/js/upcoming.mjs';

const photoDirectory = new URL('../photos/gallery/', import.meta.url);

export class PhotoPool {
  constructor({ makeImage = () => new Image() } = {}) { this.makeImage = makeImage; this.images = new Map(); this.generation = 0; }
  async sync(names) {
    const generation = ++this.generation;
    const desired = new Set(names);
    for (const name of this.images.keys()) if (!desired.has(name)) this.images.delete(name);
    const pending = names.filter(name => !this.images.get(name)?.ready);
    let cursor = 0;
    const worker = async () => {
      while (cursor < pending.length && generation === this.generation) {
        const name = pending[cursor++];
        const image = this.makeImage();
        const entry = { image, ready: false };
        this.images.set(name, entry);
        await new Promise(resolve => {
          const finish = ok => {
            clearTimeout(timeout);
            image.onload = null;
            image.onerror = null;
            entry.ready = ok;
            resolve();
          };
          const timeout = setTimeout(() => finish(false), 12000);
          image.onload = async () => {
            try { if (image.decode) await image.decode(); finish(true); }
            catch { finish(false); }
          };
          image.onerror = () => finish(false);
          image.decoding = 'async';
          image.src = new URL(encodeURIComponent(name), photoDirectory).href;
        });
      }
    };
    await Promise.all([worker(), worker()]);
  }
  ready(names) { return names.filter(name => this.images.get(name)?.ready); }
  url(name) { return this.images.get(name)?.ready ? this.images.get(name).image.src : ''; }
  dispose() { this.generation++; }
}

export function parseWelcomeHTML(text) {
  const html = new DOMParser().parseFromString(text, 'text/html');
  const title = html.querySelector('.gbc-hero h1')?.textContent.trim();
  if (!title) throw new Error('Welcome content is unavailable.');
  return { title, eyebrow: html.querySelector('.gbc-hero .gbc-eyebrow')?.textContent.trim() || '', tagline: html.querySelector('.gbc-hero .gbc-tagline')?.textContent.trim() || '' };
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function fitText(container) {
  container.style.removeProperty('font-size');
  const preferred = parseFloat(getComputedStyle(container).fontSize);
  let low = 12;
  let high = preferred;
  let best = low;
  for (let attempt = 0; attempt < 10; attempt++) {
    const size = (low + high) / 2;
    container.style.fontSize = `${size}px`;
    const gap = parseFloat(getComputedStyle(container).rowGap) || 0;
    const height = Array.from(container.children).reduce((sum, child) => sum + child.getBoundingClientRect().height, 0) + Math.max(0, container.children.length - 1) * gap;
    const fits = height <= container.clientHeight + 1 && container.scrollWidth <= container.clientWidth + 1;
    if (fits) { best = size; low = size; }
    else high = size;
  }
  container.style.fontSize = `${Math.floor(best * 10) / 10}px`;
}

export function startPresentation() {
  const stage = document.getElementById('stage');
  const status = document.getElementById('operator-status');
  const progress = document.getElementById('progress-fill');
  const pauseButton = document.querySelector('[data-action="pause"]');
  const fullscreenButton = document.querySelector('[data-action="fullscreen"]');
  let brand = {};
  try { brand = JSON.parse(document.getElementById('church-brand').textContent); } catch {}
  const store = new ContentStore({ brand, parseWelcome: parseWelcomeHTML });
  const pool = new PhotoPool();
  const photoQueue = new PhotoQueue();
  let snapshot = store.snapshot;
  let active;
  let activePhoto = '';
  let cleanupTransition;
  let idleTimer;
  let animationFrame;
  let refreshing = null;
  let stopped = false;
  let calendarDay = churchToday().toISOString();

  function say(message) { status.textContent = message; }
  function fit() { const content = active?.querySelector('.slide-content'); if (content) fitText(content); }

  function render(slide, { update = false } = {}) {
    if (!active) stage.replaceChildren();
    const panel = element('section', 'slide');
    panel.dataset.kind = slide.kind;
    panel.dataset.slideId = slide.id;
    panel.setAttribute('aria-label', slide.label || 'Church photo');
    const ready = pool.ready(snapshot.photos);
    let photo = update ? activePhoto : '';
    if (!update && ['welcome', 'verse', 'photo'].includes(slide.kind)) photo = photoQueue.next(ready);
    if (!ready.includes(photo)) photo = '';
    const url = pool.url(photo);
    if (url) {
      const image = element('img', slide.kind === 'photo' ? 'slide-photo' : 'slide-background');
      image.alt = slide.kind === 'photo' ? 'Photograph from the church gallery' : '';
      image.src = url;
      image.addEventListener('error', () => image.remove(), { once: true });
      panel.append(image);
      if (slide.kind !== 'photo') panel.append(element('div', 'shade'));
    }
    activePhoto = photo;
    if (slide.kind !== 'photo' || !url) {
      const content = element('div', 'slide-content');
      if (slide.label) content.append(element('p', 'eyebrow', slide.label + (slide.page ? ` · ${slide.page}` : '')));
      if (slide.title) content.append(element(slide.kind === 'welcome' ? 'h1' : 'h2', '', slide.title));
      if (slide.kind === 'verse') {
        content.append(element('blockquote', '', slide.body), element('cite', 'reference', slide.reference));
      } else if (slide.kind === 'welcome') {
        content.append(element('p', 'tagline', slide.body), element('p', 'address', slide.address));
      } else if (slide.rows) {
        const list = element('ul', 'events');
        for (const event of slide.rows) {
          const row = element('li', `event${event.canceled ? ' canceled' : ''}`);
          const heading = element('h3');
          if (event.canceled) heading.append(element('span', 'cancel-label', 'Canceled'));
          heading.append(document.createTextNode(event.title));
          row.append(heading, element('p', '', [event.time, event.location].filter(Boolean).join(' · ')));
          list.append(row);
        }
        content.append(list);
      } else if (slide.kind === 'photo') {
        content.append(element('h2', '', snapshot.brand.title || 'Granville Baptist Church'));
      } else content.append(element('p', 'body', slide.body));
      panel.append(content);
    }
    panel.append(element('div', 'brand', snapshot.brand.title || 'Granville Baptist Church'));
    if (cleanupTransition) { clearTimeout(cleanupTransition); cleanupTransition = null; }
    stage.querySelectorAll('.leaving').forEach(node => node.remove());
    const outgoing = active;
    active = panel;
    stage.append(panel);
    fit();
    panel.getBoundingClientRect();
    panel.classList.add('active');
    outgoing?.classList.remove('active');
    outgoing?.classList.add('leaving');
    outgoing?.setAttribute('aria-hidden', 'true');
    if (outgoing) cleanupTransition = setTimeout(() => outgoing.remove(), 700);
    stage.querySelectorAll('.slide:not(.active):not(.leaving)').forEach(node => node.remove());
  }

  const playback = new Playback(buildSlides(snapshot), render);
  const initialRender = () => { playback.update(buildSlides({ ...snapshot, photos: pool.ready(snapshot.photos) })); };

  async function refresh() {
    if (refreshing || stopped) return refreshing;
    refreshing = (async () => {
      const { snapshot: updated, failed } = await store.refresh();
      if (stopped) return;
      snapshot = updated;
      initialRender();
      say(failed.length ? 'Some updates are unavailable. Keeping the last loaded content.' : 'Content is up to date. F: fullscreen · Space: pause · arrows: change slide');
      await pool.sync(snapshot.photos);
      if (stopped) return;
      initialRender();
      if (snapshot.photos.length && !pool.ready(snapshot.photos).length) say('Photos are unavailable. Scripture and announcements will continue.');
    })().catch(() => say('Updates are unavailable. Keeping the last loaded content.')).finally(() => { refreshing = null; });
    return refreshing;
  }

  function reveal() {
    document.body.classList.remove('inactive');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => document.body.classList.add('inactive'), 5000);
  }
  function updatePause() {
    pauseButton.textContent = playback.paused ? 'Resume' : 'Pause';
    pauseButton.setAttribute('aria-pressed', String(playback.paused));
    if (playback.paused) say('Paused. Press Space to resume.');
    else say('Playing. F: fullscreen · Space: pause · arrows: change slide');
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else say('Use your browser’s fullscreen or presentation controls on this device.');
    } catch { say('Fullscreen could not start. Try the Fullscreen button or the browser menu.'); }
  }
  const actions = {
    previous: () => playback.move(-1), next: () => playback.move(1),
    pause: () => { playback.togglePause(); updatePause(); },
    restart: () => playback.restart(), refresh, fullscreen,
  };
  function keyboard(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || event.target.isContentEditable) return;
    const action = ({ f: 'fullscreen', ' ': 'pause', ArrowRight: 'next', ArrowLeft: 'previous', Home: 'restart', r: 'refresh' })[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (!action) return;
    event.preventDefault();
    reveal();
    actions[action]();
  }
  const clicks = [];
  document.querySelectorAll('[data-action]').forEach(button => {
    const click = () => { reveal(); actions[button.dataset.action](); };
    button.addEventListener('click', click);
    clicks.push([button, click]);
  });
  function visibility() {
    playback.suspend(document.hidden);
    if (!document.hidden) { initialRender(); refresh(); }
  }
  function fullscreenChange() {
    fullscreenButton.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
    fit();
  }
  function drawProgress() {
    if (stopped) return;
    const elapsed = 1 - playback.timeLeft / playback.current.duration;
    progress.style.transform = `scaleX(${Math.max(0, Math.min(1, elapsed))})`;
    animationFrame = requestAnimationFrame(drawProgress);
  }
  const refreshTimer = setInterval(() => { if (!document.hidden) refresh(); }, 300000);
  const dateTimer = setInterval(() => {
    const day = churchToday().toISOString();
    if (day !== calendarDay) { calendarDay = day; initialRender(); }
  }, 60000);
  document.addEventListener('keydown', keyboard);
  document.addEventListener('pointermove', reveal);
  document.addEventListener('pointerdown', reveal);
  document.addEventListener('focusin', reveal);
  document.addEventListener('visibilitychange', visibility);
  document.addEventListener('fullscreenchange', fullscreenChange);
  window.addEventListener('resize', fit);
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
  observer?.observe(stage);
  function cleanup(event) {
    if (event?.persisted) { playback.suspend(true); return; }
    stopped = true;
    playback.dispose();
    pool.dispose();
    clearInterval(refreshTimer);
    clearInterval(dateTimer);
    clearTimeout(idleTimer);
    clearTimeout(cleanupTransition);
    cancelAnimationFrame(animationFrame);
    observer?.disconnect();
    document.removeEventListener('keydown', keyboard);
    document.removeEventListener('pointermove', reveal);
    document.removeEventListener('pointerdown', reveal);
    document.removeEventListener('focusin', reveal);
    document.removeEventListener('visibilitychange', visibility);
    document.removeEventListener('fullscreenchange', fullscreenChange);
    window.removeEventListener('resize', fit);
    clicks.forEach(([button, click]) => button.removeEventListener('click', click));
  }
  window.addEventListener('pagehide', cleanup);
  window.addEventListener('pageshow', event => { if (event.persisted) visibility(); });
  reveal();
  refresh();
  drawProgress();
  return { playback, refresh, cleanup };
}

if (typeof document !== 'undefined' && document.getElementById('stage')) startPresentation();
