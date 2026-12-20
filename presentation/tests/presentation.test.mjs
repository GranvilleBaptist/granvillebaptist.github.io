import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSlides, ContentStore, DURATIONS, splitText } from '../data.mjs';
import { Playback } from '../playback.mjs';
import { PhotoPool } from '../presentation.mjs';
import { parseEvents } from '../../assets/js/events.mjs';
import { parseNews, parseVerse } from '../../assets/js/news.mjs';
import { parseChurchInfo } from '../../assets/js/site.mjs';

const read = name => readFileSync(new URL(`../../church/${name}`, import.meta.url), 'utf8');
const today = new Date(Date.UTC(2026, 11, 20));
const live = () => ({ brand: { title: 'Granville Baptist Church', tagline: 'Grow | Believe | Change.' }, info: parseChurchInfo(read('church-info.csv')), events: parseEvents(read('events.csv')), news: parseNews(read('news.csv')), verse: parseVerse(read('verseoftheweek.csv')), photos: ['img1.JPG', 'img2.JPG', 'img3.JPG'] });

test('real sources supply verse, missions, grouped updates and one-week cancellations', () => {
  const deck = buildSlides(live(), today);
  assert.equal(deck[0].kind, 'welcome');
  assert.equal(deck[1].reference, 'Hebrews 10:23');
  assert.ok(deck.some(slide => slide.kind === 'missions' && slide.body.includes('Women’s Outreach')));
  assert.ok(!deck.some(slide => slide.body?.includes('11/15')));
  assert.ok(!deck.some(slide => slide.title === 'Join us for Bible Study'));
  const rows = deck.flatMap(slide => slide.rows || []);
  assert.ok(rows.length <= 10);
  assert.ok(rows.some(event => event.sourceTitle === 'Bible Study' && event.canceled && event.date === '2026-12-23'));
  assert.ok(rows.some(event => event.sourceTitle === 'Corporate Prayer' && event.canceled));
  assert.ok(rows.some(event => event.title === 'Pot Blessing Meal' && event.canceled));
  assert.ok(rows.some(event => event.title === 'Blue Christmas' && event.time === '6:30 PM'));
  assert.ok(rows.some(event => event.title === 'Christmas Candlelight Service' && event.time === '7:30 PM'));
  assert.ok(rows.every(event => event.date >= '2026-12-20' && event.date <= '2026-12-27'));
  for (const slide of deck.filter(slide => slide.rows)) {
    assert.ok(slide.rows.length <= 3);
    assert.equal(new Set(slide.rows.map(row => row.date)).size, 1);
    if (slide.rows.some(row => row.canceled)) assert.equal(slide.label, 'Schedule Update');
  }
});

test('photos form one complete gallery block, the verse returns regularly, and durations match the brief', () => {
  const deck = buildSlides(live(), today);
  assert.deepEqual(DURATIONS, {welcome:10000,verse:15000,news:10000,events:10000,special:10000,missions:10000,photo:5000});
  assert.ok(deck.filter(slide => slide.kind === 'verse').length >= 2);
  const firstPhoto = deck.findIndex(slide => slide.kind === 'photo');
  assert.ok(firstPhoto > 0);
  assert.deepEqual(deck.slice(firstPhoto).map(slide => slide.photo), live().photos);
  assert.ok(deck.slice(firstPhoto).every(slide => slide.kind === 'photo'));
  let updates = 0;
  for (const slide of deck) {
    if (slide.kind === 'verse') updates = 0;
    else if (!['welcome', 'photo'].includes(slide.kind)) updates++;
    assert.ok(updates <= 3);
    assert.equal(slide.duration, DURATIONS[slide.kind]);
  }
});

test('gallery uses every available image once in manifest order, including new or removed images', () => {
  const data = live();
  const gallery = value => buildSlides(value, today).filter(slide => slide.kind === 'photo');
  const original = gallery(data);
  assert.deepEqual(original.map(slide => slide.photo), data.photos);
  assert.equal(new Set(original.map(slide => slide.id)).size, data.photos.length);
  assert.deepEqual(gallery({...data,photos:[...data.photos,'new.JPG']}).map(slide=>slide.photo), [...data.photos,'new.JPG']);
  assert.deepEqual(gallery({...data,photos:[]}), []);
  assert.deepEqual(gallery({...data,photos:['only.JPG']}).map(slide=>slide.photo), ['only.JPG']);
  assert.deepEqual(gallery({...data,photos:data.photos.slice(1)}).map(slide=>slide.id), original.slice(1).map(slide=>slide.id));
});

test('empty sources still produce a playable welcome and remove optional slides', () => {
  assert.deepEqual(buildSlides({}, today).map(slide => slide.kind), ['welcome']);
  const data = live();
  data.verse = null; data.events = []; data.news = []; data.photos = [];
  assert.deepEqual(buildSlides(data, today).map(slide => slide.kind), ['welcome']);
});

test('verse attribution is preserved and long content is paginated without losing words', () => {
  const source = 'A long verse with many words. '.repeat(100).trim();
  const data = {...live(), verse: {title: '1 John 4:9 (ESV)', body: source}, info:new Map([['verse.translation','ESV']])};
  const verses = buildSlides(data, today).filter(slide => slide.kind === 'verse' && !slide.id.includes('return'));
  assert.ok(verses.length > 1);
  assert.ok(verses.every(slide => slide.reference === '1 John 4:9 (ESV)'));
  assert.equal(verses.map(slide => slide.body).join(' '), source);
  assert.equal(splitText('<img onerror=alert(1)>')[0], '<img onerror=alert(1)>');
});

test('expiry follows the New York civil day and a returning schedule replaces last week’s cancellation', () => {
  const data = live();
  const deck = buildSlides(data, new Date(Date.UTC(2026,11,28)));
  const rows = deck.flatMap(slide => slide.rows || []);
  assert.ok(!rows.some(row => row.title === 'Blue Christmas' || row.title === 'Christmas Candlelight Service'));
  assert.ok(rows.some(row => row.title === 'Corporate Prayer' && !row.canceled));
});

test('ten-event cap gives cancellations priority even during a busy week', () => {
  const data = live();
  data.events = parseEvents(Array.from({length:15},(_,i)=>`active, 12/20/26, 09:00 AM, Busy ${i}, no`).join('\n')+'\nactive, Wednesday, 06:30 PM, Study, no\ncancel, 12/23/26, , Study, no');
  const rows = buildSlides(data,today).flatMap(slide=>slide.rows||[]);
  assert.equal(rows.length,10);
  assert.ok(rows.some(row=>row.sourceTitle==='Study'&&row.canceled));
});

test('data refresh bypasses the shared lifetime cache, retains failures, and accepts intentional empty files', async () => {
  let fail = false;
  let empty = false;
  let title = 'First';
  let requests = 0;
  const content = { 'events.csv': 'active, Monday, 06:00 PM, Prayer, yes', 'news.csv': () => `active, ${title}, Message`, 'verseoftheweek.csv':'John 3:16 (ESV), A verse', 'church-info.csv':'address, One\nphone, 555\nemail, hello@example.test', 'photos.json':'["img1.JPG"]' };
  const store = new ContentStore({ fetcher: async (url, options) => {
    requests++; assert.equal(options.cache,'no-cache');
    if (fail) throw new Error('Offline');
    const item = content[String(url).split('/').at(-1)];
    return {ok:true,text:async()=> empty ? '' : typeof item==='function'?item():item};
  }});
  await store.refresh();
  assert.equal(store.snapshot.news[0].title,'First');
  title='Second';
  await store.refresh();
  assert.equal(store.snapshot.news[0].title,'Second');
  fail=true;
  assert.equal((await store.refresh()).failed.length,5);
  assert.equal(store.snapshot.news[0].title,'Second');
  fail=false; empty=true;
  await store.refresh();
  assert.deepEqual(store.snapshot.news,[]); assert.equal(store.snapshot.verse,null); assert.deepEqual(store.snapshot.photos,[]);
  assert.equal(requests,20);
});

test('overlapping refresh requests share one operation and malformed CSV keeps the last good data', async () => {
  let body='active, News, Body'; let count=0;
  const store=new ContentStore({fetcher:async url=>{count++;return {ok:true,text:async()=>String(url).includes('news.csv')?body:String(url).includes('photos.json')?'[]':''};}});
  const first=store.refresh(); assert.equal(store.refresh(),first); await first;
  assert.equal(count,5);
  body='invalid'; await store.refresh(); assert.equal(store.snapshot.news[0].title,'News');
});

function clock() {
  let now=0, id=0; const timers=new Map();
  return { now:()=>now, setTimer:(fn,ms)=>{timers.set(++id,{fn,at:now+ms});return id;},clearTimer:id=>timers.delete(id),
    tick(ms){ const target=now+ms; while(true){const first=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!first||first[1].at>target)break;now=first[1].at;timers.delete(first[0]);first[1].fn();}now=target;},timers };
}
const sequence=[{id:'a',duration:10000},{id:'b',duration:30000},{id:'c',duration:15000}];

test('playback loops indefinitely, moves both ways, restarts and preserves pause remainder', () => {
  const time=clock(); const shown=[]; const player=new Playback(sequence,slide=>shown.push(slide.id),time);
  time.tick(4000); player.togglePause(); time.tick(60000); assert.equal(player.current.id,'a');
  assert.equal(player.timeLeft,6000); player.togglePause(); time.tick(6000); assert.equal(player.current.id,'b');
  player.move(-1); assert.equal(player.current.id,'a'); player.move(-1); assert.equal(player.current.id,'c');
  player.restart(); assert.equal(player.current.id,'a');
  time.tick(55000*4); assert.equal(player.current.id,'a');
  player.dispose(); assert.equal(time.timers.size,0);
});

test('unchanged refresh preserves current slide and countdown; changed or removed content reconciles safely', () => {
  const time=clock(); let rendered=0; const player=new Playback(sequence,()=>rendered++,time);
  time.tick(4000); player.update(structuredClone(sequence)); assert.equal(rendered,1); assert.equal(player.timeLeft,6000);
  player.update([{...sequence[0],body:'Updated'},...sequence.slice(1)]); assert.equal(player.timeLeft,6000); assert.equal(rendered,2);
  player.update(sequence.slice(1)); assert.equal(player.current.id,'b'); assert.equal(player.timeLeft,30000);
  player.togglePause(); player.move(1); assert.equal(player.current.id,'c'); assert.equal(time.timers.size,0);
  player.suspend(true); player.togglePause(); assert.equal(time.timers.size,0); player.suspend(false); assert.equal(time.timers.size,1);
  player.dispose();
});

test('grouped gallery advances every five seconds and retains the current photo through a refresh', () => {
  const data = live();
  const deck = buildSlides(data, today);
  const time = clock();
  const player = new Playback(deck, () => {}, time);
  while (player.current.kind !== 'photo') player.move(1);
  assert.equal(player.current.photo, data.photos[0]);
  time.tick(4999);
  assert.equal(player.current.photo, data.photos[0]);
  time.tick(1);
  assert.equal(player.current.photo, data.photos[1]);
  time.tick(2000);
  player.update(buildSlides({...data, photos:[...data.photos, 'new.JPG']}, today));
  assert.equal(player.current.photo, data.photos[1]);
  assert.equal(player.timeLeft, 3000);
  time.tick(3000);
  assert.equal(player.current.photo, data.photos[2]);
  time.tick(5000);
  assert.equal(player.current.photo, 'new.JPG');
  time.tick(5000);
  assert.equal(player.current.kind, 'welcome');
  time.tick(10000);
  assert.equal(player.current.kind, 'verse');
  time.tick(14999);
  assert.equal(player.current.kind, 'verse');
  time.tick(1);
  assert.equal(player.current.kind, 'missions');
  assert.equal(player.timeLeft, 10000);
  player.dispose();
});

test('photo preloading isolates missing images and does not reload known good photographs', async () => {
  let loads=0;
  const pool=new PhotoPool({makeImage:()=>({set src(value){this._src=value;loads++;queueMicrotask(()=>value.includes('missing')?this.onerror():this.onload());},get src(){return this._src;}})});
  await pool.sync(['a.JPG','missing.JPG','b.JPG']);
  assert.deepEqual(pool.ready(['a.JPG','missing.JPG','b.JPG']),['a.JPG','b.JPG']);
  assert.equal(loads,3);
  await pool.sync(['a.JPG','b.JPG','new.JPG']); assert.equal(loads,4);
  assert.deepEqual(pool.ready(['new.JPG']),['new.JPG']);
  pool.dispose();
});
