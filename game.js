// game.js — Улица с такси, большой клуб, компании/пары, шлепки по заду и удары головой об стол
const THREE = window.THREE;
import { ClubAudio } from './audio.js';
import { ClubNPC, preloadHumanModel } from './npc.js';

const CLUB_BOUNDS = { minX: -10.8, maxX: 10.8, minZ: -12.8, maxZ: 12.8 };

class ClubBrawlGame {
  constructor() {
    this.audio = new ClubAudio();
    this.npcs = new Array();
    this.props = new Array();
    this.shards = new Array();
    this.surfaces = new Array();
    this.drunk = 0;
    this.hp = 100;
    this.flash = 0;
    this.knocked = false;
    this.headKick = new THREE.Vector3();
    this.dodgeWindow = 0;
    this.spawnTimer = 0;
    this.settings = { goreEnabled: true, chaosMode: 'high', bounds: CLUB_BOUNDS };

    this.init();
  }

  async init() {
    await preloadHumanModel();
    this.initScene();
    this.buildStreetAndBigClub();
    this.spawnProps();
    this.initHands();
    this.bindUI();
    this.spawnInitialNpcs();

    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this.loop());
    window.logDebug('Клуб готов! Жми ENTER VR.');
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06040f);
    this.scene.fog = new THREE.FogExp2(0x090516, 0.028);

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 80);
    this.rig = new THREE.Group();
    this.rig.position.set(-1.6, 0, 16.5);
    this.rig.add(this.camera);
    this.scene.add(this.rig);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.xr.enabled = true;
    document.body.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0x523485, 1.4));

    this.pLight = new THREE.PointLight(0xff2a85, 6.0, 22);
    this.pLight.position.set(-5.5, 4.2, -3);
    this.scene.add(this.pLight);

    this.cLight = new THREE.PointLight(0x00f0ff, 6.0, 22);
    this.cLight.position.set(5.5, 4.2, 2);
    this.scene.add(this.cLight);

    this.barLight = new THREE.PointLight(0xffaa33, 4.2, 16);
    this.barLight.position.set(0, 3.2, -9.8);
    this.scene.add(this.barLight);

    this.streetLight = new THREE.PointLight(0xffe4a0, 4.5, 18);
    this.streetLight.position.set(0, 4.5, 16.5);
    this.scene.add(this.streetLight);

    this.redScreen = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x990000, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false })
    );
    this.camera.add(this.redScreen);
  }
    buildStreetAndBigClub() {
    const clubFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 26),
      new THREE.MeshStandardMaterial({ color: 0x12101c, roughness: 0.35, metalness: 0.2 })
    );
    clubFloor.rotation.x = -Math.PI / 2;
    this.scene.add(clubFloor);

    const danceFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 8.5),
      new THREE.MeshStandardMaterial({ color: 0x1d1135, emissive: 0x2a0d5c, emissiveIntensity: 0.65, roughness: 0.2 })
    );
    danceFloor.rotation.x = -Math.PI / 2;
    danceFloor.position.set(0, 0.006, -1.5);
    this.scene.add(danceFloor);

    const street = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 10),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 })
    );
    street.rotation.x = -Math.PI / 2;
    street.position.set(0, 0, 18);
    this.scene.add(street);

    this.buildTaxiCar(new THREE.Vector3(1.8, 0, 17.5));

    const wallM = new THREE.MeshStandardMaterial({ color: 0x181326, roughness: 0.85 });
    const wall = (w, h, x, y, z, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallM);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      this.scene.add(m);
    };
    wall(22, 4.8, 0, 2.4, -13, 0);
    wall(26, 4.8, -11, 2.4, 0, Math.PI / 2);
    wall(26, 4.8, 11, 2.4, 0, -Math.PI / 2);
    wall(9.7, 4.8, -6.15, 2.4, 13, Math.PI);
    wall(9.7, 4.8, 6.15, 2.4, 13, Math.PI);
    wall(2.6, 2.0, 0, 3.8, 13, Math.PI);

    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.65, 0.18),
      new THREE.MeshBasicMaterial({ color: 0xff2a85 })
    );
    signBoard.position.set(0, 3.35, 13.12);
    this.scene.add(signBoard);

    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 26),
      new THREE.MeshStandardMaterial({ color: 0x090710 })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 4.8;
    this.scene.add(ceil);

    this.addBox(7.5, 1.12, 1.05, 0, 0.56, -10.2, 0x2a1810);
    this.addBox(3.4, 1.15, 1.3, -7.8, 0.575, -9.8, 0x111827);
    this.djDeck = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.14, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x006688 })
    );
    this.djDeck.position.set(-7.8, 1.22, -9.8);
    this.scene.add(this.djDeck);

    this.addBox(1.3, 0.85, 1.3, 7.8, 0.425, -4.5, 0x261c33);
    this.addBox(1.3, 0.85, 1.3, 7.8, 0.425, 1.5, 0x261c33);
    this.addBox(0.8, 0.75, 3.2, 9.6, 0.375, -4.5, 0x4c1d95);
    this.addBox(0.8, 0.75, 3.2, 9.6, 0.375, 1.5, 0x4c1d95);

    this.addBox(1.3, 0.85, 1.3, -7.8, 0.425, -2.5, 0x261c33);
    this.addBox(1.3, 0.85, 1.3, -7.8, 0.425, 3.2, 0x261c33);
  }

  buildTaxiCar(pos) {
    const taxi = new THREE.Group();
    taxi.position.copy(pos);
    taxi.rotation.y = Math.PI / 2;

    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.35 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.8 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.68, 4.5), yellowMat);
    chassis.position.y = 0.62;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.58, 2.3), glassMat);
    cabin.position.set(0, 1.22, -0.15);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 2.32), yellowMat);
    roof.position.set(0, 1.52, -0.15);

    const taxiSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.18, 0.24),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    taxiSign.position.set(0, 1.64, -0.15);

    [-0.68, 0.68].forEach((x) => {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      hl.position.set(x, 0.68, 2.25);
      const tl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      tl.position.set(x, 0.68, -2.25);
      taxi.add(hl, tl);
    });

    const addWheel = (wx, wz) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14), wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.36, wz);
      taxi.add(w);
    };
    addWheel(-0.98, 1.35);
    addWheel(0.98, 1.35);
    addWheel(-0.98, -1.35);
    addWheel(0.98, -1.35);

    taxi.add(chassis, cabin, roof, taxiSign);
    this.scene.add(taxi);
  }

  addBox(w, h, d, x, y, z, col) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col }));
    m.position.set(x, y, z);
    this.scene.add(m);
    this.surfaces.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, topY: y + h / 2 });
  }


  spawnProps() {
    this.makeProp('bottle', -2.8, 1.27, -10.1, 0x14532d);
    this.makeProp('bottle', -1.4, 1.27, -10.2, 0x92400e);
    this.makeProp('bottle', 0.0, 1.27, -10.1, 0x14532d);
    this.makeProp('bottle', 1.5, 1.27, -10.2, 0x92400e);
    this.makeProp('bottle', 2.9, 1.27, -10.1, 0x14532d);
    this.makeProp('bottle', 7.7, 1.0, -4.4, 0x92400e);
    this.makeProp('bottle', 7.9, 1.0, 1.4, 0x14532d);
    this.makeProp('bottle', -7.7, 1.0, -2.4, 0x92400e);
    this.makeProp('bottle', -7.8, 1.0, 3.1, 0x14532d);

    this.makeProp('glass', -2.1, 1.19, -10.0, 0xbae6fd);
    this.makeProp('glass', -0.6, 1.19, -10.0, 0xbae6fd);
    this.makeProp('glass', 0.8, 1.19, -10.0, 0xbae6fd);
    this.makeProp('glass', 2.2, 1.19, -10.0, 0xbae6fd);
    this.makeProp('glass', 7.8, 0.92, -4.6, 0xbae6fd);
    this.makeProp('glass', -7.8, 0.92, 3.3, 0xbae6fd);

    this.makeProp('chair', -2.5, 0.3, -8.9, 0x3f2e3e);
    this.makeProp('chair', -0.8, 0.3, -8.9, 0x3f2e3e);
    this.makeProp('chair', 0.9, 0.3, -8.9, 0x3f2e3e);
    this.makeProp('chair', 2.6, 0.3, -8.9, 0x3f2e3e);
    this.makeProp('chair', 6.6, 0.3, -4.5, 0x3f2e3e);
    this.makeProp('chair', 6.6, 0.3, 1.5, 0x3f2e3e);
    this.makeProp('chair', -6.6, 0.3, -2.5, 0x3f2e3e);
  }

  makeProp(type, x, y, z, col) {
    const group = new THREE.Group();
    let halfH = 0.15;

    if (type === 'bottle') {
      const glassMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.86 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 0.17, 16), glassMat);
      body.position.y = -0.04;
      const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.04, 0.055, 16), glassMat);
      shoulder.position.y = 0.072;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.075, 14), glassMat);
      neck.position.y = 0.135;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.022, 12), new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.6 }));
      cap.position.y = 0.18;
      const label = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0415, 0.0415, 0.085, 16, 1, true, -0.9, 1.8),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.8 })
      );
      label.position.y = -0.035;
      group.add(body, shoulder, neck, cap, label);
      halfH = 0.15;
    } else if (type === 'glass') {
      const glassMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.08, transparent: true, opacity: 0.58 });
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.085, 16), glassMat);
      cup.position.y = 0.025;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.045, 10), glassMat);
      stem.position.y = -0.035;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.008, 14), glassMat);
      base.position.y = -0.058;
      group.add(cup, stem, base);
      halfH = 0.065;
    } else {
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 16), new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }));
      seat.position.y = 0.27;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.16, 0.54, 12), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7 }));
      group.add(seat, leg);
      halfH = 0.3;
    }

    group.position.set(x, y, z);
    this.scene.add(group);
    this.props.push({
      type, mesh: group, halfH,
      dmg: type === 'chair' ? 42 : (type === 'bottle' ? 32 : 20),
      fragile: type !== 'chair',
      broken: false,
      vel: new THREE.Vector3(),
      sips: type === 'chair' ? 0 : 3,
      sipCd: 0,
      held: null
    });
  }

  initHands() {
    this.hands = new Array();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.52 });

    for (let i = 0; i < 2; i++) {
      const ctrl = this.renderer.xr.getController(i);
      this.rig.add(ctrl);

      const handGroup = new THREE.Group();
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.032, 0.095), skinMat);
      handGroup.add(palm);

      const side = i === 0 ? 1 : -1;
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.038, 6, 8), skinMat);
      thumb.position.set(side * 0.048, -0.008, 0.015);
      thumb.rotation.set(0.5, 0, -side * 0.55);
      handGroup.add(thumb);

      const fingers = new Array();
      for (let f = 0; f < 4; f++) {
        const pivot = new THREE.Group();
        pivot.position.set((f - 1.5) * 0.019 * side, 0.004, -0.046);
        const fingerMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.048, 6, 8), skinMat);
        fingerMesh.rotation.x = Math.PI / 2;
        fingerMesh.position.z = -0.025;
        pivot.add(fingerMesh);
        handGroup.add(pivot);
        fingers.push(pivot);
      }
      ctrl.add(handGroup);

      const h = { i, ctrl, mesh: handGroup, fingers, prev: new THREE.Vector3(), vel: new THREE.Vector3(), fist: false, grab: null, grabbedNpc: null, cd: 0, gp: null };
      ctrl.addEventListener('connected', (e) => { h.gp = e.data.gamepad; });
      ctrl.addEventListener('selectstart', () => {
        h.fist = true;
        h.fingers.forEach((p) => { p.rotation.x = -2.2; });
      });
      ctrl.addEventListener('selectend', () => {
        h.fist = false;
        h.fingers.forEach((p) => { p.rotation.x = -0.25; });
      });
      ctrl.addEventListener('squeezestart', () => {
        if (h.grab || h.grabbedNpc) return;
        const hp = new THREE.Vector3();
        ctrl.getWorldPosition(hp);

        // 1. Попытка схватить предмет
        for (const p of this.props) {
          if (!p.broken && !p.held && p.mesh.position.distanceTo(hp) < 0.48) {
            h.grab = p;
            p.held = h;
            p.vel.set(0, 0, 0);
            this.pulseHaptic(h, 0.4, 60);
            return;
          }
        }

        // 2. Попытка схватить человека за голову (чтобы ударить об стол/барную стойку!)
        for (const n of this.npcs) {
          if (n.leftClub) continue;
          const nh = new THREE.Vector3();
          n.headAnchor.getWorldPosition(nh);
          if (nh.distanceTo(hp) < 0.36) {
            h.grabbedNpc = n;
            n.grabbedByHand = h;
            n.setMood('scared');
            n.say('Эй, отпусти башку!', true, 2.0);
            this.pulseHaptic(h, 0.65, 90);
            return;
          }
        }
      });
      ctrl.addEventListener('squeezeend', () => {
        if (h.grab) {
          h.grab.vel.copy(h.vel).multiplyScalar(1.55);
          h.grab.held = null;
          h.grab = null;
        }
        if (h.grabbedNpc) {
          h.grabbedNpc.grabbedByHand = null;
          h.grabbedNpc = null;
        }
      });
      this.hands.push(h);
    }
  }

  pulseHaptic(hand, strength = 0.8, durationMs = 110) {
    if (hand && hand.gp && hand.gp.hapticActuators && hand.gp.hapticActuators.length > 0) {
      hand.gp.hapticActuators.at(0).pulse(Math.min(1, strength), durationMs);
    }
  }

  bindUI() {
    const btn = document.getElementById('enter-vr-btn');
    const sync = () => {
      this.settings.goreEnabled = document.getElementById('opt-gore').checked;
      this.settings.chaosMode = document.getElementById('opt-ai-chaos').value;
      this.npcs.forEach((n) => { n.goreEnabled = this.settings.goreEnabled; n.chaosMode = this.settings.chaosMode; });
      this.audio.applySettings({
        musicEnabled: document.getElementById('opt-music-on').checked,
        trackIndex: parseInt(document.getElementById('opt-track').value, 10),
        musicVolume: parseFloat(document.getElementById('opt-music-vol').value),
        voicesEnabled: document.getElementById('opt-voices').checked
      });
    };

    btn.onclick = async () => {
      try {
        if (!navigator.xr) { window.logDebug('Открой в браузере Meta Quest!'); return; }
        sync();
        this.audio.startMusic();
        const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
        await this.renderer.xr.setSession(session);
        document.getElementById('ui-overlay').style.display = 'none';
      } catch (e) { window.logDebug('Ошибка VR: ' + e.message); }
    };
  }

  spawnInitialNpcs() {
    // 1. Влюблённая пара общается в VIP-зоне (если шлёпнуть девушку — парень сразу впряжётся!)
    const boy1 = new ClubNPC(this.scene, this.audio, new THREE.Vector3(6.8, 0, -4.0), { ...this.settings, gender: 'male', activity: 'chat', groupId: 'couple1', spot: new THREE.Vector3(6.8, 0, -4.0) });
    const girl1 = new ClubNPC(this.scene, this.audio, new THREE.Vector3(7.5, 0, -3.5), { ...this.settings, gender: 'female', activity: 'chat', groupId: 'couple1', partner: boy1, spot: new THREE.Vector3(7.5, 0, -3.5) });
    boy1.partner = girl1;
    this.npcs.push(boy1, girl1);

    // 2. Компания из 3 друзей пьют коктейли у барной стойки
    this.npcs.push(new ClubNPC(this.scene, this.audio, new THREE.Vector3(-2.2, 0, -8.6), { ...this.settings, activity: 'drink', groupId: 'barCrew', spot: new THREE.Vector3(-2.2, 0, -8.6) }));
    this.npcs.push(new ClubNPC(this.scene, this.audio, new THREE.Vector3(-1.1, 0, -8.8), { ...this.settings, activity: 'drink', groupId: 'barCrew', spot: new THREE.Vector3(-1.1, 0, -8.8) }));
    this.npcs.push(new ClubNPC(this.scene, this.audio, new THREE.Vector3(0.2, 0, -8.6), { ...this.settings, activity: 'drink', groupId: 'barCrew', spot: new THREE.Vector3(0.2, 0, -8.6) }));

    // 3. Танцующие разными стилями на танцполе и у входа
    this.npcs.push(new ClubNPC(this.scene, this.audio, new THREE.Vector3(-2.5, 0, -1.5), { ...this.settings, activity: 'dance' }));
    this.npcs.push(new ClubNPC(this.scene, this.audio, new THREE.Vector3(2.4, 0, -2.2), { ...this.settings, activity: 'dance' }));
    this.npcs.push(new ClubNPC(this.scene, this.audio, new THREE.Vector3(-6.8, 0, 2.5), { ...this.settings, activity: 'dance' }));
    this.npcs.push(new ClubNPC(this.scene, this.audio, new THREE.Vector3(2.0, 0, 6.5), { ...this.settings, activity: 'dance' }));
    this.npcs.push(new ClubNPC(this.scene, this.audio, new THREE.Vector3(-2.0, 0, 7.5), { ...this.settings, activity: 'dance' }));
  }

  updateMove(dt, el) {
    let mx = 0, mz = 0, tx = 0, recruit = false;
    for (const h of this.hands) {
      if (!h.gp || !h.gp.axes) continue;
      if (h.i === 0 && h.gp.axes.length >= 4) { mx = h.gp.axes.at(2) || 0; mz = h.gp.axes.at(3) || 0; }
      if (h.i === 1 && h.gp.axes.length >= 4) { tx = h.gp.axes.at(2) || 0; }
      if (h.gp.buttons) {
        const b4 = h.gp.buttons.at(4), b5 = h.gp.buttons.at(5);
        if ((b4 && b4.pressed) || (b5 && b5.pressed)) recruit = true;
      }
    }
    if (Math.abs(tx) > 0.2) this.rig.rotation.y -= tx * 1.9 * dt;
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    fwd.y = 0; fwd.normalize();
    const rgt = new THREE.Vector3(-fwd.z, 0, fwd.x);
    if (Math.abs(mx) > 0.15 || Math.abs(mz) > 0.15) {
      this.rig.position.addScaledVector(fwd, -mz * 2.8 * dt);
      this.rig.position.addScaledVector(rgt, mx * 2.8 * dt);
    }

    this.headKick.multiplyScalar(0.84);
    if (this.drunk > 0.02) {
      this.drunk = Math.max(0, this.drunk - dt * 0.012);
      this.rig.position.x += Math.sin(el * 2.1) * this.drunk * 0.6 * dt;
      this.rig.rotation.z = Math.sin(el * 1.7) * this.drunk * 0.14 + this.headKick.z;
      this.rig.rotation.x = this.headKick.x;
      this.camera.fov = 72 + Math.sin(el * 2.5) * this.drunk * 11;
      this.camera.updateProjectionMatrix();
    } else if (!this.knocked) {
      this.rig.rotation.z = this.headKick.z;
      this.rig.rotation.x = this.headKick.x;
    }

    this.rig.position.x = THREE.MathUtils.clamp(this.rig.position.x, -10.3, 10.3);
    this.rig.position.z = THREE.MathUtils.clamp(this.rig.position.z, -12.3, 21.5);

    if (recruit) {
      const hp = new THREE.Vector3();
      this.camera.getWorldPosition(hp);
      for (const n of this.npcs) {
        if (!n.leftClub && !n.isAlly && n.root.position.distanceTo(hp) < 2.3) { n.recruitToGang(); break; }
      }
    }
  }

  loop() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const el = this.clock.elapsedTime;
    this.pLight.intensity = 3.5 + this.audio.bassEnergy * 5.0;
    this.cLight.intensity = 3.5 + (1 - this.audio.bassEnergy) * 4.5;

    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt * 1.8);
      this.redScreen.material.opacity = this.flash * 0.62;
    }
    if (this.dodgeWindow > 0) this.dodgeWindow -= dt;

    const headPos = new THREE.Vector3();
    this.camera.getWorldPosition(headPos);
    const dodgeSpd = this.prevHead && dt > 0 ? headPos.distanceTo(this.prevHead) / dt : 0;
    if (dodgeSpd > 1.35) this.dodgeWindow = 0.85;
    this.prevHead = headPos.clone();

    this.updateMove(dt, el);

    let handsNearHead = 0;
    for (const h of this.hands) {
      const wp = new THREE.Vector3();
      h.ctrl.getWorldPosition(wp);
      if (wp.distanceTo(headPos) < 0.42) handsNearHead++;
    }
    const isPlayerBlocking = handsNearHead >= 2;

    for (const h of this.hands) {
      if (h.cd > 0) h.cd -= dt;
      const wp = new THREE.Vector3(), wq = new THREE.Quaternion();
      h.ctrl.getWorldPosition(wp); h.ctrl.getWorldQuaternion(wq);
      if (dt > 0) h.vel.subVectors(wp, h.prev).divideScalar(dt);
      h.prev.copy(wp);

      // Если держим человека за голову — проверяем удар его головой об стол или барную стойку!
      if (h.grabbedNpc) {
        const nh = new THREE.Vector3();
        h.grabbedNpc.headAnchor.getWorldPosition(nh);
        for (const s of this.surfaces) {
          if (nh.x >= s.minX - 0.25 && nh.x <= s.maxX + 0.25 && nh.z >= s.minZ - 0.25 && nh.z <= s.maxZ + 0.25 && nh.y <= s.topY + 0.25) {
            h.grabbedNpc.slamAgainstTable(nh);
            this.pulseHaptic(h, 1.0, 200);
            h.grabbedNpc = null;
            break;
          }
        }
      }

      if (h.grab && !h.grab.broken) {
        h.grab.mesh.position.copy(wp); h.grab.mesh.quaternion.copy(wq);
        if (h.grab.sipCd > 0) h.grab.sipCd -= dt;
        if (h.grab.sips > 0 && h.grab.sipCd <= 0 && wp.distanceTo(headPos) < 0.26) {
          h.grab.sips--; h.grab.sipCd = 1.5; this.drunk = Math.min(1, this.drunk + 0.3); this.audio.playDrink();
        }
      }

      const spd = h.vel.length();
      if (spd > 1.55 && h.cd <= 0) {
        if (!this.audio.djBroken && wp.distanceTo(this.djDeck.position) < 0.95) {
          this.audio.djBroken = true; this.audio.playGlassShatter(); this.djDeck.material.emissive.setHex(0);
          this.pulseHaptic(h, 1.0, 180); h.cd = 0.5; continue;
        }
        // Теперь можно бить всех, даже тех, кто уже уходит к выходу!
        for (const n of this.npcs) {
          if (n.leftClub) continue;
          const nh = new THREE.Vector3();
          n.headAnchor.getWorldPosition(nh);
          const bodyCenter = n.state === 'knocked'
            ? n.root.position.clone().add(new THREE.Vector3(0, 0.25, 0))
            : n.root.position.clone().add(new THREE.Vector3(0, 1.18, 0));
          const buttCenter = n.root.position.clone().add(new THREE.Vector3(0, 0.85, 0));

          const hitH = wp.distanceTo(nh) < 0.38;
          const hitB = wp.distanceTo(bodyCenter) < 0.42;
          const slap = !h.fist && !h.grab;
          const hitButt = slap && n.state !== 'knocked' && !hitH && wp.distanceTo(buttCenter) < 0.36;

          if (hitH || hitB || hitButt) {
            h.cd = 0.34;
            let punchType = 'jab';
            if (slap) punchType = 'slap';
            else if (h.vel.y > 1.35) punchType = 'uppercut';
            else if (Math.abs(h.vel.x) > Math.abs(h.vel.z) * 1.15) punchType = 'hook';

            const baseDmg = h.grab ? h.grab.dmg : (slap ? 13 : (punchType === 'uppercut' ? 24 : (punchType === 'hook' ? 21 : 17)));
            const counterMult = this.dodgeWindow > 0 ? 1.65 : 1.0;
            const dmg = Math.round(baseDmg * Math.min(2.1, spd * 0.55) * counterMult);

            this.audio.playPunch(punchType, spd * 0.35);
            this.pulseHaptic(h, Math.min(1.0, spd * 0.4), 130);

            if (h.grab && h.grab.fragile && spd > 2.2) {
              h.grab.broken = true; h.grab.mesh.visible = false; this.audio.playGlassShatter(); h.grab = null;
            }
            const localHit = n.headGroup.worldToLocal(wp.clone());
            n.takeHit({
              damage: dmg,
              isHeadshot: hitH,
              isSlap: slap,
              isButtSlap: hitButt,
              punchType,
              attacker: 'player',
              hitLocalPoint: localHit,
              hitDirection: h.vel.clone().normalize(),
              allNpcs: this.npcs
            });
            break;
          }
        }
      }
    }

    for (const p of this.props) {
      if (p.broken || p.held) continue;
      let gy = p.halfH;
      for (const s of this.surfaces) {
        if (p.mesh.position.x >= s.minX && p.mesh.position.x <= s.maxX && p.mesh.position.z >= s.minZ && p.mesh.position.z <= s.maxZ && p.mesh.position.y >= s.topY + p.halfH - 0.05) {
          gy = s.topY + p.halfH; break;
        }
      }
      if (p.mesh.position.y > gy + 0.005 || p.vel.lengthSq() > 0.001) {
        p.vel.y -= 9.8 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.vel.z * 2.5 * dt;
        p.mesh.rotation.z -= p.vel.x * 2.5 * dt;

        if (p.mesh.position.y <= gy) {
          if (p.fragile && Math.abs(p.vel.y) > 3.2) { p.broken = true; p.mesh.visible = false; this.audio.playGlassShatter(); continue; }
          p.mesh.position.y = gy; p.vel.y *= -0.25; p.vel.x *= 0.65; p.vel.z *= 0.65;
          if (p.vel.length() < 0.15) p.vel.set(0, 0, 0);
        }
      }

      if (p.vel.length() > 2.2) {
        for (const n of this.npcs) {
          if (n.leftClub) continue;
          const nh = new THREE.Vector3();
          n.headAnchor.getWorldPosition(nh);
          const bodyCenter = n.root.position.clone().add(new THREE.Vector3(0, n.state === 'knocked' ? 0.25 : 1.1, 0));
          const hitHead = p.mesh.position.distanceTo(nh) < 0.45;
          const hitBody = p.mesh.position.distanceTo(bodyCenter) < 0.5;
          if (hitHead || hitBody) {
            this.audio.playPunch('hook', 0.95);
            n.takeHit({
              damage: p.dmg,
              isHeadshot: hitHead,
              isSlap: false,
              punchType: 'hook',
              attacker: 'player',
              hitDirection: p.vel.clone().normalize(),
              allNpcs: this.npcs
            });
            if (p.fragile) {
              p.broken = true; p.mesh.visible = false; this.audio.playGlassShatter();
            } else {
              p.vel.multiplyScalar(-0.35);
            }
            break;
          }
        }
      }
    }

    const pFloor = headPos.clone(); pFloor.y = 0;
    let inClubCount = 0;
    for (const n of this.npcs) {
      if (!n.leftClub) inClubCount++;
      n.update(dt, pFloor, this.npcs, (dmg, punchType, dir) => {
        if (this.dodgeWindow > 0) return;
        if (isPlayerBlocking) {
          this.hp = Math.max(0, this.hp - Math.round(dmg * 0.25));
          this.audio.playPunch('block', 0.7);
          this.hands.forEach((h) => this.pulseHaptic(h, 0.75, 110));
          return;
        }
        this.hp = Math.max(0, this.hp - dmg);
        this.flash = 1.0;
        this.hands.forEach((h) => this.pulseHaptic(h, 1.0, 180));
        this.headKick.z = (punchType === 'hook' ? 0.28 : 0.14) * (Math.random() < 0.5 ? 1 : -1);
        this.headKick.x = punchType === 'uppercut' ? 0.24 : -0.16;
        if (dir) this.rig.position.addScaledVector(dir, 0.22);
        if (dmg >= 14) this.audio.playEarRing(Math.min(1, dmg / 22));

        if (this.hp <= 0 && !this.knocked) {
          this.knocked = true;
          this.rig.rotation.z = 1.15;
          setTimeout(() => { this.hp = 100; this.knocked = false; this.rig.rotation.z = 0; }, 3800);
        }
      });
    }

    // Новые компании или посетители заходят со стороны улицы
    if (inClubCount < 10) {
      this.spawnTimer += dt;
      if (this.spawnTimer > 4.2) {
        this.spawnTimer = 0;
        const newcomer = new ClubNPC(this.scene, this.audio, new THREE.Vector3((Math.random() - 0.5) * 1.4, 0, 12.2), this.settings);
        newcomer.say('О, какая движуха в клубе!');
        this.npcs.push(newcomer);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}

new ClubBrawlGame();

