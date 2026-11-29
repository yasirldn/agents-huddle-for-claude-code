const MINUTE = 60_000;

// Decides when to offer a short pause. It offers one when many sessions are open,
// or after a long stretch of work with no quiet break, but never while a session
// needs you. Once the offer is closed it waits before offering again.
export class PauseTracker {
  constructor({ now = Date.now, openLimit = 5, busyMinutes = 90, quietMinutes = 10, repeatMinutes = 60, enabled = true } = {}) {
    this.now = now;
    this.openLimit = openLimit;
    this.busyMs = busyMinutes * MINUTE;
    this.quietMs = quietMinutes * MINUTE;
    this.repeatMs = repeatMinutes * MINUTE;
    this.enabled = enabled;
    this.busySince = null;
    this.lastBusyAt = 0;
    this.waitUntil = 0;
    this.offer = null;
  }

  update(sessions) {
    const at = this.now();
    const working = sessions.some((session) => session.status === "working" || session.status === "needs-you");
    if (working) {
      this.lastBusyAt = at;
      this.busySince ??= at;
    } else if (this.busySince !== null && at - this.lastBusyAt >= this.quietMs) {
      this.busySince = null;
    }

    const open = sessions.length;
    const busyFor = this.busySince === null ? 0 : at - this.busySince;
    const waiting = sessions.some((session) => session.status === "needs-you");
    if (this.enabled && !this.offer && !waiting && at >= this.waitUntil) {
      if (open >= this.openLimit) this.offer = { reason: "open", open, minutes: Math.floor(busyFor / MINUTE) };
      else if (busyFor >= this.busyMs) this.offer = { reason: "busy", open, minutes: Math.floor(busyFor / MINUTE) };
    }
    return this.view();
  }

  view() {
    return this.enabled && this.offer ? { ...this.offer } : null;
  }

  // After a pause, or when it is put off, the stretch starts again and the next
  // offer waits a while.
  close() {
    const at = this.now();
    this.offer = null;
    this.waitUntil = at + this.repeatMs;
    this.busySince = this.busySince === null ? null : at;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) this.offer = null;
  }
}
