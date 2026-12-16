// game.js — Главный игровой цикл, ночной клуб, физика предметов, VR-руки и опьянение
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { ClubAudio } from './audio.js';
import { ClubNPC } from './npc.js';

const ROOM_HALF_X = 7.2;
const ROOM_HALF_Z = 7.2;

class ClubBrawlGame {
  constructor() {
    this.audio = new ClubAudio();
    this.npcs = [];
    this.props = []; // Физические объекты: бутылки, стаканы, стулья
    this.shards = []; // Осколки разбитого стекла
    this.drunkFactor = 0; // Уровень опьянения (0..1)
    this.playerHp = 100;
    this.settings = {
      goreEnabled: true,
      chaosMode: 'high'
    };

    this.initScene();
    this.initPhysics();
    this.buildClubInterior();
    this.spawnProps();
    this.initVRControllers();
    this.bindUI();
    this.spawnInitialNpcs();

    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this.animate());
    window.logDebug('Игровой мир клуба инициализирован.');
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

    // Освещение клуба
    const ambient = new THREE.AmbientLight(0x4a2c7a, 1.15);
    this.scene.add(ambient);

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

  initPhysics() {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -9.82, 0)
    });

    // Пол
    const floorBody = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
    floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(floorBody);

    // Невидимые стены по периметру зала (из помещения выйти нельзя)
    const wallConfigs = [
      { pos: [0, 2, -ROOM_HALF_Z], rot: [0, 0, 0] },
      { pos: [0, 2, ROOM_HALF_Z], rot: [0, Math.PI, 0] },
      { pos: [-ROOM_HALF_X, 2, 0], rot: [0, Math.PI / 2, 0] },
      { pos: [ROOM_HALF_X, 2, 0], rot: [0, -Math.PI / 2, 0] }
    ];
    wallConfigs.forEach((w) => {
      const b = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
      b.position.set(...w.pos);
      b.quaternion.setFromEuler(...w.rot);
      this.world.addBody(b);
    });
  }

  buildClubInterior() {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x13111c, roughness: 0.35, metalness: 0.2 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HALF_X * 2, ROOM_HALF_Z * 2), floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    // Танцпол с подсветкой по центру
    const danceFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshStandardMaterial({ color: 0x1d1135, emissive: 0x240b4c, emissiveIntensity: 0.6, roughness: 0.2 })
    );
    danceFloor.rotation.x = -Math.PI / 2;
    danceFloor.position.y = 0.005;
    this.scene.add(danceFloor);

    // Стены и потолок закрытого клуба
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

    // Запертая дверь выхода с красной табличкой ВЫХОД (выйти нельзя)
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

    // Барная стойка у дальней стены
    this.addStaticBox(4.8, 1.12, 0.95, 0, 0.56, -5.8, 0x2a1810);
    // Диджейский пульт слева
    this.djDesk = this.addStaticBox(2.2, 1.05, 0.9, -4.8, 0.525, -5.5, 0x111827);
    const djDeck = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.12, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x006688, emissiveIntensity: 0.7 })
    );
    djDeck.position.set(-4.8, 1.11, -5.5);
    this.scene.add(djDeck);
    this.djDeckMesh = djDeck;

    // Несколько клубных столиков по бокам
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

    const body = new CANNON.Body({
      mass: 0,
      shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2))
    });
    body.position.set(x, y, z);
    this.world.addBody(body);
    return { mesh, body };
  }
  spawnProps() {
    // Бутылки алкоголя на баре и столиках (можно пить, бить и кидать)
    const bottleSpots = [
      [-1.4, 1.28, -5.7], [-0.5, 1.28, -5.8], [0.6, 1.28, -5.7], [1.5, 1.28, -5.8],
      [-4.7, 1.02, 1.4], [4.7, 1.02, 1.5], [4.8, 1.02, -2.1]
    ];
    bottleSpots.forEach(([x, y, z], i) => {
      this.createProp('bottle', new THREE.Vector3(x, y, z), i % 2 === 0 ? 0x15803d : 0xb45309);
    });

    // Стеклянные бокалы
    const glassSpots = [
      [-1.0, 1.22, -5.6], [0.1, 1.22, -5.6], [1.1, 1.22, -5.6],
      [-4.9, 0.96, 1.6], [4.9, 0.96, 1.3]
    ];
    glassSpots.forEach(([x, y, z]) => {
      this.createProp('glass', new THREE.Vector3(x, y, z), 0xbae6fd);
    });

    // Барные стулья (можно хватать и использовать для обороны)
    const chairSpots = [
      [-1.6, 0.4, -4.6], [0.0, 0.4, -4.6], [1.6, 0.4, -4.6],
      [-3.8, 0.4, 1.5], [3.8, 0.4, 1.5]
    ];
    chairSpots.forEach(([x, y, z]) => {
      this.createProp('chair', new THREE.Vector3(x, y, z), 0x3f2e3e);
    });
  }

  createProp(type, pos, color) {
    let mesh, shape, mass, damage, fragile;

    if (type === 'bottle') {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.044, 0.27, 12),
        new THREE.MeshStandardMaterial({ color, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88 })
      );
      shape = new CANNON.Cylinder(0.035, 0.044, 0.27, 10);
      mass = 0.8;
      damage = 28;
      fragile = true;
    } else if (type === 'glass') {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.032, 0.12, 12),
        new THREE.MeshStandardMaterial({ color, roughness: 0.1, transparent: true, opacity: 0.65 })
      );
      shape = new CANNON.Cylinder(0.042, 0.032, 0.12, 10);
      mass = 0.35;
      damage = 18;
      fragile = true;
    } else {
      // Стул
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
      shape = new CANNON.Cylinder(0.22, 0.22, 0.62, 10);
      mass = 3.2;
      damage = 38;
      fragile = false;
    }

    mesh.position.copy(pos);
    this.scene.add(mesh);

    const body = new CANNON.Body({ mass, shape, linearDamping: 0.25, angularDamping: 0.35 });
    body.position.set(pos.x, pos.y, pos.z);
    this.world.addBody(body);

    const propObj = {
      type,
      mesh,
      body,
      damage,
      fragile,
      broken: false,
      sipsLeft: (type === 'bottle' ? 4 : (type === 'glass' ? 2 : 0)),
      drinkCooldown: 0,
      heldBy: null
    };
    this.props.push(propObj);
    return propObj;
  }

  shatterProp(prop) {
    if (prop.broken) return;
    prop.broken = true;
    prop.mesh.visible = false;
    this.world.removeBody(prop.body);
    this.audio.playGlassShatter();

    // Осколки разлетаются в стороны
    const shardMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.8 });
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

      // Визуальная рука-перчатка (сжимается в кулак при нажатии Trigger)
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

      controller.addEventListener('connected', (e) => {
        handState.gamepad = e.data.gamepad;
      });
      controller.addEventListener('selectstart', () => {
        handState.isFist = true;
        handMesh.scale.set(0.95, 1.35, 0.72); // Сжатый кулак
      });
      controller.addEventListener('selectend', () => {
        handState.isFist = false;
        handMesh.scale.set(1, 1, 1); // Открытая ладонь для "леща"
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
    let bestDist = 0.42;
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
      closest.body.type = CANNON.Body.KINEMATIC;
      closest.body.velocity.set(0, 0, 0);
      closest.body.angularVelocity.set(0, 0, 0);
    }
  }

  releaseGrab(hand) {
    const p = hand.grabbedProp;
    if (!p) return;
    p.heldBy = null;
    hand.grabbedProp = null;
    if (!p.broken) {
      p.body.type = CANNON.Body.DYNAMIC;
      // Передаём скорость руки для броска предмета!
      p.body.velocity.set(hand.velocity.x * 1.45, hand.velocity.y * 1.45, hand.velocity.z * 1.45);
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

    if ('xr' in navigator) {
      navigator.xr.isSessionSupported('immersive-vr').then((supported) => {
        if (supported) {
          btn.textContent = 'ENTER VR (ВОЙТИ В КЛУБ)';
          btn.disabled = false;
          btn.onclick = async () => {
            try {
              syncSettings();
              this.audio.startMusic();
              const session = await navigator.xr.requestSession('immersive-vr', {
                optionalFeatures: ['local-floor', 'bounded-floor']
              });
              await this.renderer.xr.setSession(session);
              document.getElementById('ui-overlay').style.display = 'none';
            } catch (err) {
              window.logDebug('Не удалось запустить VR: ' + err.message);
            }
          };
        } else {
          btn.textContent = 'VR не обнаружен (откройте в браузере Quest)';
        }
      });
    } else {
      btn.textContent = 'WebXR не поддерживается этим браузером';
    }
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
      const npc = new ClubNPC(this.scene, this.audio, pos, this.settings);
      this.npcs.push(npc);
    });
  }

  updateLocomotionAndAlcohol(dt, elapsed) {
    // Считываем стики и кнопки контроллеров Quest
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
      // Кнопки A/X (индексы 4 или 5) — позвать ближайшего человека в банду
      if ((gp.buttons[4] && gp.buttons[4].pressed) || (gp.buttons[5] && gp.buttons[5].pressed)) {
        recruitPressed = true;
      }
      // Кнопки A/X (индексы 4 или 5) — позвать ближайшего человека в банду
      if ((gp.buttons && gp.buttons.pressed) || (gp.buttons && gp.buttons.pressed)) {
        recruitPressed = true;
      }
    }

    // Поворот правым стиком
    if (Math.abs(turnX) > 0.2) {
      this.playerRig.rotation.y -= turnX * 1.9 * dt;
    }

    // Движение левым стиком с учётом взгляда и пьяного шатания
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

    // Эффект настоящего опьянения: мир качается, камера плывёт и заносит в стороны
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

    // Ограничение стен клуба (выйти наружу нельзя)
    this.playerRig.position.x = THREE.MathUtils.clamp(this.playerRig.position.x, -ROOM_HALF_X + 0.55, ROOM_HALF_X - 0.55);
    this.playerRig.position.z = THREE.MathUtils.clamp(this.playerRig.position.z, -ROOM_HALF_Z + 0.55, ROOM_HALF_Z - 0.55);

    // Вербовка в банду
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

      // Если в руке зажат предмет — двигаем его за рукой и проверяем распитие
      const item = hand.grabbedProp;
      if (item && !item.broken) {
        item.body.position.set(worldPos.x, worldPos.y, worldPos.z);
        item.body.quaternion.set(worldQuat.x, worldQuat.y, worldQuat.z, worldQuat.w);

        if (item.drinkCooldown > 0) item.drinkCooldown -= dt;
        // Поднесли бутылку/бокал ко рту -> глоток спиртного!
        if (item.sipsLeft > 0 && item.drinkCooldown <= 0 && worldPos.distanceTo(headPos) < 0.26) {
          item.sipsLeft -= 1;
          item.drinkCooldown = 1.6;
          this.drunkFactor = Math.min(1.0, this.drunkFactor + 0.28);
          this.audio.playDrink();
        }
      }

      // Проверка удара рукой или предметом в руке (скорость замаха > 1.7 м/с)
      const speed = hand.velocity.length();
      if (speed > 1.7 && hand.hitCooldown <= 0) {
        // Проверка удара по диджейскому пульту (можно разбить музыку!)
        if (!this.audio.djBroken && worldPos.distanceTo(this.djDeckMesh.position) < 0.85) {
          this.audio.djBroken = true;
          this.audio.applySettings({ musicEnabled: false });
          this.audio.playGlassShatter();
          this.djDeckMesh.material.emissive.setHex(0x000000);
          hand.hitCooldown = 0.5;
          continue;
        }

        // Проверка попадания по NPC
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
    this.world.step(1 / 72, dt, 3);

    for (const p of this.props) {
      if (p.broken) continue;
      p.mesh.position.copy(p.body.position);
      p.mesh.quaternion.copy(p.body.quaternion);

      // Если брошенный предмет летит быстро — он может разбить стекло или вырубить NPC
      const velLen = p.body.velocity.length();
      if (!p.heldBy && velLen > 3.2) {
        for (const npc of this.npcs) {
          if (npc.state === 'knocked') continue;
          const headPos = new THREE.Vector3();
          npc.headGroup.getWorldPosition(headPos);
          if (p.mesh.position.distanceTo(headPos) < 0.38) {
            npc.takeHit({
              damage: p.damage,
              isHeadshot: true,
              isSlap: false,
              attacker: 'player',
              hitDirection: new THREE.Vector3(p.body.velocity.x, 0, p.body.velocity.z).normalize()
            });
            if (p.fragile) this.shatterProp(p);
            break;
          }
        }
      }
    }

    // Осколки стекла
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

    // Светомузыка пульсирует в такт басам
    const beat = this.audio.bassEnergy;
    this.neonPink.intensity = 3.0 + beat * 4.5;
    this.neonCyan.intensity = 3.0 + (1 - beat) * 4.0;

    // Красная вспышка перед глазами при получении удара по лицу
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
      if (this.damageScreenMesh) {
        this.damageScreenMesh.material.opacity = this.damageFlash * 0.55;
      }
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

    // Если почти всех в зале вырубили — из-за двери заходят новые люди/охрана
    if (activeCount <= 1 && this.npcs.length < 12) {
      const spawnPos = new THREE.Vector3((Math.random() - 0.5) * 4, 0, ROOM_HALF_Z - 1.2);
      const newcomer = new ClubNPC(this.scene, this.audio, spawnPos, this.settings);
      newcomer.say('Чё тут за кипиш?!');
      this.npcs.push(newcomer);
    }

    this.renderer.render(this.scene, this.camera);
  }

  onPlayerDamaged(dmg) {
    // Проверка уклонения: если игрок резко сдвинул голову в сторону — удар проходит мимо!
    if (this.headDodgeSpeed > 1.35) {
      return;
    }
    this.playerHp = Math.max(0, this.playerHp - dmg);
    this.damageFlash = 1.0;

    // Создаём красную виньетку перед камерой при первом получении урона
    if (!this.damageScreenMesh) {
      this.damageScreenMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xaa0000, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false })
      );
      this.camera.add(this.damageScreenMesh);
    }

    // Если игрока вырубили — камера заваливается набок на 4 секунды, затем игрок встаёт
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



