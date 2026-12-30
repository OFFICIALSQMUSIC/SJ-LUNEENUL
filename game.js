/**
 * SQMUSIC | Games — LUMEN SWARM (Rework)
 * - Fewer enemies, clearer combat choice
 * - Stages + portals
 * - Working shop & wardrobe
 * - Better controls
 */
(() => {
  "use strict";
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  let W = 480, H = 820, dpr = Math.min(devicePixelRatio || 1, 2);

  const SAVE_KEY = "sqmusic_lumen_v3";
  function load() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch { return {}; } }
  function save() { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); }
  let data = Object.assign({
    coins: 0, bestStage: 1,
    unlocked: ["default"], skin: "default",
    settings: { controls: "auto", manual: false, sound: true }
  }, load());

  const SKINS = {
    default: { name: "Lumen", color: "#00f5d4", price: 0 },
    crimson: { name: "Crimson", color: "#f72585", price: 120 },
    gold: { name: "Solar", color: "#ffd166", price: 250 },
    violet: { name: "Void", color: "#c77dff", price: 200 },
    ice: { name: "Frost", color: "#90e0ef", price: 160 },
    lime: { name: "Toxic", color: "#80ed99", price: 140 },
  };

  const START_WEAPONS = [
    { id: "pulse", name: "Pulse", desc: "Balanced auto orbs. Reliable." },
    { id: "arc", name: "Lightning", desc: "Chains between nearby foes." },
    { id: "blade", name: "Blades", desc: "Orbiting blades. Close range." },
    { id: "barrage", name: "Barrage", desc: "Wide cone of shots." },
  ];

  const WEAPONS = {
    pulse:   { name:"Pulse", cd:0.48, dmg:14, count:1, speed:7, life:1.6, color:"#00f5d4" },
    nova:    { name:"Nova", cd:0.7, dmg:18, count:1, speed:5.5, life:1.2, color:"#00bbf9", aoe:55 },
    arc:     { name:"Lightning", cd:0.95, dmg:22, range:160, color:"#ffd166" },
    blade:   { name:"Blades", cd:0.05, dmg:9, radius:48, color:"#f72585" },
    barrage: { name:"Barrage", cd:0.8, dmg:9, count:4, speed:9, life:0.9, color:"#b5179e", spread:0.38 },
    beam:    { name:"Beam", cd:0.1, dmg:5, color:"#4cc9f0", pierce:true },
  };

  const UPGRADES = [
    { id:"nova", type:"weapon", name:"Nova Shells", desc:"Exploding projectiles" },
    { id:"beam", type:"weapon", name:"Lumen Beam", desc:"Piercing laser" },
    { id:"damage", type:"passive", name:"Overcharge", desc:"+22% damage" },
    { id:"attackSpeed", type:"passive", name:"Rapid", desc:"+20% fire rate" },
    { id:"area", type:"passive", name:"Expansion", desc:"+25% range/area" },
    { id:"maxHp", type:"passive", name:"Shield+", desc:"+35 max HP" },
    { id:"speed", type:"passive", name:"Thrusters", desc:"+15% move speed" },
    { id:"heal", type:"instant", name:"Repair", desc:"Heal 50 HP" },
  ];

  const state = {
    mode: "menu", stage: 1, time: 0, kills: 0, xp: 0, xpNeed: 30, level: 1,
    ult: 0, shake: 0, portal: null, portalOpen: false, chosenWeapon: "pulse"
  };

  const player = {
    x: W/2, y: H/2, r: 15, hp: 100, maxHp: 100,
    speed: 3.8, vx: 0, vy: 0, angle: 0, invuln: 0,
    weapons: [], passives: { damage:1, attackSpeed:1, area:1, speed:1 }
  };

  let enemies = [], projectiles = [], gems = [], particles = [], floats = [];
  let blades = [], selectedStartWeapon = "pulse";

  // ---- INPUT ----
  const mouse = { x: W/2, y: H/2 };
  const keys = {};
  const joy = { on: false, dx: 0, dy: 0, cx: 0, cy: 0 };
  let shootHeld = false, ultPressed = false;

  function pos(e) {
    const r = canvas.getBoundingClientRect();
    const cx = e.touches ? e.touches[0].clientX : e.clientX;
    const cy = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: ((cx - r.left) / r.width) * W, y: ((cy - r.top) / r.height) * H };
  }
  canvas.addEventListener("mousemove", e => { const p = pos(e); mouse.x = p.x; mouse.y = p.y; });
  canvas.addEventListener("touchmove", e => { e.preventDefault(); const p = pos(e); mouse.x = p.x; mouse.y = p.y; }, { passive: false });

  window.addEventListener("keydown", e => {
    keys[e.code] = true;
    if (e.code === "Escape") {
      if (state.mode === "playing") pause();
      else if (state.mode === "paused") resume();
    }
    if (data.settings.manual && (e.code === "Space" || e.code === "KeyJ")) shootHeld = true;
    if (data.settings.manual && e.code === "KeyK") ultPressed = true;
  });
  window.addEventListener("keyup", e => {
    keys[e.code] = false;
    if (e.code === "Space" || e.code === "KeyJ") shootHeld = false;
  });

  // Joystick
  const joyZone = document.getElementById("joystick-zone");
  const joyKnob = document.getElementById("joystick-knob");
  const joyBase = document.getElementById("joystick-base");

  function joyStart(e) {
    if (data.settings.controls !== "joystick") return;
    e.preventDefault();
    joy.on = true;
    const rect = joyBase.getBoundingClientRect();
    joy.cx = rect.left + rect.width / 2;
    joy.cy = rect.top + rect.height / 2;
    joyMove(e);
  }
  function joyMove(e) {
    if (!joy.on) return;
    e.preventDefault();
    const t = e.touches ? e.touches[0] : e;
    let dx = t.clientX - joy.cx, dy = t.clientY - joy.cy;
    const max = 38, len = Math.hypot(dx, dy) || 1;
    const c = Math.min(len, max);
    joy.dx = (dx / len) * (c / max);
    joy.dy = (dy / len) * (c / max);
    joyKnob.style.transform = `translate(${(dx/len)*c}px,${(dy/len)*c}px)`;
  }
  function joyEnd() {
    joy.on = false; joy.dx = 0; joy.dy = 0;
    joyKnob.style.transform = "translate(0,0)";
  }
  joyZone.addEventListener("touchstart", joyStart, { passive: false });
  joyZone.addEventListener("touchmove", joyMove, { passive: false });
  joyZone.addEventListener("touchend", joyEnd);
  joyZone.addEventListener("mousedown", joyStart);
  window.addEventListener("mousemove", e => { if (joy.on) joyMove(e); });
  window.addEventListener("mouseup", joyEnd);

  document.getElementById("btn-shoot").onpointerdown = () => shootHeld = true;
  document.getElementById("btn-shoot").onpointerup = () => shootHeld = false;
  document.getElementById("btn-ult").onclick = () => ultPressed = true;

  // ---- AUDIO ----
  let actx = null;
  function beep(f, d = 0.06, type = "sine", v = 0.06) {
    if (!data.settings.sound) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(v, actx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + d);
      o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + d);
    } catch {}
  }

  // ---- UTILS ----
  const rand = (a, b) => a + Math.random() * (b - a);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function fmt(t) { const m = Math.floor(t/60), s = Math.floor(t%60); return m + ":" + (s<10?"0":"") + s; }
  function burst(x, y, col, n = 8, sp = 3) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, s = sp * rand(0.4, 1);
      particles.push({ x, y, vx: Math.cos(a)*s, vy: Math.sin(a)*s, life: rand(0.3, 0.8), r: rand(1.5, 3.5), color: col });
    }
  }
  function ftext(x, y, t, c = "#fff") { floats.push({ x, y, t, c, life: 1 }); }

  function show(id) { document.getElementById(id).classList.remove("hidden"); }
  function hide(id) { document.getElementById(id).classList.add("hidden"); }
  function hideAll() { ["menu","settings","wardrobe","shop","weapon-select","levelup","pause","stageclear","gameover"].forEach(hide); }

  function applyControlsUI() {
    if (data.settings.controls === "joystick" && state.mode === "playing") show("joystick-zone");
    else hide("joystick-zone");
    if (data.settings.manual && state.mode === "playing") show("action-buttons");
    else hide("action-buttons");
  }

  // ---- MENU / SHOP / WARDROBE ----
  function refreshCoins() {
    document.getElementById("menu-coins").textContent = data.coins;
    document.getElementById("coins").textContent = data.coins;
    document.getElementById("shop-coins").textContent = data.coins;
    document.getElementById("best-stage").textContent = data.bestStage;
  }

  function openWardrobe() {
    hideAll(); show("wardrobe");
    const grid = document.getElementById("skin-grid");
    const msg = document.getElementById("wardrobe-msg");
    msg.textContent = "";
    grid.innerHTML = "";
    for (const [id, s] of Object.entries(SKINS)) {
      const unlocked = data.unlocked.includes(id);
      const card = document.createElement("div");
      card.className = "skin-card" + (data.skin === id ? " active" : "");
      card.innerHTML = `<div class="preview" style="background:${s.color}"></div>
        <div class="name">${s.name}</div>
        ${unlocked ? (data.skin === id ? "Equipped" : "Tap to equip") : `<div style="opacity:.5;font-size:11px">◆ ${s.price}</div>`}`;
      card.onclick = () => {
        if (!unlocked) {
          msg.textContent = "Buy it in the Shop first";
          msg.style.color = "#f72585";
          return;
        }
        data.skin = id;
        save();
        msg.textContent = s.name + " equipped";
        msg.style.color = "#00f5d4";
        openWardrobe();
      };
      grid.appendChild(card);
    }
  }

  function openShop() {
    hideAll(); show("shop");
    refreshCoins();
    const list = document.getElementById("shop-list");
    const msg = document.getElementById("shop-msg");
    msg.textContent = "";
    list.innerHTML = "";
    let any = false;
    for (const [id, s] of Object.entries(SKINS)) {
      if (data.unlocked.includes(id)) continue;
      any = true;
      const card = document.createElement("div");
      card.className = "shop-card";
      card.innerHTML = `<div class="preview" style="width:34px;height:34px;border-radius:50%;background:${s.color};margin:0 auto 6px"></div>
        <div class="name">${s.name}</div><div class="price">◆ ${s.price}</div>`;
      card.onclick = () => {
        if (data.coins < s.price) {
          msg.textContent = "Not enough coins";
          msg.style.color = "#f72585";
          return;
        }
        data.coins -= s.price;
        data.unlocked.push(id);
        save();
        msg.textContent = "Bought " + s.name + "!";
        msg.style.color = "#00f5d4";
        beep(700, 0.1);
        refreshCoins();
        openShop();
      };
      list.appendChild(card);
    }
    if (!any) list.innerHTML = `<p style="grid-column:1/-1;opacity:.5">All skins owned</p>`;
  }

  function openSettings() {
    hideAll(); show("settings");
    document.getElementById("set-controls").value = data.settings.controls;
    document.getElementById("set-manual").checked = data.settings.manual;
    document.getElementById("set-sound").checked = data.settings.sound;
  }
  function closeSettings() {
    data.settings.controls = document.getElementById("set-controls").value;
    data.settings.manual = document.getElementById("set-manual").checked;
    data.settings.sound = document.getElementById("set-sound").checked;
    save();
    hide("settings"); show("menu");
  }

  function openWeaponSelect() {
    hideAll(); show("weapon-select");
    const box = document.getElementById("weapon-choices");
    box.innerHTML = "";
    START_WEAPONS.forEach(w => {
      const c = document.createElement("div");
      c.className = "weapon-card";
      c.innerHTML = `<div class="name">${w.name}</div><div class="desc">${w.desc}</div>`;
      c.onclick = () => {
        selectedStartWeapon = w.id;
        beginRun();
      };
      box.appendChild(c);
    });
  }

  // ---- GAME FLOW ----
  function beginRun() {
    state.mode = "playing";
    state.stage = 1; state.time = 0; state.kills = 0; state.xp = 0; state.xpNeed = 30;
    state.level = 1; state.ult = 0; state.shake = 0; state.portal = null; state.portalOpen = false;
    Object.assign(player, {
      x: W/2, y: H/2, hp: 100, maxHp: 100, speed: 3.8, vx: 0, vy: 0, invuln: 0,
      passives: { damage: 1, attackSpeed: 1, area: 1, speed: 1 },
      weapons: [{ id: selectedStartWeapon, cd: 0, level: 1 }]
    });
    blades = [];
    if (selectedStartWeapon === "blade") {
      blades.push({ a: 0 }, { a: Math.PI });
    }
    enemies = []; projectiles = []; gems = []; particles = []; floats = [];
    hideAll(); hide("menu"); show("hud");
    document.getElementById("weapon-name").textContent = WEAPONS[selectedStartWeapon].name;
    applyControlsUI();
    updateHUD();
    if (actx && actx.state === "suspended") actx.resume();
  }

  function pause() {
    if (state.mode !== "playing") return;
    state.mode = "paused";
    hide("joystick-zone"); hide("action-buttons");
    show("pause");
  }
  function resume() {
    state.mode = "playing";
    hide("pause");
    applyControlsUI();
  }
  function toMenu() {
    state.mode = "menu";
    hideAll(); hide("hud"); hide("joystick-zone"); hide("action-buttons");
    show("menu");
    refreshCoins();
  }

  function stageClear() {
    state.mode = "stageclear";
    state.portalOpen = false;
    state.portal = null;
    hide("joystick-zone"); hide("action-buttons");
    document.getElementById("sc-stage").textContent = state.stage;
    document.getElementById("sc-kills").textContent = state.kills;
    show("stageclear");
    beep(520, 0.1); beep(780, 0.15);
  }

  function nextStage() {
    state.stage++;
    if (state.stage > data.bestStage) { data.bestStage = state.stage; save(); }
    // heal a bit, clear field, harder
    player.hp = Math.min(player.maxHp, player.hp + 25);
    enemies = []; projectiles = []; gems = [];
    state.portal = null; state.portalOpen = false;
    state.mode = "playing";
    hide("stageclear");
    applyControlsUI();
    updateHUD();
    ftext(W/2, H/2, "STAGE " + state.stage, "#00f5d4");
  }

  function gameOver() {
    state.mode = "gameover";
    const earned = Math.floor(state.kills * 1.2 + state.stage * 15 + state.time * 0.3);
    data.coins += earned;
    if (state.stage > data.bestStage) data.bestStage = state.stage;
    save();
    document.getElementById("go-stage").textContent = state.stage;
    document.getElementById("go-kills").textContent = state.kills;
    document.getElementById("go-coins").textContent = earned;
    hide("hud"); hide("joystick-zone"); hide("action-buttons");
    show("gameover");
    beep(90, 0.35, "sawtooth", 0.08);
    refreshCoins();
  }

  function updateHUD() {
    document.getElementById("stage").textContent = state.stage;
    document.getElementById("time").textContent = fmt(state.time);
    document.getElementById("kills").textContent = state.kills;
    document.getElementById("xp-bar").style.width = (state.xp / state.xpNeed * 100) + "%";
    document.getElementById("hp-bar").style.width = (player.hp / player.maxHp * 100) + "%";
    document.getElementById("hp-text").textContent = Math.ceil(player.hp);
    document.getElementById("ult-bar").style.width = state.ult + "%";
    document.getElementById("coins").textContent = data.coins;
    if (state.portalOpen) show("portal-hint"); else hide("portal-hint");
  }

  function levelUp() {
    state.mode = "levelup";
    state.level++;
    state.xp = 0;
    state.xpNeed = Math.floor(28 + state.level * 22);
    const owned = player.weapons.map(w => w.id);
    const pool = UPGRADES.filter(u => !(u.type === "weapon" && owned.includes(u.id)))
      .sort(() => Math.random() - 0.5).slice(0, 3);
    while (pool.length < 3) pool.push(UPGRADES[2 + Math.floor(Math.random() * 5)]);
    const box = document.getElementById("upgrade-choices");
    box.innerHTML = "";
    pool.forEach(u => {
      const c = document.createElement("div");
      c.className = "upgrade-card";
      c.innerHTML = `<div class="name">${u.name}</div><div class="desc">${u.desc}</div>`;
      c.onclick = () => {
        if (u.type === "weapon") {
          player.weapons.push({ id: u.id, cd: 0, level: 1 });
          if (u.id === "blade") blades.push({ a: 0 }, { a: Math.PI });
        } else if (u.type === "passive") {
          if (u.id === "damage") player.passives.damage *= 1.22;
          if (u.id === "attackSpeed") player.passives.attackSpeed *= 1.2;
          if (u.id === "area") player.passives.area *= 1.25;
          if (u.id === "maxHp") { player.maxHp += 35; player.hp = Math.min(player.hp + 35, player.maxHp); }
          if (u.id === "speed") player.passives.speed *= 1.15;
        } else if (u.id === "heal") player.hp = Math.min(player.maxHp, player.hp + 50);
        hide("levelup");
        state.mode = "playing";
        applyControlsUI();
        updateHUD();
      };
      box.appendChild(c);
    });
    hide("joystick-zone"); hide("action-buttons");
    show("levelup");
    beep(600, 0.08); beep(800, 0.1);
  }

  // Buttons
  document.getElementById("btn-start").onclick = openWeaponSelect;
  document.getElementById("btn-weapon-back").onclick = () => { hide("weapon-select"); show("menu"); };
  document.getElementById("btn-again").onclick = openWeaponSelect;
  document.getElementById("btn-menu").onclick = toMenu;
  document.getElementById("btn-settings").onclick = openSettings;
  document.getElementById("btn-settings-back").onclick = closeSettings;
  document.getElementById("btn-wardrobe").onclick = openWardrobe;
  document.getElementById("btn-wardrobe-back").onclick = () => { hide("wardrobe"); show("menu"); };
  document.getElementById("btn-shop").onclick = openShop;
  document.getElementById("btn-shop-back").onclick = () => { hide("shop"); show("menu"); };
  document.getElementById("btn-pause").onclick = pause;
  document.getElementById("btn-resume").onclick = resume;
  document.getElementById("btn-quit").onclick = toMenu;
  document.getElementById("btn-next").onclick = nextStage;

  // ---- SPAWN (fewer enemies) ----
  let spawnT = 0;
  function spawnEnemy() {
    // Hard cap on enemies
    if (enemies.length >= 12 + state.stage * 2) return;
    const side = Math.floor(Math.random() * 4);
    let x, y;
    if (side === 0) { x = rand(0, W); y = -30; }
    else if (side === 1) { x = W + 30; y = rand(0, H); }
    else if (side === 2) { x = rand(0, W); y = H + 30; }
    else { x = -30; y = rand(0, H); }

    const t = state.time + state.stage * 20;
    let type = "basic", hp = 16 + t * 1.1, spd = 1.0 + Math.min(t * 0.01, 1.2);
    let r = 12, col = "#f72585", xp = 4;
    const roll = Math.random();
    if (t > 40 && roll < 0.2) { type = "fast"; hp *= 0.6; spd *= 1.7; r = 9; col = "#ff6b6b"; xp = 5; }
    else if (t > 70 && roll < 0.32) { type = "tank"; hp *= 2.8; spd *= 0.55; r = 18; col = "#9b5de5"; xp = 10; }

    enemies.push({ x, y, r, hp, maxHp: hp, spd, type, col, xp, flash: 0 });
  }

  // ---- COMBAT ----
  function nearest(range) {
    let best = null, bd = range;
    for (const e of enemies) {
      const d = dist(player, e);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  function fire(dt) {
    const canShoot = !data.settings.manual || shootHeld;
    for (const w of player.weapons) {
      const def = WEAPONS[w.id];
      if (!def) continue;
      w.cd -= dt * player.passives.attackSpeed;
      if (w.cd > 0) continue;
      if (!canShoot && w.id !== "blade") continue;
      w.cd = def.cd;

      const dmg = def.dmg * player.passives.damage * (1 + (w.level - 1) * 0.12);
      const n = nearest(220 * player.passives.area);

      if (w.id === "pulse" || w.id === "nova" || w.id === "barrage") {
        const cnt = (def.count || 1) + Math.floor((w.level - 1) / 2);
        const base = n ? ang(player, n) : player.angle;
        for (let i = 0; i < cnt; i++) {
          let a = base;
          if (def.spread) a += (i - (cnt - 1) / 2) * def.spread;
          projectiles.push({
            x: player.x, y: player.y,
            vx: Math.cos(a) * def.speed, vy: Math.sin(a) * def.speed,
            r: 5, dmg, life: def.life, color: def.color, aoe: def.aoe ? def.aoe * player.passives.area : 0
          });
        }
        beep(480 + rand(0, 60), 0.03, "square", 0.03);
      }
      if (w.id === "arc") {
        const targets = enemies.filter(e => dist(player, e) < (def.range || 150) * player.passives.area)
          .sort((a, b) => dist(player, a) - dist(player, b)).slice(0, 2 + w.level);
        for (const t of targets) {
          t.hp -= dmg; t.flash = 0.12;
          projectiles.push({ x: player.x, y: player.y, tx: t.x, ty: t.y, life: 0.14, color: def.color, light: true });
        }
        if (targets.length) beep(750, 0.05, "sawtooth", 0.04);
      }
      if (w.id === "beam" && n) {
        const a = ang(player, n);
        projectiles.push({
          x: player.x, y: player.y, vx: Math.cos(a) * 20, vy: Math.sin(a) * 20,
          r: 4, dmg, life: 0.12, color: def.color, pierce: true
        });
      }
    }

    // Blades always
    if (player.weapons.some(w => w.id === "blade")) {
      const bw = player.weapons.find(w => w.id === "blade");
      while (blades.length < 2 + Math.floor((bw.level - 1) / 2)) blades.push({ a: Math.random() * 6.28 });
      for (const b of blades) {
        b.a += 0.11 * player.passives.attackSpeed;
        const rad = 46 * player.passives.area;
        const bx = player.x + Math.cos(b.a) * rad;
        const by = player.y + Math.sin(b.a) * rad;
        for (const e of enemies) {
          if (dist({ x: bx, y: by }, e) < 11 + e.r) {
            e.hp -= 7 * player.passives.damage * 0.016 * 60;
            e.flash = 0.08;
          }
        }
      }
    }

    // Ult
    if (ultPressed && state.ult >= 100) {
      state.ult = 0;
      enemies.forEach(e => { e.hp -= 90 * player.passives.damage; e.flash = 0.2; });
      burst(player.x, player.y, "#ffd166", 30, 7);
      state.shake = 12;
      ftext(player.x, player.y - 30, "ULT", "#ffd166");
      beep(180, 0.2, "sawtooth", 0.1);
      updateHUD();
    }
    ultPressed = false;
  }

  // ---- UPDATE ----
  function update(dt) {
    if (state.mode !== "playing") return;
    state.time += dt;
    state.shake *= 0.9;
    if (player.invuln > 0) player.invuln -= dt;

    // Movement — stronger response
    const spd = player.speed * player.passives.speed;
    let ix = 0, iy = 0;
    const mode = data.settings.controls;

    if (mode === "keyboard") {
      if (keys["KeyW"] || keys["ArrowUp"]) iy -= 1;
      if (keys["KeyS"] || keys["ArrowDown"]) iy += 1;
      if (keys["KeyA"] || keys["ArrowLeft"]) ix -= 1;
      if (keys["KeyD"] || keys["ArrowRight"]) ix += 1;
      const len = Math.hypot(ix, iy) || 1;
      player.vx += (ix / len) * spd * 0.35;
      player.vy += (iy / len) * spd * 0.35;
      if (ix || iy) player.angle = Math.atan2(iy, ix);
    } else if (mode === "joystick") {
      player.vx += joy.dx * spd * 0.4;
      player.vy += joy.dy * spd * 0.4;
      if (joy.dx || joy.dy) player.angle = Math.atan2(joy.dy, joy.dx);
    } else {
      const dx = mouse.x - player.x, dy = mouse.y - player.y, d = Math.hypot(dx, dy);
      if (d > 12) {
        player.vx += (dx / d) * spd * 0.32;
        player.vy += (dy / d) * spd * 0.32;
        player.angle = Math.atan2(dy, dx);
      }
    }
    // friction
    player.vx *= 0.82;
    player.vy *= 0.82;
    player.x = clamp(player.x + player.vx, 16, W - 16);
    player.y = clamp(player.y + player.vy, 16, H - 16);

    // Spawn slower
    spawnT -= dt;
    const interval = Math.max(0.55, 1.4 - state.stage * 0.08 - state.time * 0.004);
    if (spawnT <= 0) {
      spawnEnemy();
      if (state.stage > 2 && Math.random() < 0.3) spawnEnemy();
      spawnT = interval;
    }

    // Portal after enough kills for the stage
    const needKills = 12 + state.stage * 8;
    if (!state.portalOpen && state.kills >= needKills) {
      state.portalOpen = true;
      state.portal = { x: W / 2, y: 80, r: 28, pulse: 0 };
      ftext(W / 2, H / 2, "PORTAL OPEN", "#00f5d4");
      beep(660, 0.12);
      updateHUD();
    }
    if (state.portal && state.portalOpen) {
      state.portal.pulse += dt * 3;
      if (dist(player, state.portal) < state.portal.r + player.r) {
        stageClear();
        return;
      }
    }

    fire(dt);

    // Projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.life -= dt;
      if (p.light) { if (p.life <= 0) projectiles.splice(i, 1); continue; }
      p.x += p.vx; p.y += p.vy;
      if (p.life <= 0 || p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) {
        projectiles.splice(i, 1); continue;
      }
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (dist(p, e) < p.r + e.r) {
          e.hp -= p.dmg; e.flash = 0.1;
          if (p.aoe) enemies.forEach(e2 => { if (e2 !== e && dist(p, e2) < p.aoe) { e2.hp -= p.dmg * 0.5; e2.flash = 0.08; } });
          burst(p.x, p.y, p.color, 4, 2);
          if (!p.pierce) { projectiles.splice(i, 1); break; }
        }
      }
    }

    // Enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.flash > 0) e.flash -= dt;
      const a = ang(e, player);
      e.x += Math.cos(a) * e.spd;
      e.y += Math.sin(a) * e.spd;

      if (dist(e, player) < e.r + player.r && player.invuln <= 0) {
        const dmg = e.type === "tank" ? 16 : e.type === "fast" ? 9 : 11;
        player.hp -= dmg;
        player.invuln = 0.7;
        state.shake = 6;
        burst(player.x, player.y, "#f72585", 8, 3);
        beep(100, 0.08, "sawtooth", 0.06);
        if (player.hp <= 0) { player.hp = 0; gameOver(); return; }
        updateHUD();
      }

      if (e.hp <= 0) {
        state.kills++;
        state.ult = Math.min(100, state.ult + 4);
        gems.push({ x: e.x, y: e.y, r: 6, val: e.xp, life: 12, mag: false });
        burst(e.x, e.y, e.col, 8, 4);
        enemies.splice(i, 1);
        beep(300 + rand(0, 100), 0.04, "triangle", 0.03);
        updateHUD();
      }
    }

    // Gems
    for (let i = gems.length - 1; i >= 0; i--) {
      const g = gems[i];
      g.life -= dt;
      const d = dist(g, player);
      if (d < 70) g.mag = true;
      if (g.mag) {
        const a = ang(g, player);
        g.x += Math.cos(a) * 9; g.y += Math.sin(a) * 9;
      }
      if (d < player.r + 8) {
        state.xp += g.val;
        gems.splice(i, 1);
        if (state.xp >= state.xpNeed) levelUp();
        updateHUD();
        continue;
      }
      if (g.life <= 0) gems.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx; p.y += p.vy; p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = floats.length - 1; i >= 0; i--) {
      floats[i].y -= 1.2; floats[i].life -= dt;
      if (floats[i].life <= 0) floats.splice(i, 1);
    }
  }

  // ---- DRAW ----
  function draw() {
    ctx.save();
    if (state.shake > 0.4) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);

    const g = ctx.createRadialGradient(W/2, H/2, 0, W/2, H/2, H * 0.8);
    g.addColorStop(0, "#0a1525"); g.addColorStop(1, "#02040a");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(130,200,255,0.18)";
    for (let i = 0; i < 50; i++) {
      ctx.fillRect((i * 73 + state.time * 2) % W, (i * 97) % H, 1.5, 1.5);
    }

    // Portal
    if (state.portal && state.portalOpen) {
      const p = state.portal;
      const pulse = 1 + Math.sin(p.pulse) * 0.15;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * pulse + 12, 0, 6.28);
      ctx.fillStyle = "rgba(0,245,212,0.15)"; ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * pulse, 0, 6.28);
      ctx.strokeStyle = "#00f5d4"; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.5, 0, 6.28);
      ctx.fillStyle = "rgba(0,245,212,0.4)"; ctx.fill();
    }

    for (const gem of gems) {
      ctx.beginPath(); ctx.arc(gem.x, gem.y, gem.r, 0, 6.28);
      ctx.fillStyle = "#00f5d4"; ctx.fill();
    }

    for (const p of projectiles) {
      if (p.light) {
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.tx, p.ty);
        ctx.strokeStyle = p.color; ctx.lineWidth = 2; ctx.globalAlpha = p.life * 6; ctx.stroke();
        ctx.globalAlpha = 1; continue;
      }
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28);
      ctx.fillStyle = p.color; ctx.fill();
    }

    for (const b of blades) {
      const rad = 46 * player.passives.area;
      const bx = player.x + Math.cos(b.a) * rad, by = player.y + Math.sin(b.a) * rad;
      ctx.beginPath(); ctx.arc(bx, by, 7, 0, 6.28); ctx.fillStyle = "#f72585"; ctx.fill();
    }

    for (const e of enemies) {
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 6.28);
      ctx.fillStyle = e.flash > 0 ? "#fff" : e.col; ctx.fill();
    }

    // Player
    const inv = player.invuln > 0 && Math.floor(player.invuln * 10) % 2 === 0;
    if (!inv) {
      const col = SKINS[data.skin]?.color || "#00f5d4";
      ctx.beginPath(); ctx.arc(player.x, player.y, player.r + 9, 0, 6.28);
      ctx.fillStyle = col + "25"; ctx.fill();
      ctx.beginPath(); ctx.arc(player.x, player.y, player.r, 0, 6.28);
      ctx.fillStyle = col; ctx.fill();
      ctx.beginPath();
      ctx.arc(player.x + Math.cos(player.angle) * 4, player.y + Math.sin(player.angle) * 4, 4, 0, 6.28);
      ctx.fillStyle = "#fff"; ctx.fill();
    }

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life); ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fillStyle = p.color; ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "center"; ctx.font = "bold 14px Orbitron,sans-serif";
    for (const t of floats) {
      ctx.globalAlpha = t.life; ctx.fillStyle = t.c; ctx.fillText(t.t, t.x, t.y);
    }
    ctx.globalAlpha = 1; ctx.textAlign = "left";
    ctx.restore();
  }

  // ---- LOOP ----
  function resize() {
    const mw = Math.min(window.innerWidth, 500), mh = window.innerHeight, as = W / H;
    let cw = mw, ch = mw / as; if (ch > mh) { ch = mh; cw = mh * as; }
    canvas.style.width = cw + "px"; canvas.style.height = ch + "px";
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize); resize();

  let last = performance.now();
  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    update(dt); draw();
    requestAnimationFrame(loop);
  }

  refreshCoins();
  document.title = "SQMUSIC | Games";
  requestAnimationFrame(loop);
})();
