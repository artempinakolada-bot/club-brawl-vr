// npc.js — Настоящая скелетная 3D-модель (GLB SkinnedMesh), кости шеи/позвоночника, моргание, травмы и боксёрский ИИ
const THREE = window.THREE;

const MALE_NAMES = ['Артур', 'Димон', 'Макс', 'Серый', 'Колян', 'Влад', 'Руслан', 'Жека', 'Тимур'];
const FEMALE_NAMES = ['Алина', 'Кристина', 'Вика', 'Даша', 'Настя', 'Лера', 'Катя', 'Юля'];

const ARCHETYPES = [
  { type: 'boxer', hp: 155, power: 1.35, speed: 2.5, skill: 0.8, scale: 1.04, pitch: 0.85 },
  { type: 'bouncer', hp: 185, power: 1.55, speed: 2.15, skill: 0.6, scale: 1.12, pitch: 0.75 },
  { type: 'hothead', hp: 115, power: 1.2, speed: 2.65, skill: 0.5, scale: 1.01, pitch: 0.95 },
  { type: 'drunk', hp: 100, power: 0.95, speed: 1.85, skill: 0.25, scale: 1.0, pitch: 1.05 },
  { type: 'coward', hp: 85, power: 0.8, speed: 2.9, skill: 0.3, scale: 0.97, pitch: 1.15 }
];

const SKIN_TONES = [0xf3c6a5, 0xe4ae84, 0xd19464, 0xf8d8be, 0xc2814e];
const HAIR_COLORS = [0x1a120b, 0x3b2314, 0x7c4a21, 0xd4a359, 0x111115, 0x6b1d2f];
const MALE_OUTFITS = [0x18181b, 0x7f1d1d, 0x14532d, 0x1e3a8a, 0x78350f, 0x312e81];
const FEMALE_OUTFITS = [0xbe185d, 0x991b1b, 0x6b21a8, 0x0f766e, 0xd97706, 0x831843];

// Кэш загруженной 3D-модели человека со скелетом (загружается 1 раз для всех NPC)
let cachedHumanGltf = null;
let humanLoadPromise = null;

export function preloadHumanModel() {
  if (cachedHumanGltf) return Promise.resolve(cachedHumanGltf);
  if (humanLoadPromise) return humanLoadPromise;

  const modelUrl = 'https://threejs.' + 'org/examples/models/gltf/Xbot.glb';
  const loader = new window.GLTFLoader();
  humanLoadPromise = new Promise((resolve) => {
    loader.load(
      modelUrl,
      (gltf) => {
        cachedHumanGltf = gltf;
        window.logDebug('3D-модель человека (SkinnedMesh) загружена!');
        resolve(gltf);
      },
      undefined,
      (err) => {
        window.logDebug('Резервная загрузка модели: ' + err.message);
        resolve(null);
      }
    );
  });
  return humanLoadPromise;
}

export class ClubNPC {
  constructor(scene, audio, position, options = {}) {
    this.scene = scene;
    this.audio = audio;
    this.goreEnabled = options.goreEnabled !== false;
    this.chaosMode = options.chaosMode || 'high';
    this.bounds = options.bounds || { minX: -10.5, maxX: 10.5, minZ: -12.5, maxZ: 12.5 };

    this.gender = Math.random() < 0.38 ? 'female' : 'male';
    const isFem = this.gender === 'female';

    const arch = ARCHETYPES.at(Math.floor(Math.random() * ARCHETYPES.length));
    this.name = isFem
      ? FEMALE_NAMES.at(Math.floor(Math.random() * FEMALE_NAMES.length))
      : MALE_NAMES.at(Math.floor(Math.random() * MALE_NAMES.length));

    this.archetype = arch;
    this.maxHp = isFem ? 85 : arch.hp;
    this.hp = this.maxHp;
    this.power = isFem ? 0.65 : arch.power;
    this.baseSpeed = isFem ? 2.55 : arch.speed;
    this.skill = isFem ? 0.35 : arch.skill;
    this.pitch = isFem ? 1.38 : arch.pitch;
    this.skinHex = SKIN_TONES.at(Math.floor(Math.random() * SKIN_TONES.length));
    this.hairColor = HAIR_COLORS.at(Math.floor(Math.random() * HAIR_COLORS.length));
    this.outfitHex = isFem
      ? FEMALE_OUTFITS.at(Math.floor(Math.random() * FEMALE_OUTFITS.length))
      : MALE_OUTFITS.at(Math.floor(Math.random() * MALE_OUTFITS.length));
    this.hairStyle = Math.floor(Math.random() * 4);

    this.state = 'wander';
    this.target = null;
    this.isAlly = false;
    this.allyTimer = 0;
    this.knockedTimer = 0;
    this.painFoldTimer = 0;
    this.leftClub = false;
    this.isBlocking = false;
    this.blockTimer = 0;
    this.attackCooldown = 0.5 + Math.random() * 0.6;
    this.dodgeTimer = 0;
    this.dodgeDir = 1;

    this.neckRot = new THREE.Vector3();
    this.neckVel = new THREE.Vector3();
    this.spineRot = new THREE.Vector3();
    this.spineVel = new THREE.Vector3();

    this.blinkTimer = 1.5 + Math.random() * 3.0;
    this.blinkAmount = 0;
    this.mouthOpen = 0;
    this.mouthTimer = 0;

    this.noseBleedLevel = 0;
    this.bruises = new Array();
    this.animPhase = Math.random() * Math.PI * 2;
    this.velocity = new THREE.Vector3();
    this.bones = {};

    this.wanderTarget = this.pickRandomClubSpot();
    this.wanderWait = Math.random() * 2;

    this.root = new THREE.Group();
    this.root.position.copy(position);
    this.root.scale.setScalar(isFem ? 0.94 : arch.scale);
    this.scene.add(this.root);

    this.initFaceOverlayCanvas();
    this.buildSkinnedCharacter();
    this.createSpeechBubble();
  }

  pickRandomClubSpot() {
    const spots = [
      new THREE.Vector3(-3.5 + Math.random() * 7, 0, -2 + Math.random() * 5),
      new THREE.Vector3(-4 + Math.random() * 8, 0, -8.5 + Math.random() * 1.5),
      new THREE.Vector3(6.5 + Math.random() * 3, 0, -4 + Math.random() * 6),
      new THREE.Vector3(-7.5 + Math.random() * 3, 0, -3 + Math.random() * 6),
      new THREE.Vector3(-2 + Math.random() * 4, 0, 5 + Math.random() * 3)
    ];
    return spots.at(Math.floor(Math.random() * spots.length));
  }
    initFaceOverlayCanvas() {
    this.faceCanvas = document.createElement('canvas');
    this.faceCanvas.width = 256;
    this.faceCanvas.height = 256;
    this.faceCtx = this.faceCanvas.getContext('2d');
    this.faceTex = new THREE.CanvasTexture(this.faceCanvas);
    this.faceTex.colorSpace = THREE.SRGBColorSpace;
    this.redrawInjuries();
  }

  redrawInjuries() {
    const ctx = this.faceCtx;
    ctx.clearRect(0, 0, 256, 256);

    if (this.goreEnabled) {
      for (const b of this.bruises) {
        const bg = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, b.r);
        bg.addColorStop(0, 'rgba(42, 10, 58, 0.88)');
        bg.addColorStop(0.55, 'rgba(115, 22, 65, 0.58)');
        bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (this.noseBleedLevel > 0) {
        ctx.strokeStyle = 'rgba(175, 8, 8, 0.95)';
        ctx.lineWidth = 3 + this.noseBleedLevel * 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(122, 148);
        ctx.quadraticCurveTo(120, 168, 123, 182 + this.noseBleedLevel * 22);
        ctx.stroke();

        if (this.noseBleedLevel > 0.35) {
          ctx.beginPath();
          ctx.moveTo(134, 148);
          ctx.quadraticCurveTo(136, 170, 133, 186 + this.noseBleedLevel * 26);
          ctx.stroke();
        }
      }
    }
    this.faceTex.needsUpdate = true;
  }

  // Сборка персонажа на основе настоящей скелетной 3D-модели (SkinnedMesh)
  buildSkinnedCharacter() {
    const isFem = this.gender === 'female';
    this.headAnchor = new THREE.Group();
    this.headAnchor.position.set(0, 1.58, 0);
    this.root.add(this.headAnchor);

    if (cachedHumanGltf && window.SkeletonUtils) {
      const model = window.SkeletonUtils.clone(cachedHumanGltf.scene);
      model.scale.set(isFem ? 0.92 : 1.03, 1.0, isFem ? 0.92 : 1.04);
      this.root.add(model);

      // Красим одежду и кожу модели индивидуально для каждого персонажа
      const outfitMat = new THREE.MeshStandardMaterial({ color: this.outfitHex, roughness: 0.62, metalness: 0.08 });
      const skinMat = new THREE.MeshStandardMaterial({ color: this.skinHex, roughness: 0.52 });

      model.traverse((obj) => {
        if (obj.isMesh) {
          const n = obj.name.toLowerCase();
          if (n.includes('joint') || n.includes('surface')) {
            obj.material = n.includes('joint') ? skinMat : outfitMat;
          } else {
            obj.material = outfitMat;
          }
        }
        if (obj.isBone) {
          this.bones[obj.name] = obj;
        }
      });

      // Находим ключевые кости скелета Mixamo
      this.bHips = this.bones['mixamorigHips'];
      this.bSpine = this.bones['mixamorigSpine1'] || this.bones['mixamorigSpine'];
      this.bNeck = this.bones['mixamorigNeck'];
      this.bHead = this.bones['mixamorigHead'];
      this.bLArm = this.bones['mixamorigLeftArm'];
      this.bLForeArm = this.bones['mixamorigLeftForeArm'];
      this.bRArm = this.bones['mixamorigRightArm'];
      this.bRForeArm = this.bones['mixamorigRightForeArm'];
      this.bLUpLeg = this.bones['mixamorigLeftUpLeg'];
      this.bLLeg = this.bones['mixamorigLeftLeg'];
      this.bRUpLeg = this.bones['mixamorigRightUpLeg'];
      this.bRLeg = this.bones['mixamorigRightLeg'];

      if (this.bHead) {
        this.bHead.add(this.headAnchor);
        this.headAnchor.position.set(0, 0.09, 0);
      }
    }

    // Прикрепляем к кости головы живые черты лица (глаза, веки для моргания, рот, причёску и слой синяков)
    this.attachFaceFeatures(isFem);
  }

  attachFaceFeatures(isFem) {
    const skinMat = new THREE.MeshStandardMaterial({ color: this.skinHex, roughness: 0.52 });
    const hairMat = new THREE.MeshStandardMaterial({ color: this.hairColor, roughness: 0.82 });

    // Прозрачная маска травм поверх лица 3D-модели
    const injuryMask = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 20, 20, -Math.PI * 0.42, Math.PI * 0.84, 0.25, Math.PI * 0.65),
      new THREE.MeshBasicMaterial({ map: this.faceTex, transparent: true, depthWrite: false })
    );
    injuryMask.rotation.y = Math.PI / 2;
    injuryMask.position.set(0, 0.02, 0.01);
    this.headAnchor.add(injuryMask);

    // 3D-глаза со зрачками и подвижными веками
    this.eyelids = new Array();
    [-1, 1].forEach((side) => {
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.017, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.15 })
      );
      eye.position.set(side * 0.036, 0.042, 0.102);

      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.009, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x111827 })
      );
      pupil.position.z = 0.011;
      eye.add(pupil);

      const lid = new THREE.Mesh(
        new THREE.SphereGeometry(0.0185, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        skinMat
      );
      lid.rotation.x = -Math.PI * 0.45;
      eye.add(lid);
      this.eyelids.push(lid);

      this.headAnchor.add(eye);
    });

    // Подвижный рот (открывается при крике и получении ударов)
    this.mouthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0x3b0712 })
    );
    this.mouthMesh.scale.set(1.2, 0.2, 0.6);
    this.mouthMesh.position.set(0, -0.028, 0.104);
    this.headAnchor.add(this.mouthMesh);

    // Разнообразные 3D-причёски для девушек и парней
    if (isFem) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
      cap.position.set(0, 0.035, -0.008);
      this.headAnchor.add(cap);
      if (this.hairStyle % 2 === 0) {
        const longHair = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.3, 12), hairMat);
        longHair.position.set(0, -0.09, -0.04);
        this.headAnchor.add(longHair);
      } else {
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.25, 10), hairMat);
        tail.position.set(0, 0.03, -0.14);
        tail.rotation.x = -2.3;
        this.headAnchor.add(tail);
      }
    } else if (this.hairStyle !== 3) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.121, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.54), hairMat);
      cap.position.set(0, 0.035, -0.008);
      this.headAnchor.add(cap);
    }
  }

  createSpeechBubble() {
    this.bubbleCanvas = document.createElement('canvas');
    this.bubbleCanvas.width = 512;
    this.bubbleCanvas.height = 128;
    this.bubbleCtx = this.bubbleCanvas.getContext('2d');
    this.bubbleTex = new THREE.CanvasTexture(this.bubbleCanvas);

    const mat = new THREE.SpriteMaterial({ map: this.bubbleTex, transparent: true });
    this.bubbleSprite = new THREE.Sprite(mat);
    this.bubbleSprite.position.set(0, 2.08, 0);
    this.bubbleSprite.scale.set(1.5, 0.38, 1);
    this.bubbleSprite.visible = false;
    this.root.add(this.bubbleSprite);
    this.bubbleHideTimer = 0;
  }

  say(text, isPain = false, duration = 2.6) {
    const ctx = this.bubbleCtx;
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(15, 10, 28, 0.88)';
    ctx.strokeStyle = this.isAlly ? '#00f5d4' : (this.gender === 'female' ? '#f472b6' : '#ff2a85');
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(16, 18, 480, 92, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 25px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${this.name}: ${text}`, 256, 64, 450);

    this.bubbleTex.needsUpdate = true;
    this.bubbleSprite.visible = true;
    this.bubbleHideTimer = duration;
    this.mouthTimer = 0.85;
    this.audio.speak(text, this.pitch, isPain);
  }

  // Реакция на каждый удар: пружина на кости шеи и позвоночника, добивание лежачих и защита девушек
  takeHit({ damage, isHeadshot, isSlap, punchType = 'jab', attacker, hitDirection, allNpcs }) {
    if (this.state === 'leave') return;

    // Добивание лежачего на полу!
    if (this.state === 'knocked') {
      this.knockedTimer = Math.min(8.0, this.knockedTimer + 1.8);
      this.neckVel.x = (Math.random() - 0.5) * 16;
      this.neckVel.y = (Math.random() - 0.5) * 16;
      this.mouthTimer = 0.7;
      this.bruises.push({ x: 85 + Math.random() * 86, y: 90 + Math.random() * 75, r: 18 });
      this.noseBleedLevel = Math.min(1.0, this.noseBleedLevel + 0.25);
      this.redrawInjuries();
      this.say('Ай, хорош, я уже лежу!!', true, 2.0);
      return;
    }

    if (this.isBlocking && !isSlap && damage < 36) {
      this.hp -= Math.round(damage * 0.25);
      this.audio.playPunch('block', 0.65);
      if (hitDirection) this.velocity.addScaledVector(hitDirection, 1.5);
      return;
    }

    this.hp -= damage;
    this.isAlly = false;
    this.mouthTimer = 0.75;

    // Мужчины в клубе заступаются за девушек!
    if (this.gender === 'female' && attacker === 'player' && Array.isArray(allNpcs)) {
      for (const guy of allNpcs) {
        if (guy !== this && guy.gender === 'male' && !guy.leftClub && guy.state !== 'knocked' && guy.state !== 'leave') {
          if (guy.root.position.distanceTo(this.root.position) < 6.8) {
            guy.isAlly = false;
            guy.state = 'fight';
            guy.target = 'player';
            guy.say('Эй, ты чё девушку бьёшь?!');
          }
        }
      }
    }

    const force = Math.min(2.4, damage / 15);
    if (isHeadshot) {
      if (punchType === 'uppercut') {
        this.neckVel.x = -18 * force;
      } else if (punchType === 'hook' || isSlap) {
        this.neckVel.y = (Math.random() < 0.5 ? 1 : -1) * 20 * force;
        this.neckVel.z = 10 * force;
      } else {
        this.neckVel.x = -14 * force;
        this.neckVel.y = (Math.random() - 0.5) * 9 * force;
      }

      this.bruises.push({
        x: 88 + Math.random() * 80,
        y: 92 + Math.random() * 72,
        r: isSlap ? 24 : (14 + Math.min(20, damage * 0.5))
      });

      if (punchType === 'uppercut' || punchType === 'jab' || damage > 20) {
        this.noseBleedLevel = Math.min(1.0, this.noseBleedLevel + 0.35 + damage * 0.015);
      }
      this.redrawInjuries();
    } else {
      this.spineVel.x = 15 * force;
      if (damage >= 18) this.painFoldTimer = 1.35;
    }

    if (hitDirection) {
      this.velocity.addScaledVector(hitDirection, (isSlap ? 3.0 : 4.2) * force);
    }

    if (this.hp <= 0 || (isHeadshot && damage >= 28 && Math.random() < 0.5)) {
      this.knockDown(damage >= 30);
      return;
    }

    if (Math.random() < this.skill) {
      this.isBlocking = true;
      this.blockTimer = 1.2 + Math.random() * 0.8;
    }

    this.state = 'fight';
    this.target = attacker;
    if (this.gender === 'female') {
      this.say('Ай! Ребята, помогите!', true);
    } else {
      const phrases = isSlap
        ? ['Ты кому леща дал?!', 'За леща ответишь!']
        : (this.painFoldTimer > 0 ? ['Ух... дыхалку сбил...'] : ['Ай, нос разбил!', 'Держись, щас прилетит!']);
      this.say(phrases.at(Math.floor(Math.random() * phrases.length)), true);
    }
  }

  knockDown(hardImpact = false) {
    this.state = 'knocked';
    this.isBlocking = false;
    this.painFoldTimer = 0;
    this.knockedTimer = hardImpact ? 5.5 : 4.0;
    this.root.position.y = 0.22;
    this.root.rotation.x = -Math.PI / 2;

    if (this.bLUpLeg) this.bLUpLeg.rotation.x = -0.7;
    if (this.bLLeg) this.bLLeg.rotation.x = 1.1;
    if (this.bRUpLeg) this.bRUpLeg.rotation.x = -0.35;
    if (this.bRLeg) this.bRLeg.rotation.x = 0.75;

    if (hardImpact) {
      this.bruises.push({ x: 128, y: 80, r: 22 });
      this.noseBleedLevel = Math.min(1.0, this.noseBleedLevel + 0.35);
      this.redrawInjuries();
    }
    this.say('Всё, я в ауте... не добивай...', true, 3.0);
  }

  recruitToGang() {
    if (this.state === 'knocked' || this.state === 'leave') return false;
    if (this.state === 'fight' && this.target === 'player') {
      this.say('Мы уже машемся, поздно!');
      return false;
    }
    this.isAlly = true;
    this.allyTimer = 45;
    this.state = 'ally';
    this.say('Базару нет, прикрою спину!');
    return true;
  }

  update(dt, playerPos, allNpcs, onHitPlayer) {
    if (this.leftClub) return;

    this.animPhase += dt * (this.state === 'fight' ? 10 : 4.5);

    if (this.bubbleHideTimer > 0) {
      this.bubbleHideTimer -= dt;
      if (this.bubbleHideTimer <= 0) this.bubbleSprite.visible = false;
    }

    // Моргание веками и движение рта
    if (this.state === 'knocked') {
      this.blinkAmount = 0.85;
    } else {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        this.blinkAmount = 1.0;
        if (this.blinkTimer <= -0.14) {
          this.blinkAmount = 0;
          this.blinkTimer = 2.0 + Math.random() * 3.5;
        }
      }
    }
    for (const lid of this.eyelids) {
      lid.rotation.x = -Math.PI * 0.45 + this.blinkAmount * 0.65;
    }

    if (this.mouthTimer > 0) {
      this.mouthTimer -= dt;
      this.mouthOpen = 0.35 + Math.abs(Math.sin(this.animPhase * 2.2)) * 0.55;
    } else {
      this.mouthOpen = THREE.MathUtils.lerp(this.mouthOpen, 0.18, 10 * dt);
    }
    if (this.mouthMesh) {
      this.mouthMesh.scale.y = this.mouthOpen;
    }

    // Пружинная физика костей шеи и позвоночника
    this.neckVel.addScaledVector(this.neckRot, -65 * dt);
    this.neckVel.multiplyScalar(0.8);
    this.neckRot.addScaledVector(this.neckVel, dt);
    if (this.bNeck) {
      this.bNeck.rotation.set(this.neckRot.x, this.neckRot.y, this.neckRot.z);
    }

    if (this.painFoldTimer > 0) {
      this.painFoldTimer -= dt;
      this.spineRot.x = THREE.MathUtils.lerp(this.spineRot.x, 0.72, 10 * dt);
    } else {
      this.spineVel.addScaledVector(this.spineRot, -55 * dt);
      this.spineVel.multiplyScalar(0.8);
      this.spineRot.addScaledVector(this.spineVel, dt);
    }
    if (this.bSpine) {
      this.bSpine.rotation.x = this.spineRot.x;
    }

    this.root.position.addScaledVector(this.velocity, dt);
    this.velocity.multiplyScalar(0.85);
    this.root.position.x = THREE.MathUtils.clamp(this.root.position.x, this.bounds.minX, this.bounds.maxX);
    this.root.position.z = THREE.MathUtils.clamp(this.root.position.z, this.bounds.minZ, this.bounds.maxZ);

    // Нокдаун -> подъём -> уход через дверь клуба
    if (this.state === 'knocked') {
      this.knockedTimer -= dt;
      if (this.knockedTimer <= 0) {
        this.state = 'leave';
        this.root.rotation.x = 0;
        this.root.position.y = 0;
        if (this.bLUpLeg) this.bLUpLeg.rotation.x = 0;
        if (this.bLLeg) this.bLLeg.rotation.x = 0;
        if (this.bRUpLeg) this.bRUpLeg.rotation.x = 0;
        if (this.bRLeg) this.bRLeg.rotation.x = 0;
        this.say('Ну нафиг, я валю отсюда...', true, 3.5);
      }
      return;
    }

    if (this.state === 'leave') {
      const exitDoor = new THREE.Vector3(0, 0, this.bounds.maxZ);
      const toDoor = new THREE.Vector3().subVectors(exitDoor, this.root.position).setY(0);
      if (toDoor.length() < 0.85) {
        this.leftClub = true;
        this.scene.remove(this.root);
        return;
      }
      toDoor.normalize();
      this.root.position.addScaledVector(toDoor, 1.35 * dt);
      this.root.lookAt(exitDoor.x, 0, exitDoor.z);
      const limp = Math.sin(this.animPhase * 0.7);
      if (this.bLUpLeg) this.bLUpLeg.rotation.x = limp * 0.35;
      if (this.bRUpLeg) this.bRUpLeg.rotation.x = -limp * 0.2;
      if (this.bRArm) this.bRArm.rotation.set(0.4, 0, -1.1);
      if (this.bRForeArm) this.bRForeArm.rotation.z = -1.6;
      return;
    }

    if (this.isAlly) {
      this.allyTimer -= dt;
      if (this.allyTimer <= 0) {
        this.isAlly = false;
        this.state = 'wander';
      }
      const enemy = allNpcs.find((n) => n !== this && !n.leftClub && n.state === 'fight' && n.target === 'player');
      if (enemy) {
        this.state = 'fight';
        this.target = enemy;
      } else {
        const dir = new THREE.Vector3().subVectors(playerPos, this.root.position).setY(0);
        if (dir.length() > 1.65) {
          dir.normalize();
          this.root.position.addScaledVector(dir, this.baseSpeed * 0.9 * dt);
          this.root.lookAt(playerPos.x, 0, playerPos.z);
          this.animateSkeletonWalk();
        } else {
          this.animateSkeletonGuard();
        }
        return;
      }
    }

    if (this.state === 'wander') {
      const brawl = allNpcs.find((n) => n !== this && !n.leftClub && n.state === 'fight' && n.root.position.distanceTo(this.root.position) < 4.5);
      if (brawl && this.gender === 'male' && Math.random() < (this.chaosMode === 'high' ? 0.012 : 0.004)) {
        this.state = 'fight';
        this.target = Math.random() < 0.65 ? 'player' : brawl;
        this.say(this.target === 'player' ? 'Эй, наших не трогай!' : 'Замес! Я в деле!');
        return;
      }

      const toSpot = new THREE.Vector3().subVectors(this.wanderTarget, this.root.position).setY(0);
      if (toSpot.length() > 0.6) {
        toSpot.normalize();
        this.root.position.addScaledVector(toSpot, 1.15 * dt);
        this.root.lookAt(this.wanderTarget.x, 0, this.wanderTarget.z);
        this.animateSkeletonWalk(0.65);
      } else {
        if (this.bLUpLeg) this.bLUpLeg.rotation.x *= 0.85;
        if (this.bRUpLeg) this.bRUpLeg.rotation.x *= 0.85;
        if (this.bSpine) this.bSpine.rotation.z = Math.sin(this.animPhase) * 0.08;
        if (this.bLArm) this.bLArm.rotation.set(0.3, 0, 0.85 + Math.sin(this.animPhase * 2) * 0.2);
        if (this.bRArm) this.bRArm.rotation.set(0.3, 0, -0.85 - Math.sin(this.animPhase * 2) * 0.2);

        this.wanderWait -= dt;
        if (this.wanderWait <= 0) {
          this.wanderTarget = this.pickRandomClubSpot();
          this.wanderWait = 4 + Math.random() * 5;
        }
      }
      return;
    }

    if (this.state === 'fight') {
      if (this.painFoldTimer > 0) return;

      const targetPos = this.target === 'player'
        ? playerPos
        : (this.target && !this.target.leftClub ? this.target.root.position : playerPos);

      const toTarget = new THREE.Vector3().subVectors(targetPos, this.root.position).setY(0);
      const dist = toTarget.length();
      toTarget.normalize();
      this.root.lookAt(this.root.position.x + toTarget.x, 0, this.root.position.z + toTarget.z);

      if (this.blockTimer > 0) {
        this.blockTimer -= dt;
        if (this.blockTimer <= 0) this.isBlocking = false;
      }

      if (this.dodgeTimer > 0) {
        this.dodgeTimer -= dt;
        const side = new THREE.Vector3(-toTarget.z * this.dodgeDir, 0, toTarget.x * this.dodgeDir);
        this.root.position.addScaledVector(side, 2.2 * dt);
        if (this.bSpine) this.bSpine.rotation.z = 0.22 * this.dodgeDir;
      } else {
        if (this.bSpine) this.bSpine.rotation.z *= 0.85;
        if (Math.random() < 0.016 * this.skill) {
          this.dodgeTimer = 0.45;
          this.dodgeDir = Math.random() < 0.5 ? 1 : -1;
        }
      }

      if (dist > 1.08) {
        this.root.position.addScaledVector(toTarget, this.baseSpeed * dt);
        this.animateSkeletonWalk(1.0);
      } else {
        this.animateSkeletonGuard();
        this.attackCooldown -= dt;
        if (this.attackCooldown <= 0 && !this.isBlocking) {
          this.attackCooldown = 1.0 + Math.random() * 0.85;
          this.executeBoxerCombo(onHitPlayer, toTarget, allNpcs);
        }
      }
    }
  }

  executeBoxerCombo(onHitPlayer, dir, allNpcs) {
    const roll = Math.random();
    const punchType = roll < 0.32 ? 'jab' : (roll < 0.62 ? 'cross' : (roll < 0.84 ? 'hook' : 'uppercut'));

    if (punchType === 'jab' && this.bLArm && this.bLForeArm) {
      this.bLArm.rotation.set(1.25, 0, 0.25);
      this.bLForeArm.rotation.z = 0.15;
    } else if (this.bRArm && this.bRForeArm) {
      this.bRArm.rotation.set(1.3, 0, -0.25);
      this.bRForeArm.rotation.z = -0.15;
      if (this.bSpine) this.bSpine.rotation.y = -0.35;
    }

    setTimeout(() => {
      if (this.bSpine) this.bSpine.rotation.y = 0;
    }, 240);

    const baseDmg = punchType === 'uppercut' ? 18 : (punchType === 'hook' ? 15 : 11);
    const dmg = Math.round(baseDmg * this.power);
    this.audio.playPunch(punchType, 0.75);

    if (this.target === 'player') {
      onHitPlayer(dmg, punchType, dir);
    } else if (this.target && !this.target.leftClub) {
      this.target.takeHit({
        damage: dmg,
        isHeadshot: true,
        isSlap: false,
        punchType,
        attacker: this,
        hitDirection: dir,
        allNpcs
      });
    }
  }

  animateSkeletonWalk(speedMult = 1.0) {
    const s = Math.sin(this.animPhase * speedMult);
    if (this.bLUpLeg) this.bLUpLeg.rotation.x = s * 0.48;
    if (this.bLLeg) this.bLLeg.rotation.x = Math.max(0, -s * 0.55);
    if (this.bRUpLeg) this.bRUpLeg.rotation.x = -s * 0.48;
    if (this.bRLeg) this.bRLeg.rotation.x = Math.max(0, s * 0.55);
    this.animateSkeletonGuard();
  }

  animateSkeletonGuard() {
    const bob = Math.sin(this.animPhase * 1.4) * 0.06;
    if (this.isBlocking) {
      if (this.bLArm) this.bLArm.rotation.set(1.1, 0.2, 0.55);
      if (this.bLForeArm) this.bLForeArm.rotation.z = 1.9;
      if (this.bRArm) this.bRArm.rotation.set(1.1, -0.2, -0.55);
      if (this.bRForeArm) this.bRForeArm.rotation.z = -1.9;
    } else {
      if (this.bLArm) this.bLArm.rotation.set(0.65 + bob, 0.1, 0.75);
      if (this.bLForeArm) this.bLForeArm.rotation.z = 1.65;
      if (this.bRArm) this.bRArm.rotation.set(0.6 - bob, -0.1, -0.75);
      if (this.bRForeArm) this.bRForeArm.rotation.z = -1.65;
    }
  }
}

