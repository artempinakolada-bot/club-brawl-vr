const THREE = window.THREE;
import { ClubAudio } from './audio.js';
import { ClubNPC } from './npc.js';

const ROOM_X = 7.2;
const ROOM_Z = 7.2;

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
    this.settings = { goreEnabled: true, chaosMode: 'high' };

    this.initScene();
    this.buildClub();
    this.spawnProps();
    this.initHands();
    this.bindUI();
    this.spawnNpcs();

    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this.loop());
    window.logDebug('Клуб готов! Жми ENTER VR.');
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070410);
    this.scene.fog = new THREE.FogExp2(0x0b0518, 0.045);

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 50);
    this.rig = new THREE.Group();
    this.rig.position.set(0, 0, 3.8);
    this.rig.add(this.camera);
    this.scene.add(this.rig);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.xr.enabled = true;
    document.body.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0x4a2c7a, 1.3));
    this.pLight = new THREE.PointLight(0xff2a85, 4.5, 16);
    this.pLight.position.set(-4, 3.6, -2);
    this.scene.add(this.pLight);

    this.cLight = new THREE.PointLight(0x00f0ff, 4.5, 16);
    this.cLight.position.set(4, 3.6, 2);
    this.scene.add(this.cLight);
  }
    buildClub() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM_X * 2, ROOM_Z * 2),
      new THREE.MeshStandardMaterial({ color: 0x13111c, roughness: 0.35 })
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    const wallM = new THREE.MeshStandardMaterial({ color: 0x181326, roughness: 0.85 });
    const wall = (x, z, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_X * 2, 4.2), wallM);
      m.position.set(x, 2.1, z);
      m.rotation.y = ry;
      this.scene.add(m);
    };
    wall(0, -ROOM_Z, 0);
    wall(0, ROOM_Z, Math.PI);
    wall(-ROOM_X, 0, Math.PI / 2);
    wall(ROOM_X, 0, -Math.PI / 2);

    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM_X * 2, ROOM_Z * 2),
      new THREE.MeshStandardMaterial({ color: 0x090710 })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 4.2;
    this.scene.add(ceil);

    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 2.3, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x2b2d38 })
    );
    door.position.set(0, 1.15, ROOM_Z - 0.06);
    this.scene.add(door);

    this.addBox(4.8, 1.12, 0.95, 0, 0.56, -5.8, 0x2a1810);
    this.addBox(2.2, 1.05, 0.9, -4.8, 0.525, -5.5, 0x111827);

    this.djDeck = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.12, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x006688 })
    );
    this.djDeck.position.set(-4.8, 1.11, -5.5);
    this.scene.add(this.djDeck);

    this.addBox(1.1, 0.85, 1.1, -4.8, 0.425, 1.5, 0x261c33);
    this.addBox(1.1, 0.85, 1.1, 4.8, 0.425, 1.5, 0x261c33);
  }

  addBox(w, h, d, x, y, z, col) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col }));
    m.position.set(x, y, z);
    this.scene.add(m);
    this.surfaces.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, topY: y + h / 2 });
  }

  spawnProps() {
    this.makeProp('bottle', -1.4, 1.26, -5.7, 0x15803d);
    this.makeProp('bottle', -0.5, 1.26, -5.8, 0xb45309);
    this.makeProp('bottle', 0.6, 1.26, -5.7, 0x15803d);
    this.makeProp('bottle', 1.5, 1.26, -5.8, 0xb45309);
    this.makeProp('bottle', -4.7, 0.99, 1.4, 0x15803d);
    this.makeProp('bottle', 4.7, 0.99, 1.5, 0xb45309);

    this.makeProp('glass', -1.0, 1.18, -5.6, 0xbae6fd);
    this.makeProp('glass', 0.1, 1.18, -5.6, 0xbae6fd);
    this.makeProp('glass', 1.1, 1.18, -5.6, 0xbae6fd);

    this.makeProp('chair', -1.6, 0.28, -4.6, 0x3f2e3e);
    this.makeProp('chair', 0.0, 0.28, -4.6, 0x3f2e3e);
    this.makeProp('chair', 1.6, 0.28, -4.6, 0x3f2e3e);
    this.makeProp('chair', -3.8, 0.28, 1.5, 0x3f2e3e);
    this.makeProp('chair', 3.8, 0.28, 1.5, 0x3f2e3e);
  }

  makeProp(type, x, y, z, col) {
    const isChair = type === 'chair';
    const mesh = isChair
      ? new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.56, 12), new THREE.MeshStandardMaterial({ color: col }))
      : new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, type === 'bottle' ? 0.27 : 0.12, 10), new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: 0.85 }));
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.props.push({
      type, mesh,
      halfH: isChair ? 0.28 : (type === 'bottle' ? 0.135 : 0.06),
      dmg: isChair ? 38 : 26,
      fragile: !isChair,
      broken: false,
      vel: new THREE.Vector3(),
      sips: isChair ? 0 : 3,
      sipCd: 0,
      held: null
    });
  }

  initHands() {
    this.hands = new Array();
    for (let i = 0; i < 2; i++) {
      const ctrl = this.renderer.xr.getController(i);
      this.rig.add(ctrl);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.055, 0.13), new THREE.MeshStandardMaterial({ color: 0xf1c29b }));
      ctrl.add(mesh);

      const h = { i, ctrl, mesh, prev: new THREE.Vector3(), vel: new THREE.Vector3(), fist: false, grab: null, cd: 0, gp: null };
      ctrl.addEventListener('connected', (e) => { h.gp = e.data.gamepad; });
      ctrl.addEventListener('selectstart', () => { h.fist = true; mesh.scale.set(0.95, 1.35, 0.72); });
      ctrl.addEventListener('selectend', () => { h.fist = false; mesh.scale.set(1, 1, 1); });
      ctrl.addEventListener('squeezestart', () => {
        if (h.grab) return;
        const hp = new THREE.Vector3();
        ctrl.getWorldPosition(hp);
        for (const p of this.props) {
          if (!p.broken && !p.held && p.mesh.position.distanceTo(hp) < 0.45) {
            h.grab = p;
            p.held = h;
            p.vel.set(0, 0, 0);
            break;
          }
        }
      });
      ctrl.addEventListener('squeezeend', () => {
        if (!h.grab) return;
        h.grab.vel.copy(h.vel).multiplyScalar(1.4);
        h.grab.held = null;
        h.grab = null;
      });
      this.hands.push(h);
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

  spawnNpcs() {
    this.npcs.push(new ClubNPC(this.scene, this.audio, new THREE.Vector3(-2.1, 0, 0.2), this.settings));
    this.npcs.push(new ClubNPC(this.scene, this.audio, new THREE.Vector3(1.9, 0, -0.4), this.settings));
    this.npcs.push(new ClubNPC(this.scene, this.audio, new THREE.Vector3(-0.3, 0, -2.3), this.settings));
    this.npcs.push(new ClubNPC(this.scene, this.audio, new THREE.Vector3(2.8, 0, 1.8), this.settings));
    this.npcs.push(new ClubNPC(this.scene, this.audio, new THREE.Vector3(-3.2, 0, -2.6), this.settings));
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
      this.rig.position.addScaledVector(fwd, -mz * 2.5 * dt);
      this.rig.position.addScaledVector(rgt, mx * 2.5 * dt);
    }
    if (this.drunk > 0.02) {
      this.drunk = Math.max(0, this.drunk - dt * 0.012);
      this.rig.position.x += Math.sin(el * 2.1) * this.drunk * 0.6 * dt;
      this.rig.rotation.z = Math.sin(el * 1.7) * this.drunk * 0.14;
      this.camera.fov = 72 + Math.sin(el * 2.5) * this.drunk * 11;
      this.camera.updateProjectionMatrix();
    } else { this.rig.rotation.z *= 0.9; }
    this.rig.position.x = THREE.MathUtils.clamp(this.rig.position.x, -6.6, 6.6);
    this.rig.position.z = THREE.MathUtils.clamp(this.rig.position.z, -6.6, 6.6);

    if (recruit) {
      const hp = new THREE.Vector3();
      this.camera.getWorldPosition(hp);
      for (const n of this.npcs) {
        if (!n.isAlly && n.root.position.distanceTo(hp) < 2.2) { n.recruitToGang(); break; }
      }
    }
  }

  loop() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const el = this.clock.elapsedTime;
    this.pLight.intensity = 3 + this.audio.bassEnergy * 4.5;
    this.cLight.intensity = 3 + (1 - this.audio.bassEnergy) * 4;

    const headPos = new THREE.Vector3();
    this.camera.getWorldPosition(headPos);
    const dodge = this.prevHead && dt > 0 ? headPos.distanceTo(this.prevHead) / dt : 0;
    this.prevHead = headPos.clone();

    this.updateMove(dt, el);

    for (const h of this.hands) {
      if (h.cd > 0) h.cd -= dt;
      const wp = new THREE.Vector3(), wq = new THREE.Quaternion();
      h.ctrl.getWorldPosition(wp); h.ctrl.getWorldQuaternion(wq);
      if (dt > 0) h.vel.subVectors(wp, h.prev).divideScalar(dt);
      h.prev.copy(wp);

      if (h.grab && !h.grab.broken) {
        h.grab.mesh.position.copy(wp); h.grab.mesh.quaternion.copy(wq);
        if (h.grab.sipCd > 0) h.grab.sipCd -= dt;
        if (h.grab.sips > 0 && h.grab.sipCd <= 0 && wp.distanceTo(headPos) < 0.26) {
          h.grab.sips--; h.grab.sipCd = 1.5; this.drunk = Math.min(1, this.drunk + 0.3); this.audio.playDrink();
        }
      }

      const spd = h.vel.length();
      if (spd > 1.7 && h.cd <= 0) {
        if (!this.audio.djBroken && wp.distanceTo(this.djDeck.position) < 0.85) {
          this.audio.djBroken = true; this.audio.playGlassShatter(); this.djDeck.material.emissive.setHex(0); h.cd = 0.5; continue;
        }
        for (const n of this.npcs) {
          if (n.state === 'knocked') continue;
          const nh = new THREE.Vector3(); n.headGroup.getWorldPosition(nh);
          const hitH = wp.distanceTo(nh) < 0.35;
          const hitB = wp.distanceTo(n.root.position.clone().add(new THREE.Vector3(0, 1.15, 0))) < 0.42;
          if (hitH || hitB) {
            h.cd = 0.35;
            const slap = !h.fist && !h.grab;
            const dmg = Math.round((h.grab ? h.grab.dmg : (slap ? 14 : 20)) * Math.min(2, spd * 0.55));
            this.audio.playPunch(slap, spd * 0.3);
            if (h.grab && h.grab.fragile && spd > 2.4) {
              h.grab.broken = true; h.grab.mesh.visible = false; this.audio.playGlassShatter(); h.grab = null;
            }
            n.takeHit({ damage: dmg, isHeadshot: hitH, isSlap: slap, attacker: 'player', hitDirection: h.vel.clone().normalize() });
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
        if (p.mesh.position.y <= gy) {
          if (p.fragile && Math.abs(p.vel.y) > 3.5) { p.broken = true; p.mesh.visible = false; this.audio.playGlassShatter(); continue; }
          p.mesh.position.y = gy; p.vel.y *= -0.25; p.vel.x *= 0.65; p.vel.z *= 0.65;
          if (p.vel.length() < 0.15) p.vel.set(0, 0, 0);
        }
      }
    }

    const pFloor = headPos.clone(); pFloor.y = 0;
    for (const n of this.npcs) {
      n.update(dt, pFloor, this.npcs, { x: ROOM_X - 0.6, z: ROOM_Z - 0.6 }, (dmg) => {
        if (dodge > 1.35) return;
        this.hp = Math.max(0, this.hp - dmg);
        if (this.hp <= 0) { this.hp = 100; this.rig.rotation.z = 1.1; setTimeout(() => { this.rig.rotation.z = 0; }, 3500); }
      });
    }

    this.renderer.render(this.scene, this.camera);
  }
}

new ClubBrawlGame();
