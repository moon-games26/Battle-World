import type { PlayerInput } from './types';

export type InputMode = 'kbm' | 'gamepad' | 'touch';

export interface TouchControlState {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  aimActive: boolean;
  fireHeld: boolean;
  sigPressed: boolean;
  sigHeld: boolean;
  ultPressed: boolean;
  dashPressed: boolean;
}

export class InputManager {
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private mouseLeft = false;
  private mouseLeftPressed = false;
  private mouseRight = false;
  private mouseRightPressed = false;
  private mouseX = 640;
  private mouseY = 360;
  private mode: InputMode = 'kbm';
  private canvas: HTMLCanvasElement | null = null;

  private pauseQueued = false;
  private muteQueued = false;

  private prevTouchUp = false;

  private touchState: TouchControlState = {
    moveX: 0,
    moveY: 0,
    aimX: 0,
    aimY: 0,
    aimActive: false,
    fireHeld: false,
    sigPressed: false,
    sigHeld: false,
    ultPressed: false,
    dashPressed: false,
  };

  private onModeChange?: (mode: InputMode) => void;
  private onUserGesture?: () => void;

  constructor(opts: { onModeChange?: (m: InputMode) => void; onUserGesture?: () => void } = {}) {
    this.onModeChange = opts.onModeChange;
    this.onUserGesture = opts.onUserGesture;
  }

  private setMode(next: InputMode): void {
    if (this.mode !== next) {
      this.mode = next;
      this.onModeChange?.(next);
    }
  }

  getMode(): InputMode {
    return this.mode;
  }

  getMouseScreenPos(): { x: number; y: number } {
    return { x: this.mouseX, y: this.mouseY };
  }

  updateTouch(partial: Partial<TouchControlState>): void {
    Object.assign(this.touchState, partial);
    this.setMode('touch');
  }

  queueTouchAction(action: 'sig' | 'ult' | 'dash'): void {
    this.onUserGesture?.();
    if (action === 'sig') this.touchState.sigPressed = true;
    else if (action === 'ult') this.touchState.ultPressed = true;
    else if (action === 'dash') this.touchState.dashPressed = true;
    this.setMode('touch');
  }

  clear(): void {
    this.keys.clear();
    this.justPressed.clear();
    this.mouseLeft = false;
    this.mouseLeftPressed = false;
    this.mouseRight = false;
    this.mouseRightPressed = false;
    this.touchState.moveX = 0;
    this.touchState.moveY = 0;
    this.touchState.aimX = 0;
    this.touchState.aimY = 0;
    this.touchState.aimActive = false;
    this.touchState.fireHeld = false;
    this.touchState.sigPressed = false;
    this.touchState.sigHeld = false;
    this.touchState.ultPressed = false;
    this.touchState.dashPressed = false;
    this.prevTouchUp = false;
  }

  consumePause(): boolean {
    const val = this.pauseQueued;
    this.pauseQueued = false;
    return val;
  }

  consumeMute(): boolean {
    const val = this.muteQueued;
    this.muteQueued = false;
    return val;
  }

  attach(canvas: HTMLCanvasElement): () => void {
    this.canvas = canvas;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      this.onUserGesture?.();
      this.setMode('kbm');

      if (!this.keys.has(e.code)) {
        this.justPressed.add(e.code);
        if (e.code === 'Escape' || e.code === 'KeyP') this.pauseQueued = true;
        if (e.code === 'KeyM') this.muteQueued = true;
      }
      this.keys.add(e.code);

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = e.clientX - rect.left;
      this.mouseY = e.clientY - rect.top;
    };

    const onMouseDown = (e: MouseEvent) => {
      this.onUserGesture?.();
      this.setMode('kbm');
      if (e.button === 0) {
        this.mouseLeft = true;
        this.mouseLeftPressed = true;
      } else if (e.button === 2) {
        this.mouseRight = true;
        this.mouseRightPressed = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) this.mouseLeft = false;
      else if (e.button === 2) this.mouseRight = false;
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onBlur = () => this.clear();
    const onVisibility = () => {
      if (document.hidden) this.clear();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }

  sampleP1(
    camX: number,
    camY: number,
    zoom: number,
    vw: number,
    vh: number,
    playerX: number,
    playerY: number,
    splitScreen = false
  ): PlayerInput {
    const left = this.keys.has('KeyA') || (!splitScreen && this.keys.has('ArrowLeft'));
    const right = this.keys.has('KeyD') || (!splitScreen && this.keys.has('ArrowRight'));
    const up = this.keys.has('KeyW') || (!splitScreen && this.keys.has('ArrowUp'));
    const down = this.keys.has('KeyS') || (!splitScreen && this.keys.has('ArrowDown'));
    const spaceHeld = this.keys.has('Space');
    const spacePressed = this.justPressed.has('Space');
    const eHeld = this.keys.has('KeyE');
    const ePressed = this.justPressed.has('KeyE');
    const qPressed = this.justPressed.has('KeyQ') || (spaceHeld && ePressed);
    const shiftPressed = this.justPressed.has('ShiftLeft') || (!splitScreen && this.justPressed.has('ShiftRight'));

    let moveX = (right ? 1 : 0) - (left ? 1 : 0);
    let moveY = (down ? 1 : 0) - (up ? 1 : 0);
    let jumpHeld = spaceHeld || up;
    let jumpPressed = spacePressed || this.justPressed.has('KeyW') || (!splitScreen && this.justPressed.has('ArrowUp'));
    let flyHeld = spaceHeld || up;
    let primaryHeld = this.mouseLeft || (splitScreen && this.keys.has('KeyF'));
    let primaryPressed = this.mouseLeftPressed || (splitScreen && this.justPressed.has('KeyF'));
    let signatureHeld = this.mouseRight || eHeld;
    let signaturePressed = this.mouseRightPressed || ePressed;
    let ultPressed = qPressed;
    let dashPressed = shiftPressed;

    // World aim from live canvas bounds
    let aimX = camX + (this.mouseX - vw / 2) / zoom;
    let aimY = camY + (this.mouseY - vh / 2) / zoom;

    // Touch controls merge
    if (this.mode === 'touch') {
      if (Math.abs(this.touchState.moveX) > 0.1) moveX = this.touchState.moveX;
      const pushingUp = this.touchState.moveY < -0.32;
      if (Math.abs(this.touchState.moveY) > 0.1) {
        moveY = this.touchState.moveY;
        if (pushingUp) {
          flyHeld = true;
          jumpHeld = true;
          if (!this.prevTouchUp) jumpPressed = true;
        }
      }
      this.prevTouchUp = pushingUp;
      if (this.touchState.aimActive) {
        aimX = playerX + this.touchState.aimX * 360;
        aimY = playerY + this.touchState.aimY * 360;
      }
      if (this.touchState.fireHeld) primaryHeld = true;
      if (this.touchState.sigHeld) signatureHeld = true;
      if (this.touchState.sigPressed) signaturePressed = true;
      if (this.touchState.ultPressed) ultPressed = true;
      if (this.touchState.dashPressed) dashPressed = true;
    }

    // Split-screen P1 default aim direction follows movement if keyboard-only
    if (splitScreen && !this.mouseLeft) {
      if (Math.abs(moveX) > 0.1 || Math.abs(moveY) > 0.1) {
        aimX = playerX + (moveX || 1) * 320;
        aimY = playerY + moveY * 220;
      }
    }

    // Clear one-shot edges after sampling P1 (if not split-screen)
    if (!splitScreen) {
      this.consumeEdges();
    }

    return {
      moveX,
      moveY,
      jumpHeld,
      jumpPressed,
      flyHeld,
      aimX,
      aimY,
      primaryHeld,
      primaryPressed,
      signatureHeld,
      signaturePressed,
      ultPressed,
      dashPressed,
    };
  }

  sampleP2(playerX: number, playerY: number, facing: 1 | -1): PlayerInput {
    const left = this.keys.has('ArrowLeft');
    const right = this.keys.has('ArrowRight');
    const up = this.keys.has('ArrowUp');
    const down = this.keys.has('ArrowDown');
    const moveX = (right ? 1 : 0) - (left ? 1 : 0);
    const moveY = (down ? 1 : 0) - (up ? 1 : 0);

    const input: PlayerInput = {
      moveX,
      moveY,
      jumpHeld: up,
      jumpPressed: this.justPressed.has('ArrowUp'),
      flyHeld: up,
      aimX: playerX + (moveX !== 0 ? moveX : facing) * 320,
      aimY: playerY + moveY * 200,
      primaryHeld: this.keys.has('Slash') || this.keys.has('Numpad1') || this.keys.has('KeyJ'),
      primaryPressed: this.justPressed.has('Slash') || this.justPressed.has('Numpad1') || this.justPressed.has('KeyJ'),
      signatureHeld: this.keys.has('Period') || this.keys.has('Numpad2') || this.keys.has('KeyK'),
      signaturePressed: this.justPressed.has('Period') || this.justPressed.has('Numpad2') || this.justPressed.has('KeyK'),
      ultPressed: this.justPressed.has('Comma') || this.justPressed.has('Numpad3') || this.justPressed.has('KeyL'),
      dashPressed: this.justPressed.has('ShiftRight') || this.justPressed.has('Enter'),
    };

    this.consumeEdges();
    return input;
  }

  private consumeEdges(): void {
    this.justPressed.clear();
    this.mouseLeftPressed = false;
    this.mouseRightPressed = false;
    this.touchState.sigPressed = false;
    this.touchState.ultPressed = false;
    this.touchState.dashPressed = false;
  }
}
