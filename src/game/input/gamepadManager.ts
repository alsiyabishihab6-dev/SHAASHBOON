/**
 * Plug-and-Play PlayStation (DualSense / DualShock 4) & Standard Gamepad Controller Manager.
 * Connect via USB or Bluetooth for both 2D Platformer & 3D Harb Shaashboon combat.
 */

export interface GamepadInputFrame {
  connected: boolean;
  controllerName: string;
  moveX: number; // -1..1 (Left stick X)
  moveY: number; // -1..1 (Left stick Y)
  lookX: number; // -1..1 (Right stick X)
  lookY: number; // -1..1 (Right stick Y)
  shootDown: boolean; // R2
  adsDown: boolean; // L2
  // 2D legacy/shared helpers
  jumpJustPressed: boolean;
  slideDown: boolean;
  slideJustPressed: boolean;
  abilityJustPressed: boolean;
  pauseJustPressed: boolean;
  backJustPressed: boolean;
  // Dedicated PlayStation DualSense / DualShock buttons for Harb 3D
  r2Down: boolean; // buttons[7] Fire
  l2Down: boolean; // buttons[6] ADS / Scope
  r1JustPressed: boolean; // buttons[5] Ability 1
  l1JustPressed: boolean; // buttons[4] Ability 2
  crossJustPressed: boolean; // buttons[0] Jump
  circleJustPressed: boolean; // buttons[1] Crouch / Slide
  circleDown: boolean;
  squareJustPressed: boolean; // buttons[2] Pickup / Reload
  triangleJustPressed: boolean; // buttons[3] Switch Weapon
  optionsJustPressed: boolean; // buttons[9] Settings / Pause
}

class PlayStationGamepadManager {
  private prevJump = false;
  private prevSlide = false;
  private prevAbility = false;
  private prevPause = false;
  private prevBack = false;
  private prevCross = false;
  private prevCircle = false;
  private prevSquare = false;
  private prevTriangle = false;
  private prevL1 = false;
  private prevR1 = false;
  private listeners = new Set<(connected: boolean, name: string) => void>();
  private initialized = false;

  public init(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;
    window.addEventListener('gamepadconnected', () => this.notify());
    window.addEventListener('gamepaddisconnected', () => this.notify());
  }

  private getActiveGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    for (const gp of pads) {
      if (gp && gp.connected) return gp;
    }
    return null;
  }

  public getStatus(): { connected: boolean; name: string } {
    const gp = this.getActiveGamepad();
    if (!gp) return { connected: false, name: '' };
    const idLower = gp.id.toLowerCase();
    const isPS =
      idLower.includes('dualsense') ||
      idLower.includes('dualshock') ||
      idLower.includes('sony') ||
      idLower.includes('054c') ||
      idLower.includes('wireless controller');
    return {
      connected: true,
      name: isPS ? 'يد بلايستيشن (PlayStation)' : gp.id.slice(0, 26),
    };
  }

  public subscribe(cb: (connected: boolean, name: string) => void): () => void {
    this.init();
    this.listeners.add(cb);
    const st = this.getStatus();
    cb(st.connected, st.name);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private notify(): void {
    const st = this.getStatus();
    for (const cb of this.listeners) {
      cb(st.connected, st.name);
    }
  }

  public rumble(strongMagnitude = 0.35, weakMagnitude = 0.55, durationMs = 110): void {
    const gp = this.getActiveGamepad() as (Gamepad & {
      vibrationActuator?: {
        playEffect?: (
          type: string,
          params: { startDelay: number; duration: number; strongMagnitude: number; weakMagnitude: number }
        ) => Promise<void>;
      };
    }) | null;
    if (!gp?.vibrationActuator?.playEffect) return;
    try {
      void gp.vibrationActuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: durationMs,
        strongMagnitude,
        weakMagnitude,
      });
    } catch {
      // Ignore unsupported actuator
    }
  }

  public poll(): GamepadInputFrame {
    const gp = this.getActiveGamepad();
    if (!gp) {
      this.prevJump = false;
      this.prevSlide = false;
      this.prevAbility = false;
      this.prevPause = false;
      this.prevBack = false;
      this.prevCross = false;
      this.prevCircle = false;
      this.prevSquare = false;
      this.prevTriangle = false;
      this.prevL1 = false;
      this.prevR1 = false;
      return {
        connected: false,
        controllerName: '',
        moveX: 0,
        moveY: 0,
        lookX: 0,
        lookY: 0,
        shootDown: false,
        adsDown: false,
        jumpJustPressed: false,
        slideDown: false,
        slideJustPressed: false,
        abilityJustPressed: false,
        pauseJustPressed: false,
        backJustPressed: false,
        r2Down: false,
        l2Down: false,
        r1JustPressed: false,
        l1JustPressed: false,
        crossJustPressed: false,
        circleJustPressed: false,
        circleDown: false,
        squareJustPressed: false,
        triangleJustPressed: false,
        optionsJustPressed: false,
      };
    }

    const rawStickX = gp.axes[0] ?? 0;
    const rawStickY = gp.axes[1] ?? 0;
    const rawLookX = gp.axes[2] ?? 0;
    const rawLookY = gp.axes[3] ?? 0;
    const stickX = Math.abs(rawStickX) > 0.14 ? rawStickX : 0;
    const moveY = Math.abs(rawStickY) > 0.14 ? rawStickY : 0;
    const lookX = Math.abs(rawLookX) > 0.14 ? rawLookX : 0;
    const lookY = Math.abs(rawLookY) > 0.14 ? rawLookY : 0;
    const dpadLeft = gp.buttons[14]?.pressed ? -1 : 0;
    const dpadRight = gp.buttons[15]?.pressed ? 1 : 0;
    const moveX = Math.max(-1, Math.min(1, stickX || dpadLeft + dpadRight));

    const l2Down = Boolean(gp.buttons[6]?.pressed || (gp.buttons[6]?.value ?? 0) > 0.25);
    const r2Down = Boolean(gp.buttons[7]?.pressed || (gp.buttons[7]?.value ?? 0) > 0.25);

    const crossDown = Boolean(gp.buttons[0]?.pressed);
    const circleDown = Boolean(gp.buttons[1]?.pressed);
    const squareDown = Boolean(gp.buttons[2]?.pressed);
    const triangleDown = Boolean(gp.buttons[3]?.pressed);
    const l1Down = Boolean(gp.buttons[4]?.pressed);
    const r1Down = Boolean(gp.buttons[5]?.pressed);
    const pauseDown = Boolean(gp.buttons[9]?.pressed);
    const backDown = Boolean(gp.buttons[8]?.pressed);

    // 2D compatibility bindings
    const jumpDown2D = Boolean(crossDown || l1Down || gp.buttons[12]?.pressed);
    const slideDown2D = Boolean(
      circleDown || r2Down || gp.buttons[13]?.pressed || (gp.axes[1] ?? 0) > 0.58
    );
    const abilityDown2D = Boolean(squareDown || triangleDown || r1Down);

    const jumpJustPressed = jumpDown2D && !this.prevJump;
    const slideJustPressed = slideDown2D && !this.prevSlide;
    const abilityJustPressed = abilityDown2D && !this.prevAbility;
    const pauseJustPressed = pauseDown && !this.prevPause;
    const backJustPressed = backDown && !this.prevBack;

    const crossJustPressed = crossDown && !this.prevCross;
    const circleJustPressed = circleDown && !this.prevCircle;
    const squareJustPressed = squareDown && !this.prevSquare;
    const triangleJustPressed = triangleDown && !this.prevTriangle;
    const l1JustPressed = l1Down && !this.prevL1;
    const r1JustPressed = r1Down && !this.prevR1;

    this.prevJump = jumpDown2D;
    this.prevSlide = slideDown2D;
    this.prevAbility = abilityDown2D;
    this.prevPause = pauseDown;
    this.prevBack = backDown;
    this.prevCross = crossDown;
    this.prevCircle = circleDown;
    this.prevSquare = squareDown;
    this.prevTriangle = triangleDown;
    this.prevL1 = l1Down;
    this.prevR1 = r1Down;

    return {
      connected: true,
      controllerName: gp.id,
      moveX,
      moveY,
      lookX,
      lookY,
      shootDown: r2Down,
      adsDown: l2Down,
      jumpJustPressed,
      slideDown: slideDown2D,
      slideJustPressed,
      abilityJustPressed,
      pauseJustPressed,
      backJustPressed,
      r2Down,
      l2Down,
      r1JustPressed,
      l1JustPressed,
      crossJustPressed,
      circleJustPressed,
      circleDown,
      squareJustPressed,
      triangleJustPressed,
      optionsJustPressed: pauseJustPressed,
    };
  }
}

export const gamepadManager = new PlayStationGamepadManager();
