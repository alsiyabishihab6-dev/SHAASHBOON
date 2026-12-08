import { PsActionId, PsButtonId, PsControllerBindings } from '../types';

/**
 * Plug-and-Play PlayStation (DualSense / DualShock 4) & Standard Gamepad Controller Manager.
 * Connect via USB or Bluetooth for SHAA SHBOON 2.5D, WAR SHAA SHBOON 3D, and THE BUTCHER JAFARITO.
 */

export const DEFAULT_PS_BINDINGS: PsControllerBindings = {
  cross: 'jump',
  circle: 'crouch',
  square: 'reload',
  triangle: 'switch_weapon',
  l1: 'interact',
  r1: 'ability',
  l2: 'aim',
  r2: 'fire',
  l3: 'hide',
  r3: 'flashlight',
  dpad_up: 'flashlight',
  dpad_down: 'crouch',
  dpad_left: 'pause',
  dpad_right: 'switch_weapon',
};

export const PS_BUTTON_INDEX: Record<PsButtonId, number> = {
  cross: 0,
  circle: 1,
  square: 2,
  triangle: 3,
  l1: 4,
  r1: 5,
  l2: 6,
  r2: 7,
  l3: 10,
  r3: 11,
  dpad_up: 12,
  dpad_down: 13,
  dpad_left: 14,
  dpad_right: 15,
};

export const PS_BUTTON_ORDER: PsButtonId[] = [
  'cross',
  'circle',
  'square',
  'triangle',
  'l1',
  'r1',
  'l2',
  'r2',
  'l3',
  'r3',
  'dpad_up',
  'dpad_down',
  'dpad_left',
  'dpad_right',
];

export const PS_BUTTON_META: Record<PsButtonId, { labelAr: string; symbol: string }> = {
  cross: { labelAr: 'زر إكس (X)', symbol: '✕' },
  circle: { labelAr: 'زر الدائرة (O)', symbol: '◯' },
  square: { labelAr: 'زر المربع', symbol: '□' },
  triangle: { labelAr: 'زر المثلث', symbol: '△' },
  l1: { labelAr: 'زر L1', symbol: 'L1' },
  r1: { labelAr: 'زر R1', symbol: 'R1' },
  l2: { labelAr: 'زر L2', symbol: 'L2' },
  r2: { labelAr: 'زر R2', symbol: 'R2' },
  l3: { labelAr: 'عصا L3', symbol: 'L3' },
  r3: { labelAr: 'عصا R3', symbol: 'R3' },
  dpad_up: { labelAr: 'سهم فوق', symbol: '↑' },
  dpad_down: { labelAr: 'سهم تحت', symbol: '↓' },
  dpad_left: { labelAr: 'سهم يسار', symbol: '←' },
  dpad_right: { labelAr: 'سهم يمين', symbol: '→' },
};

export const PS_ACTION_META: Record<PsActionId, { labelAr: string }> = {
  jump: { labelAr: 'قفز (Jump)' },
  crouch: { labelAr: 'انحناء / انزلاق' },
  aim: { labelAr: 'تصويب (Aim)' },
  fire: { labelAr: 'إطلاق النار (Fire)' },
  reload: { labelAr: 'تعبئة / التقاط' },
  switch_weapon: { labelAr: 'تبديل السلاح' },
  interact: { labelAr: 'تفاعل / فتح' },
  hide: { labelAr: 'اختباء (Hide)' },
  flashlight: { labelAr: 'كشاف / ضوء' },
  ability: { labelAr: 'قدرة البطل / مهارة' },
  pause: { labelAr: 'إيقاف مؤقت' },
};

export const PS_ACTION_LIST: PsActionId[] = [
  'jump',
  'crouch',
  'aim',
  'fire',
  'reload',
  'switch_weapon',
  'interact',
  'hide',
  'flashlight',
  'ability',
  'pause',
];

export function normalizePsBindings(custom?: Partial<PsControllerBindings>): PsControllerBindings {
  return {
    ...DEFAULT_PS_BINDINGS,
    ...(custom ?? {}),
  };
}

export interface PsActionState {
  down: boolean;
  justPressed: boolean;
}

export interface GamepadInputFrame {
  connected: boolean;
  controllerName: string;
  moveX: number; // -1..1 (Left stick X)
  moveY: number; // -1..1 (Left stick Y)
  lookX: number; // -1..1 (Right stick X)
  lookY: number; // -1..1 (Right stick Y)
  shootDown: boolean; // mapped 'fire'
  adsDown: boolean; // mapped 'aim'
  jumpJustPressed: boolean; // mapped 'jump'
  slideDown: boolean; // mapped 'crouch' or stick down
  slideJustPressed: boolean; // mapped 'crouch'
  abilityJustPressed: boolean; // mapped 'ability'
  pauseJustPressed: boolean; // Options or mapped 'pause'
  backJustPressed: boolean;
  actions: Record<PsActionId, PsActionState>;
  // Raw PlayStation DualSense / DualShock buttons
  r2Down: boolean;
  l2Down: boolean;
  r1JustPressed: boolean;
  l1JustPressed: boolean;
  crossJustPressed: boolean;
  circleJustPressed: boolean;
  circleDown: boolean;
  squareJustPressed: boolean;
  triangleJustPressed: boolean;
  optionsJustPressed: boolean;
}

function emptyActions(): Record<PsActionId, PsActionState> {
  return {
    jump: { down: false, justPressed: false },
    crouch: { down: false, justPressed: false },
    aim: { down: false, justPressed: false },
    fire: { down: false, justPressed: false },
    reload: { down: false, justPressed: false },
    switch_weapon: { down: false, justPressed: false },
    interact: { down: false, justPressed: false },
    hide: { down: false, justPressed: false },
    flashlight: { down: false, justPressed: false },
    ability: { down: false, justPressed: false },
    pause: { down: false, justPressed: false },
  };
}

class PlayStationGamepadManager {
  private prevRawButtons: Record<PsButtonId, boolean> = {
    cross: false,
    circle: false,
    square: false,
    triangle: false,
    l1: false,
    r1: false,
    l2: false,
    r2: false,
    l3: false,
    r3: false,
    dpad_up: false,
    dpad_down: false,
    dpad_left: false,
    dpad_right: false,
  };
  private prevActionDown: Record<PsActionId, boolean> = {
    jump: false,
    crouch: false,
    aim: false,
    fire: false,
    reload: false,
    switch_weapon: false,
    interact: false,
    hide: false,
    flashlight: false,
    ability: false,
    pause: false,
  };
  private prevOptions = false;
  private prevBack = false;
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

  public getControllerFamily(): 'playstation' | 'xbox' | 'generic' | 'none' {
    const gp = this.getActiveGamepad();
    if (!gp) return 'none';
    const idLower = gp.id.toLowerCase();
    if (
      idLower.includes('dualsense') ||
      idLower.includes('dualshock') ||
      idLower.includes('sony') ||
      idLower.includes('054c') ||
      idLower.includes('wireless controller')
    ) {
      return 'playstation';
    }
    if (
      idLower.includes('xbox') ||
      idLower.includes('xinput') ||
      idLower.includes('microsoft') ||
      idLower.includes('045e')
    ) {
      return 'xbox';
    }
    return 'generic';
  }

  public getStatus(): { connected: boolean; name: string; family: 'playstation' | 'xbox' | 'generic' | 'none' } {
    const gp = this.getActiveGamepad();
    if (!gp) return { connected: false, name: '', family: 'none' };
    const family = this.getControllerFamily();
    return {
      connected: true,
      name:
        family === 'playstation'
          ? 'يد بلايستيشن (PlayStation)'
          : family === 'xbox'
          ? 'يد Xbox / بلوتوث'
          : gp.id.slice(0, 26),
      family,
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

  public getRawPressedButtonIds(): PsButtonId[] {
    const gp = this.getActiveGamepad();
    if (!gp) return [];
    const pressed: PsButtonId[] = [];
    for (const btnId of PS_BUTTON_ORDER) {
      const idx = PS_BUTTON_INDEX[btnId];
      const b = gp.buttons[idx];
      if (!b) continue;
      const isTrigger = btnId === 'l2' || btnId === 'r2';
      if (b.pressed || (isTrigger && b.value > 0.35)) {
        pressed.push(btnId);
      }
    }
    return pressed;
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

  public poll(customBindings?: PsControllerBindings): GamepadInputFrame {
    const gp = this.getActiveGamepad();
    if (!gp) {
      for (const btnId of PS_BUTTON_ORDER) this.prevRawButtons[btnId] = false;
      for (const act of PS_ACTION_LIST) this.prevActionDown[act] = false;
      this.prevOptions = false;
      this.prevBack = false;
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
        actions: emptyActions(),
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

    const bindings = normalizePsBindings(customBindings);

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

    const rawDown: Record<PsButtonId, boolean> = {
      cross: Boolean(gp.buttons[0]?.pressed),
      circle: Boolean(gp.buttons[1]?.pressed),
      square: Boolean(gp.buttons[2]?.pressed),
      triangle: Boolean(gp.buttons[3]?.pressed),
      l1: Boolean(gp.buttons[4]?.pressed),
      r1: Boolean(gp.buttons[5]?.pressed),
      l2: Boolean(gp.buttons[6]?.pressed || (gp.buttons[6]?.value ?? 0) > 0.25),
      r2: Boolean(gp.buttons[7]?.pressed || (gp.buttons[7]?.value ?? 0) > 0.25),
      l3: Boolean(gp.buttons[10]?.pressed),
      r3: Boolean(gp.buttons[11]?.pressed),
      dpad_up: Boolean(gp.buttons[12]?.pressed),
      dpad_down: Boolean(gp.buttons[13]?.pressed),
      dpad_left: Boolean(gp.buttons[14]?.pressed),
      dpad_right: Boolean(gp.buttons[15]?.pressed),
    };

    const actions = emptyActions();
    for (const btnId of PS_BUTTON_ORDER) {
      if (rawDown[btnId]) {
        const mappedAction = bindings[btnId];
        if (mappedAction && actions[mappedAction]) {
          actions[mappedAction].down = true;
        }
      }
    }

    for (const act of PS_ACTION_LIST) {
      actions[act].justPressed = actions[act].down && !this.prevActionDown[act];
      this.prevActionDown[act] = actions[act].down;
    }

    const optionsDown = Boolean(gp.buttons[9]?.pressed);
    const backDown = Boolean(gp.buttons[8]?.pressed);
    const optionsJustPressed = optionsDown && !this.prevOptions;
    const backJustPressed = backDown && !this.prevBack;
    this.prevOptions = optionsDown;
    this.prevBack = backDown;

    const crossJustPressed = rawDown.cross && !this.prevRawButtons.cross;
    const circleJustPressed = rawDown.circle && !this.prevRawButtons.circle;
    const squareJustPressed = rawDown.square && !this.prevRawButtons.square;
    const triangleJustPressed = rawDown.triangle && !this.prevRawButtons.triangle;
    const l1JustPressed = rawDown.l1 && !this.prevRawButtons.l1;
    const r1JustPressed = rawDown.r1 && !this.prevRawButtons.r1;

    for (const btnId of PS_BUTTON_ORDER) {
      this.prevRawButtons[btnId] = rawDown[btnId];
    }

    const pauseJustPressed = optionsJustPressed || actions.pause.justPressed;
    const slideDown = actions.crouch.down || rawStickY > 0.58;

    return {
      connected: true,
      controllerName: gp.id,
      moveX,
      moveY,
      lookX,
      lookY,
      shootDown: actions.fire.down,
      adsDown: actions.aim.down,
      jumpJustPressed: actions.jump.justPressed,
      slideDown,
      slideJustPressed: actions.crouch.justPressed,
      abilityJustPressed: actions.ability.justPressed,
      pauseJustPressed,
      backJustPressed,
      actions,
      r2Down: rawDown.r2,
      l2Down: rawDown.l2,
      r1JustPressed,
      l1JustPressed,
      crossJustPressed,
      circleJustPressed,
      circleDown: rawDown.circle,
      squareJustPressed,
      triangleJustPressed,
      optionsJustPressed,
    };
  }
}

export const gamepadManager = new PlayStationGamepadManager();
