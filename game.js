// game.js — Главный игровой цикл, ночной клуб, встроенная физика, VR-руки и опьянение
import * as THREE from 'three';
import { ClubAudio } from './audio.js';
import { ClubNPC } from './npc.js';

const ROOM_HALF_X = 7.2;
const ROOM_HALF_Z = 7.2;

class ClubBrawlGame {
  constructor() {
    this.audio = new ClubAudio();
    this.npcs = [];
    this.props = [];
    this.shards = [];
    this.surfaces = []; // Поверхности (барная стойка, столы), на которых стоят бутылки
    this.drunkFactor = 0;
    this.playerHp = 100;
    this.damageFlash = 0;
    this.playerKnocked = false;
    this.settings = { goreEnabled: true, chaosMode: 'high' };

    this.initScene();
    this.buildClubInterior();
    this.spawnProps();
    this.initVRControllers();
    this.bindUI();
    this.spawnInitialNpcs();

    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this.animate());
    window.logDebug('Клуб загружен! Нажми ENTER VR.');
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070410);
    this.scene.fog = new THREE.FogExp2(0x0b0518, 0.045);

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 50);
    this.playerRig = new THREE.Group();
    this.playerRig.position.set(0, 0, 3.8);
    this.playerRig.add(this.camera);
    this.scene.add(this.playerRig);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.xr.enabled = true;
    document.body.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0x4a2c7a, 1.25));

    this.neonPink = new THREE.PointLight(0xff2a85, 4.5, 16);
    this.neonPink.position.set(-4, 3.6, -2);
    this.scene.add(this.neonPink);

    this.neonCyan = new THREE.PointLight(0x00f0ff, 4.5, 16);
    this.neonCyan.position.set(4, 3.6, 2);
    this.scene.add(this.neonCyan);

    this.barLight = new THREE.PointLight(0xffaa33, 3.2, 10);
    this.barLight.position.set(0, 2.7, -5.8);
    this.scene.add(this.barLight);

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  buildClubInterior() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM_HALF_X * 2, ROOM_HALF_Z * 2),
      new THREE.MeshStandardMaterial({ color: 0x13111c, roughness: 0.35, metalness: 0.2 })
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    const danceFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshStandardMaterial({ color: 0x1d1135, emissive: 0x240b4c, emissiveIntensity: 0.6, roughness: 0.2 })
    );
    danceFloor.rotation.x = -Math.PI / 2;
    danceFloor.position.y = 0.005;
    this.scene.add(danceFloor);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x181326, roughness: 0.85 });
    const wallH = 4.2;
    const makeWall = (w, h, x, y, z, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      this.scene.add(m);
    };
    makeWall(ROOM_HALF_X * 2, wallH, 0, wallH / 2, -ROOM_HALF_Z, 0);
    makeWall(ROOM_HALF_X * 2, wallH, 0, wallH / 2, ROOM_HALF_Z, Math.PI);
    makeWall(ROOM_HALF_Z * 2, wallH, -ROOM_HALF_X, wallH / 2, 0, Math.PI / 2);
    makeWall(ROOM_HALF_Z * 2, wallH, ROOM_HALF_X, wallH / 2, 0, -Math.PI / 2);

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM_HALF_X * 2, ROOM_HALF_Z * 2),
      new THREE.MeshStandardMaterial({ color: 0x090710 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = wallH;
    this.scene.add(ceiling);

    // Запертая дверь выхода
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 2.3, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x2b2d38, metalness: 0.6, roughness: 0.4 })
    );
    door.position.set(0, 1.15, ROOM_HALF_Z - 0.06);
    this.scene.add(door);

    const exitSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.22, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xff1e42 })
    );
    exitSign.position.set(0, 2.55, ROOM_HALF_Z - 0.08);
    this.scene.add(exitSign);

    // Барная стойка и столики
    this.addStaticBox(4.8, 1.12, 0.95, 0, 0.56, -5.8, 0x2a1810);
    this.addStaticBox(2.2, 1.05, 0.9, -4.8, 0.525, -5.5, 0x111827);

    const djDeck = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.12, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x006688, emissiveIntensity: 0.7 })
    );
    djDeck.position.set(-4.8, 1.11, -5.5);
    this.scene.add(djDeck);
    this.djDeckMesh = djDeck;

    this.addStaticBox(1.1, 0.85, 1.1, -4.8, 0.425, 1.5, 0x261c33);
    this.addStaticBox(1.1, 0.85, 1.1, 4.8, 0.425, 1.5, 0x261c33);
    this.addStaticBox(1.1, 0.85, 1.1, 4.8, 0.425, -2.2, 0x261c33);
  }

  addStaticBox(w, h, d, x, y, z, color) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.5 })
    );
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.surfaces.push({
      minX: x - w / 2, maxX: x + w / 2,
      minZ: z - d / 2, maxZ: z + d / 2,
      topY: y + h / 2
    });
  }
    spawnProps() {
    const bottleSpots = [
      [-1.4, 1.26, -5.7], [-0.5, 1.26, -5.8], [0.6, 1.26, -5.7], [1.5, 1.26, -5.8],
      [-4.7, 0.99, 1.4], [4.7, 0.99, 1.5], [4.8, 0.99, -2.1]
    ];
    bottleSpots.forEach(([x, y, z], i) => {
      this.createProp('bottle', new THREE.Vector3(x, y, z), i % 2 === 0 ? 0x15803d : 0xb45309);
    });

    const glassSpots = [
      [-1.0, 1.18, -5.6], [0.1, 1.18, -5.6], [1.1, 1.18, -5.6],
      [-4.9, 0.91, 1.6], [4.9, 0.91, 1.3]
    ];
    glassSpots.forEach(([x, y, z]) => {
      this.createProp('glass', new THREE.Vector3(x, y, z), 0xbae6fd);
    });

    const chairSpots = [
      [-1.6, 0.31, -4.6], [0.0, 0.31, -4.6], [1.6, 0.31, -4.6],
      [-3.8, 0.31, 1.5], [3.8, 0.31, 1.5]
    ];
    chairSpots.forEach(([x, y, z]) => {
      this.createProp('chair', new THREE.Vector3(x, y, z), 0x3f2e3e);
    });
  }

  createProp(type, pos, color) {
    let mesh, halfH, damage, fragile;

    if (type === 'bottle') {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.044, 0.27, 12),
        new THREE.MeshStandardMaterial({ color, roughness: 0.15, transparent: true, opacity: 0.88 })
      );
      halfH = 0.135;
      damage = 28;
      fragile = true;
    } else if (type === 'glass') {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.032, 0.12, 12),
        new THREE.MeshStandardMaterial({ color, roughness: 0.1, transparent: true, opacity: 0.65 })
      );
      halfH = 0.06;
      damage = 18;
      fragile = true;
    } else {
      mesh = new THREE.Group();
      const seat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.06, 14),
        new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
      );
      seat.position.y = 0.28;
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.16, 0.56, 10),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 })
      );
      mesh.add(seat, leg);
      halfH = 0.31;
      damage = 38;
      fragile = false;
    }

    mesh.position.copy(pos);
    this.scene.add(mesh);

    this.props.push({
      type,
      mesh,
      halfH,
      damage,
      fragile,
      broken: false,
      velocity: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      sipsLeft: (type === 'bottle' ? 4 : (type === 'glass' ? 2 : 0)),
      drinkCooldown: 0,
      heldBy: null
    });
  }

  shatterProp(prop) {
    if (prop.broken) return;
    prop.broken = true;
    prop.mesh.visible = false;
    this.audio.playGlassShatter();

    const shardMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Mesh(new THREE.TetrahedronGeometry(0.025), shardMat);
      s.position.copy(prop.mesh.position);
      this.scene.add(s);
      this.shards.push({
        mesh: s,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4, 1.5 + Math.random() * 2.5, (Math.random() - 0.5) * 4),
        life: 1.4
      });
    }
  }

  initVRControllers() {
    this.hands = [];
    for (let i = 0; i < 2; i++) {
      const controller = this.renderer.xr.getController(i);
      this.playerRig.add(controller);

      const handMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.055, 0.13),
        new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.55 })
      );
      controller.add(handMesh);

      const handState = {
        index: i,
        controller,
        mesh: handMesh,
        prevWorldPos: new THREE.Vector3(),
        velocity: new THREE.Vector3(),
        isFist: false,
        grabbedProp: null,
        hitCooldown: 0,
        gamepad: null
      };

      controller.addEventListener('connected', (e) => { handState.gamepad = e.data.gamepad; });
      controller.addEventListener('selectstart', () => {
        handState.isFist = true;
        handMesh.scale.set(0.95, 1.35, 0.72);
      });
      controller.addEventListener('selectend', () => {
        handState.isFist = false;
        handMesh.scale.set(1, 1, 1);
      });
      controller.addEventListener('squeezestart', () => this.tryGrab(handState));
      controller.addEventListener('squeezeend', () => this.releaseGrab(handState));

      this.hands.push(handState);
    }
  }

  tryGrab(hand) {
    if (hand.grabbedProp) return;
    const handPos = new THREE.Vector3();
    hand.controller.getWorldPosition(handPos);

    let closest = null;
    let bestDist = 0.45;
    for (const p of this.props) {
      if (p.broken || p.heldBy) continue;
      const d = p.mesh.position.distanceTo(handPos);
      if (d < bestDist) {
        bestDist = d;
        closest = p;
      }
    }
    if (closest) {
      hand.grabbedProp = closest;
      closest.heldBy = hand;
      closest.velocity.set(0, 0, 0);
    }
  }

  releaseGrab(hand) {
    const p = hand.grabbedProp;
    if (!p) return;
    p.heldBy = null;
    hand.grabbedProp = null;
    if (!p.broken) {
      p.velocity.copy(hand.velocity).multiplyScalar(1.4);
      p.angVel.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    }
  }
  bindUI() {
    const btn = document.getElementById('enter-vr-btn');
    const musicOn = document.getElementById('opt-music-on');
    const trackSel = document.getElementById('opt-track');
    const musicVol = document.getElementById('opt-music-vol');
    const voicesOn = document.getElementById('opt-voices');
    const goreOn = document.getElementById('opt-gore');
    const aiChaos = document.getElementById('opt-ai-chaos');

    const syncSettings = () => {
      this.settings.goreEnabled = goreOn.checked;
      this.settings.chaosMode = aiChaos.value;
      this.npcs.forEach((n) => {
        n.goreEnabled = this.settings.goreEnabled;
        n.chaosMode = this.settings.chaosMode;
      });
      this.audio.applySettings({
        musicEnabled: musicOn.checked,
        trackIndex: parseInt(trackSel.value, 10),
        musicVolume: parseFloat(musicVol.value),
        voicesEnabled: voicesOn.checked
      });
    };

    [musicOn, trackSel, musicVol, voicesOn, goreOn, aiChaos].forEach((el) => {
      el.addEventListener('change', syncSettings);
      el.addEventListener('input', syncSettings);
    });

    btn.onclick = async () => {
      try {
        if (!navigator.xr) {
          window.logDebug('Открой ссылку в браузере шлема Meta Quest!');
          return;
        }
        syncSettings();
        this.audio.startMusic();
        const session = await navigator.xr.requestSession('immersive-vr', {
          optionalFeatures: ['local-floor', 'bounded-floor']
        });
        await this.renderer.xr.setSession(session);
        document.getElementById('ui-overlay').style.display = 'none';
      } catch (err) {
        window.logDebug('Ошибка входа в VR: ' + err.message);
      }
    };
  }

  spawnInitialNpcs() {
    const spots = [
      new THREE.Vector3(-2.1, 0, 0.2),
      new THREE.Vector3(1.9, 0, -0.4),
      new THREE.Vector3(-0.3, 0, -2.3),
      new THREE.Vector3(2.8, 0, 1.8),
      new THREE.Vector3(-3.2, 0, -2.6),
      new THREE.Vector3(0.4, 0, -4.3)
    ];
    spots.forEach((pos) => {
      this.npcs.push(new ClubNPC(this.scene, this.audio, pos, this.settings));
    });
  }

  updateLocomotionAndAlcohol(dt, elapsed) {
    let moveX = 0, moveZ = 0, turnX = 0;
    let recruitPressed = false;

    for (const h of this.hands) {
      const gp = h.gamepad;
      if (!gp || !gp.axes) continue;
      if (h.index === 0 && gp.axes.length >= 4) {
        moveX = gp.axes[2];
        moveZ = gp.axes[3];
      } else if (h.index === 1 && gp.axes.length >= 4) {
        turnX = gp.axes[2];
      }
      if ((gp.buttons[4] && gp.buttons[4].pressed) || (gp.buttons[5] && gp.buttons[5].pressed)) {
        recruitPressed = true;
      }
    }

    if (Math.abs(turnX) > 0.2) {
      this.playerRig.rotation.y -= turnX * 1.9 * dt;
    }

    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3(-forward.z, 0, forward.x);

    const speed = 2.6 * (1 - this.drunkFactor * 0.25);
    if (Math.abs(moveX) > 0.15 || Math.abs(moveZ) > 0.15) {
      this.playerRig.position.addScaledVector(forward, -moveZ * speed * dt);
      this.playerRig.position.addScaledVector(right, moveX * speed * dt);
    }

    if (this.drunkFactor > 0.02) {
      this.drunkFactor = Math.max(0, this.drunkFactor - dt * 0.012);
      const wobble = this.drunkFactor;
      this.playerRig.position.x += Math.sin(elapsed * 2.1) * wobble * 0.65 * dt;
      this.playerRig.rotation.z = Math.sin(elapsed * 1.7) * wobble * 0.14;
      this.playerRig.rotation.x = Math.cos(elapsed * 1.3) * wobble * 0.08;
      this.camera.fov = 72 + Math.sin(elapsed * 2.5) * wobble * 11;
      this.camera.updateProjectionMatrix();
    } else {
      this.playerRig.rotation.z *= 0.9;
      this.playerRig.rotation.x *= 0.9;
    }

    this.playerRig.position.x = THREE.MathUtils.clamp(this.playerRig.position.x, -ROOM_HALF_X + 0.55, ROOM_HALF_X - 0.55);
    this.playerRig.position.z = THREE.MathUtils.clamp(this.playerRig.position.z, -ROOM_HALF_Z + 0.55, ROOM_HALF_Z - 0.55);

    if (recruitPressed) {
      const headPos = new THREE.Vector3();
      this.camera.getWorldPosition(headPos);
      for (const npc of this.npcs) {
        if (!npc.isAlly && npc.root.position.distanceTo(headPos) < 2.1) {
          npc.recruitToGang();
          break;
        }
      }
    }
  }

  updateHandsAndCombat(dt) {
    const headPos = new THREE.Vector3();
    this.camera.getWorldPosition(headPos);

    for (const hand of this.hands) {
      if (hand.hitCooldown > 0) hand.hitCooldown -= dt;

      const worldPos = new THREE.Vector3();
      const worldQuat = new THREE.Quaternion();
      hand.controller.getWorldPosition(worldPos);
      hand.controller.getWorldQuaternion(worldQuat);

      if (dt > 0) {
        hand.velocity.subVectors(worldPos, hand.prevWorldPos).divideScalar(dt);
      }
      hand.prevWorldPos.copy(worldPos);

      const item = hand.grabbedProp;
      if (item && !item.broken) {
        item.mesh.position.copy(worldPos);
        item.mesh.quaternion.copy(worldQuat);

        if (item.drinkCooldown > 0) item.drinkCooldown -= dt;
        if (item.sipsLeft > 0 && item.drinkCooldown <= 0 && worldPos.distanceTo(headPos) < 0.26) {
          item.sipsLeft -= 1;
          item.drinkCooldown = 1.6;
          this.drunkFactor = Math.min(1.0, this.drunkFactor + 0.28);
          this.audio.playDrink();
        }
      }

      const speed = hand.velocity.length();
      if (speed > 1.7 && hand.hitCooldown <= 0) {
        if (!this.audio.djBroken && worldPos.distanceTo(this.djDeckMesh.position) < 0.85) {
          this.audio.djBroken = true;
          this.audio.applySettings({ musicEnabled: false });
          this.audio.playGlassShatter();
          this.djDeckMesh.material.emissive.setHex(0x000000);
          hand.hitCooldown = 0.5;
          continue;
        }

        for (const npc of this.npcs) {
          if (npc.state === 'knocked') continue;
          const npcHeadWorld = new THREE.Vector3();
          npc.headGroup.getWorldPosition(npcHeadWorld);
          const npcChestWorld = npc.root.position.clone().add(new THREE.Vector3(0, 1.15, 0));

          const hitHead = worldPos.distanceTo(npcHeadWorld) < 0.34;
          const hitBody = worldPos.distanceTo(npcChestWorld) < 0.42;

          if (hitHead || hitBody) {
            hand.hitCooldown = 0.35;
            const isSlap = !hand.isFist && !item;
            const baseDmg = item ? item.damage : (isSlap ? 14 : 20);
            const totalDmg = Math.round(baseDmg * Math.min(2.0, speed * 0.55));

            this.audio.playPunch(isSlap, speed * 0.3);

            if (item && item.fragile && speed > 2.4) {
              this.shatterProp(item);
              hand.grabbedProp = null;
            }

            const localHit = npc.headGroup.worldToLocal(worldPos.clone());
            npc.takeHit({
              damage: totalDmg,
              isHeadshot: hitHead,
              isSlap,
              attacker: 'player',
              hitLocalPoint: localHit,
              hitDirection: hand.velocity.clone().normalize()
            });
            break;
          }
        }
      }
    }
  }

  updatePhysicsAndProps(dt) {
    for (const p of this.props) {
      if (p.broken || p.heldBy) continue;

      // Проверяем, стоит ли предмет на поверхности (бар или стол)
      let groundY = p.halfH;
      for (const s of this.surfaces) {
        if (p.mesh.position.x >= s.minX && p.mesh.position.x <= s.maxX &&
            p.mesh.position.z >= s.minZ && p.mesh.position.z <= s.maxZ &&
            p.mesh.position.y >= s.topY + p.halfH - 0.05) {
          groundY = s.topY + p.halfH;
          break;
        }
      }

      if (p.mesh.position.y > groundY + 0.005 || p.velocity.lengthSq() > 0.001) {
        p.velocity.y -= 9.82 * dt;
        p.mesh.position.addScaledVector(p.velocity, dt);
        p.mesh.rotation.x += p.angVel.x * dt;
        p.mesh.rotation.y += p.angVel.y * dt;
        p.mesh.rotation.z += p.angVel.z * dt;

        // Столкновение с полом / столешницей
        if (p.mesh.position.y <= groundY) {
          const impactSpeed = Math.abs(p.velocity.y);
          p.mesh.position.y = groundY;
          if (p.fragile && impactSpeed > 3.6) {
            this.shatterProp(p);
            continue;
          }
          p.velocity.y = -p.velocity.y * 0.25;
          p.velocity.x *= 0.65;
          p.velocity.z *= 0.65;
          p.angVel.multiplyScalar(0.5);
          if (p.velocity.length() < 0.15) {
            p.velocity.set(0, 0, 0);
            p.angVel.set(0, 0, 0);
          }
        }

        // Отскок от стен клуба
        if (Math.abs(p.mesh.position.x) > ROOM_HALF_X - 0.15) {
          p.mesh.position.x = Math.sign(p.mesh.position.x) * (ROOM_HALF_X - 0.15);
          p.velocity.x = -p.velocity.x * 0.5;
        }
        if (Math.abs(p.mesh.position.z) > ROOM_HALF_Z - 0.15) {
          p.mesh.position.z = Math.sign(p.mesh.position.z) * (ROOM_HALF_Z - 0.15);
          p.velocity.z = -p.velocity.z * 0.5;
        }
      }

      // Попадание летящего предмета в NPC
      const velLen = p.velocity.length();
      if (velLen > 2.8) {
        for (const npc of this.npcs) {
          if (npc.state === 'knocked') continue;
          const headPos = new THREE.Vector3();
          npc.headGroup.getWorldPosition(headPos);
          if (p.mesh.position.distanceTo(headPos) < 0.4) {
            npc.takeHit({
              damage: p.damage,
              isHeadshot: true,
              isSlap: false,
              attacker: 'player',
              hitDirection: p.velocity.clone().normalize()
            });
            if (p.fragile) this.shatterProp(p);
            else p.velocity.multiplyScalar(-0.3);
            break;
          }
        }
      }
    }

    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.life -= dt;
      s.vel.y -= 9.8 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.shards.splice(i, 1);
      }
    }
  }

  animate() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    const beat = this.audio.bassEnergy;
    this.neonPink.intensity = 3.0 + beat * 4.5;
    this.neonCyan.intensity = 3.0 + (1 - beat) * 4.0;

    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
      if (this.damageScreenMesh) this.damageScreenMesh.material.opacity = this.damageFlash * 0.55;
    }

    this.updateLocomotionAndAlcohol(dt, elapsed);
    this.updateHandsAndCombat(dt);
    this.updatePhysicsAndProps(dt);
    this.updatePlayerDodgeAndHealth(dt);
    const playerPos = new THREE.Vector3();
    this.camera.getWorldPosition(playerPos);
    playerPos.y = 0;

    let activeCount = 0;
    for (const npc of this.npcs) {
      if (npc.state !== 'knocked') activeCount++;
      npc.update(dt, playerPos, this.npcs, { x: ROOM_HALF_X - 0.6, z: ROOM_HALF_Z - 0.6 }, (dmg) => {
        this.onPlayerDamaged(dmg);
      });
    }

    if (activeCount <= 1 && this.npcs.length < 12) {
      const spawnPos = new THREE.Vector3((Math.random() - 0.5) * 4, 0, ROOM_HALF_Z - 1.2);
      const newcomer = new ClubNPC(this.scene, this.audio, spawnPos, this.settings);
      newcomer.say('Чё тут за кипиш?!');
      this.npcs.push(newcomer);
    }

    this.renderer.render(this.scene, this.camera);
  }

  onPlayerDamaged(dmg) {
    if (this.headDodgeSpeed > 1.35) return;
    this.playerHp = Math.max(0, this.playerHp - dmg);
    this.damageFlash = 1.0;

    if (!this.damageScreenMesh) {
      this.damageScreenMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xaa0000, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false })
      );
      this.camera.add(this.damageScreenMesh);
    }

    if (this.playerHp <= 0 && !this.playerKnocked) {
      this.playerKnocked = true;
      this.playerRig.rotation.z = 1.15;
      setTimeout(() => {
        this.playerHp = 100;
        this.playerKnocked = false;
        this.playerRig.rotation.z = 0;
      }, 4000);
    }
  }

  updatePlayerDodgeAndHealth(dt) {
    const currentHead = new THREE.Vector3();
    this.camera.getWorldPosition(currentHead);
    if (this.prevHeadPos && dt > 0) {
      this.headDodgeSpeed = currentHead.distanceTo(this.prevHeadPos) / dt;
    } else {
      this.headDodgeSpeed = 0;
    }
    this.prevHeadPos = currentHead;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new ClubBrawlGame();
});
