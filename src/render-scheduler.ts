/** Collapse repeated invalidations into one draw using the latest state. */
export class RenderScheduler {
  private draw: () => void;
  private requestFrame: (callback: FrameRequestCallback) => number;
  private cancelFrame: (id: number) => void;
  private pending: number | null = null;
  private disposed = false;
  constructor(
    draw: () => void,
    requestFrame = (callback: FrameRequestCallback) => requestAnimationFrame(callback),
    cancelFrame = (id: number) => cancelAnimationFrame(id),
  ) {
    this.draw = draw;
    this.requestFrame = requestFrame;
    this.cancelFrame = cancelFrame;
  }
  request() {
    if (this.disposed || this.pending !== null) return;
    this.pending = this.requestFrame(() => {
      this.pending = null;
      if (!this.disposed) this.draw();
    });
  }
  dispose() {
    this.disposed = true;
    if (this.pending !== null) this.cancelFrame(this.pending);
    this.pending = null;
  }
}
