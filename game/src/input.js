// Keyboard and mouse state for one page. Movement is polled every frame; the mouse is tracked in
// logical canvas coordinates so aiming feels the same at any window size.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressed = new Set();
    this.mouse = { x: canvas.width / 2, y: canvas.height / 2, inside: false };
    this.mouseDown = false;
    this.mousePressed = false;
    this.mouseReleased = false;
    this.releasePending = false;   // latched until the game consumes it, so a release is never lost
    this.shotHeld = false;
    this.pointerX = 0;
    this.pointerY = 0;
    this.firstGesture = false;
    this._bind();
  }

  _bind() {
    const stop = new Set([
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD',
    ]);
    window.addEventListener('keydown', (e) => {
      if (stop.has(e.code)) e.preventDefault();
      if (!this.held.has(e.code)) this.pressed.add(e.code);
      this.held.add(e.code);
      this.firstGesture = true;
    }, { passive: false });
    window.addEventListener('keyup', (e) => {
      if (stop.has(e.code)) e.preventDefault();
      this.held.delete(e.code);
      this.firstGesture = true;
    }, { passive: false });
    window.addEventListener('blur', () => {
      this.held.clear();
      this.mouseDown = false;
    });

    const toLogical = (e) => {
      const r = this.canvas.getBoundingClientRect();
      const sx = this.canvas.width / Math.max(1, r.width);
      const sy = this.canvas.height / Math.max(1, r.height);
      return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
    };
    this.canvas.addEventListener('mousemove', (e) => {
      const p = toLogical(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.mouse.inside = true;
    });
    this.canvas.addEventListener('mouseleave', () => { this.mouse.inside = false; });
    this.canvas.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.mouseDown = true;
      this.mousePressed = true;
      this.firstGesture = true;
      if (e.button === 2) this.pressed.add('PassAlt');
      if (e.button === 0) this.pressed.add('ShootAlt');
    });
    window.addEventListener('mouseup', (e) => {
      if (this.mouseDown) {
        this.mouseReleased = true;
        this.releasePending = true;
      }
      this.mouseDown = false;
      if (e.button === 2) this.held.delete('PassAlt');
      if (e.button === 0) this.held.delete('ShootAlt');
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('touchstart', (e) => { e.preventDefault(); this.firstGesture = true; }, { passive: false });
  }

  down(...codes) {
    for (const c of codes) if (this.held.has(c)) return true;
    return false;
  }

  tapped(code) {
    return this.pressed.has(code);
  }

  axis() {
    let x = 0;
    let y = 0;
    if (this.down('KeyA', 'ArrowLeft')) x -= 1;
    if (this.down('KeyD', 'ArrowRight')) x += 1;
    if (this.down('KeyW', 'ArrowUp')) y -= 1;
    if (this.down('KeyS', 'ArrowDown')) y += 1;
    const l = Math.hypot(x, y);
    return l > 1 ? { x: x / l, y: y / l } : { x, y };
  }

  endFrame() {
    this.pressed.clear();
    this.mousePressed = false;
    this.mouseReleased = false;
  }

  // Take the pending release: true once, then cleared. The game calls this when it has fired.
  consumeRelease() {
    if (!this.releasePending) return false;
    this.releasePending = false;
    return true;
  }

  cancelRelease() {
    this.releasePending = false;
  }
}
