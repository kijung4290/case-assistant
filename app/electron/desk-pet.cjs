// 바탕화면 캐릭터(데스크톱 펫): 비서실 창을 닫거나 최소화하면 작업 표시줄 위를 걸어 다닌다.
// 투명·테두리 없는 작은 창을 항상 위에 띄우고, 메인 프로세스가 위치를 옮긴다.
'use strict';

const { BrowserWindow, ipcMain, Menu, screen } = require('electron');

const SIZE = { width: 230, height: 160 };
const STEP_PX = 2;
const TICK_MS = 40;

class DeskPet {
  /**
   * @param {{ preload: string, html: string, onOpen: () => void, onQuit: () => void,
   *           onTalk?: () => void, isTalkOn?: () => boolean, onToggleTalk?: () => void }} opts  onTalk: '한마디 해 줘'
   */
  constructor(opts) {
    this.opts = opts;
    this.win = null;
    this.walking = true;
    this.target = null;
    this.pauseUntil = 0;
    this.dir = 1;
    this.drag = null;
    this.timer = null;
    this.state = { agent: null, glasses: {}, busy: false, moving: false, dir: 1, bubble: '' };
    this.lastSent = '';
    this.lastBubbleAt = 0; // 마지막으로 말풍선을 띄운 때 (알림 말풍선을 잡담으로 덮지 않게)
    this.registerIpc();
  }

  registerIpc() {
    const fromPet = (e) => this.win && !this.win.isDestroyed() && e.sender === this.win.webContents;
    ipcMain.on('pet:ignore', (e, v) => {
      if (fromPet(e)) this.win.setIgnoreMouseEvents(v === true, { forward: true });
    });
    ipcMain.on('pet:open', (e) => {
      if (fromPet(e)) this.opts.onOpen();
    });
    ipcMain.on('pet:drag', (e, phase) => {
      if (!fromPet(e)) return;
      if (phase === 'start') this.startDrag();
      else this.endDrag();
    });
    ipcMain.on('pet:menu', (e) => {
      if (!fromPet(e)) return;
      const curKey = this.state.agent || 'default';
      const curGlasses = (this.state.glasses && this.state.glasses[curKey]) || '';
      const glassesMenu = this.opts.onSetGlasses
        ? [{
          label: '안경 바꾸기',
          submenu: [
            ['', '안 씀'],
            ['black', '검정 뿔테'],
            ['round', '둥근 금테'],
            ['blue', '파란 뿔테'],
            ['sun', '선글라스'],
          ].map(([id, label]) => ({
            label,
            type: 'radio',
            checked: curGlasses === id,
            click: () => this.opts.onSetGlasses(curKey, id),
          })),
        }]
        : [];
      Menu.buildFromTemplate([
        { label: '비서실 열기', click: () => this.opts.onOpen() },
        ...(this.opts.onTalk ? [{ label: '한마디 해 줘', click: () => this.opts.onTalk() }] : []),
        ...(this.opts.onToggleTalk ? [{ label: this.opts.isTalkOn && this.opts.isTalkOn() ? '말 걸기 끄기' : '말 걸기 켜기', click: () => this.opts.onToggleTalk() }] : []),
        ...glassesMenu,
        { label: this.walking ? '산책 멈추기' : '산책하기', click: () => { this.walking = !this.walking; this.target = null; } },
        { label: '캐릭터 숨기기 (트레이에서 다시 열기)', click: () => this.hide() },
        { type: 'separator' },
        { label: '종료', click: () => this.opts.onQuit() },
      ]).popup({ window: this.win });
    });
  }

  create() {
    this.win = new BrowserWindow({
      ...SIZE,
      transparent: true,
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      show: false,
      backgroundColor: '#00000000',
      webPreferences: { preload: this.opts.preload, contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    this.win.setAlwaysOnTop(true, 'floating');
    this.win.setIgnoreMouseEvents(true, { forward: true });
    this.win.removeMenu();
    this.win.webContents.on('will-navigate', (e) => e.preventDefault());
    this.win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    this.win.webContents.on('did-finish-load', () => this.push(true));
    this.win.on('closed', () => { this.win = null; this.stopWalk(); });
    this.win.loadFile(this.opts.html);
    // 처음 자리: 주 모니터 작업 영역의 오른쪽 아래
    const area = screen.getPrimaryDisplay().workArea;
    this.win.setPosition(area.x + area.width - SIZE.width - 60, area.y + area.height - SIZE.height);
  }

  isVisible() {
    return !!(this.win && !this.win.isDestroyed() && this.win.isVisible());
  }

  show() {
    if (!this.win) this.create();
    this.win.showInactive();
    this.push(true);
    this.startWalk();
  }

  hide() {
    if (this.win && !this.win.isDestroyed()) this.win.hide();
    this.stopWalk();
  }

  destroy() {
    this.stopWalk();
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.win = null;
  }

  /** 상태를 바꾸고 화면에 보낸다 (agent, busy, bubble, sticky) */
  set(partial) {
    if (partial && partial.bubble) this.lastBubbleAt = Date.now();
    Object.assign(this.state, partial);
    this.push(false, partial);
  }

  push(force, extra) {
    if (!this.win || this.win.isDestroyed()) return;
    const payload = { ...this.state, ...(extra || {}) };
    const key = JSON.stringify(payload);
    if (!force && key === this.lastSent) return;
    this.lastSent = key;
    this.win.webContents.send('pet:state', payload);
    if (extra && extra.bubble !== undefined) this.state.bubble = ''; // 말풍선은 한 번만 보낸다
  }

  startWalk() {
    if (!this.timer) this.timer = setInterval(() => this.step(), TICK_MS);
  }

  stopWalk() {
    clearInterval(this.timer);
    this.timer = null;
  }

  step() {
    if (!this.isVisible() || this.drag) return;
    const moving = (v) => {
      if (this.state.moving !== v || this.state.dir !== this.dir) {
        this.state.moving = v;
        this.state.dir = this.dir;
        this.push(false);
      }
    };
    if (!this.walking || this.state.busy || Date.now() < this.pauseUntil) return moving(false);
    const [x, y] = this.win.getPosition();
    const area = screen.getDisplayNearestPoint({ x: x + SIZE.width / 2, y: y + SIZE.height / 2 }).workArea;
    if (this.target === null) {
      this.target = Math.round(area.x + Math.random() * Math.max(0, area.width - SIZE.width));
    }
    const dx = this.target - x;
    if (Math.abs(dx) <= STEP_PX) {
      this.target = null;
      this.pauseUntil = Date.now() + 2500 + Math.random() * 6000; // 잠깐 쉬었다 다시 걷기
      return moving(false);
    }
    this.dir = dx > 0 ? 1 : -1;
    this.win.setPosition(x + this.dir * STEP_PX, y);
    moving(true);
  }

  startDrag() {
    if (!this.win) return;
    const cursor = screen.getCursorScreenPoint();
    const [wx, wy] = this.win.getPosition();
    this.drag = { start: cursor, offset: { x: cursor.x - wx, y: cursor.y - wy }, moved: 0 };
    clearInterval(this.dragTimer); // '놓기'를 못 받은 채 다시 끌면 앞 타이머가 남는다
    this.dragTimer = setInterval(() => {
      if (!this.drag || !this.win) return;
      const c = screen.getCursorScreenPoint();
      this.drag.moved = Math.max(this.drag.moved, Math.abs(c.x - this.drag.start.x) + Math.abs(c.y - this.drag.start.y));
      if (this.drag.moved > 4) this.win.setPosition(c.x - this.drag.offset.x, c.y - this.drag.offset.y);
    }, 16);
  }

  endDrag() {
    clearInterval(this.dragTimer);
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (d.moved <= 4) {
      this.opts.onOpen(); // 거의 안 움직였으면 클릭
      return;
    }
    // 놓은 자리에서 작업 영역 안으로만 맞추고, 그 높이에서 계속 걷는다
    const [x, y] = this.win.getPosition();
    const area = screen.getDisplayNearestPoint({ x: x + SIZE.width / 2, y: y + SIZE.height / 2 }).workArea;
    const nx = Math.min(Math.max(x, area.x), area.x + area.width - SIZE.width);
    const ny = Math.min(Math.max(y, area.y), area.y + area.height - SIZE.height);
    this.win.setPosition(nx, ny);
    this.target = null;
    this.pauseUntil = Date.now() + 3000;
  }
}

module.exports = { DeskPet };
