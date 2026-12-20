import { reconcileSlides } from './data.mjs?v=20261220-gallery';

export class Playback {
  constructor(slides, show, { now = () => performance.now(), setTimer = (callback, delay) => setTimeout(callback, delay), clearTimer = timer => clearTimeout(timer) } = {}) {
    this.slides = slides;
    this.show = show;
    this.now = now;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.index = 0;
    this.paused = false;
    this.suspended = false;
    this.remaining = slides[0].duration;
    this.deadline = 0;
    this.timer = null;
    this.disposed = false;
    this.show(this.current);
    this.schedule();
  }
  get current() { return this.slides[this.index]; }
  get stopped() { return this.paused || this.suspended || this.disposed; }
  get timeLeft() { return this.timer === null ? this.remaining : Math.max(0, this.deadline - this.now()); }
  freeze() {
    this.remaining = this.timeLeft;
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
  }
  schedule() {
    if (this.stopped || this.timer !== null) return;
    this.deadline = this.now() + this.remaining;
    this.timer = this.setTimer(() => { this.timer = null; this.move(1); }, this.remaining);
  }
  move(step) {
    if (this.disposed) return;
    this.freeze();
    this.index = (this.index + step + this.slides.length) % this.slides.length;
    this.remaining = this.current.duration;
    this.show(this.current);
    this.schedule();
  }
  restart() {
    this.freeze();
    this.index = 0;
    this.remaining = this.current.duration;
    this.show(this.current);
    this.schedule();
  }
  togglePause() {
    this.freeze();
    this.paused = !this.paused;
    this.schedule();
  }
  suspend(value) {
    this.freeze();
    this.suspended = value;
    this.schedule();
  }
  update(slides) {
    if (!slides.length || this.disposed) return;
    const result = reconcileSlides(this.slides, slides, this.index);
    if (!result.changed) {
      this.slides = slides;
      this.index = result.index;
      return;
    }
    const oldID = this.current.id;
    this.freeze();
    this.slides = slides;
    this.index = result.index;
    this.remaining = oldID === this.current.id ? Math.min(this.remaining, this.current.duration) : this.current.duration;
    this.show(this.current, { update: oldID === this.current.id });
    this.schedule();
  }
  dispose() {
    this.freeze();
    this.disposed = true;
  }
}
