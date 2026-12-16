// npc.js — Боксёрский ИИ, детализированная внешность, травмы лица и уход побитых через дверь
const THREE = window.THREE;

const NAMES = ['Артур', 'Димон', 'Макс', 'Серый', 'Колян', 'Влад', 'Руслан', 'Жека'];
const ARCHETYPES = [
  { type: 'boxer', label: 'Боксёр', hp: 145, power: 1.35, speed: 2.5, skill: 0.75, scale: 1.06, pitch: 0.85 },
  { type: 'bouncer', label: 'Вышибала', hp: 170, power: 1.55, speed: 2.1, skill: 0.55, scale: 1.14, pitch: 0.76 },
  { type: 'hothead', label: 'Задира', hp: 110, power: 1.15, speed: 2.6, skill: 0.45, scale: 1.02, pitch: 0.96 },
  { type: 'drunk', label: 'Пьяный', hp: 95, power: 0.9, speed: 1.85, skill: 0.2, scale: 1.0, pitch: 1.05 },
  { type: 'coward', label: 'Мажор', hp: 80, power: 0.75, speed: 2.9, skill: 0.25, scale: 0.97, pitch: 1.18 }
];

const SHIRT_COLORS = [0x1a1a2e, 0x8b1e3f, 0x1b4332, 0xd97706, 0x3b0764, 0x0f172a, 0x991b1b];
const SKIN_TONES = ['#f2c6a0', '#e5b085', '#d49a6a', '#f7d5b8', '#c68652'];

export class ClubNPC {
  constructor(scene, audio, position, options = {}) {
    this.scene = scene;
    this.audio = audio;
    this.goreEnabled = options.goreEnabled !== false;
    this.chaosMode = options.chaosMode || 'high';

    const arch = ARCHETYPES.at(Math.floor(Math.random() * ARCHETYPES.length));
    this.name = NAMES.at(Math.floor(Math.random() * NAMES.length));
    this.archetype = arch;
    this.maxHp = arch.hp;
    this.hp = arch.hp;
    this.power = arch.power;
    this.baseSpeed = arch.speed;
    this.skill = arch.skill;
    this.pitch = arch.pitch;
    this.skinColor = SKIN_TONES.at(Math.floor(Math.random() * SKIN_TONES.length));
    this.shirtColor = SHIRT_COLORS.at(Math.floor(Math.random() * SHIRT_COLORS.length));

    // Состояния: chill, fight, leave, knocked, ally
    this.state = 'chill';
    this.target = null;
    this.isAlly = false;
    this.allyTimer = 0;
    this.knockedTimer = 0;
    this.leftClub = false;
    this.isBlocking = false;
    this.blockTimer = 0;
    this.attackCooldown = 0.6;
    this.dodgeTimer = 0;
    this.dodgeDir = 1;
    this.headSnap = new THREE.Vector3(); // Реакция головы на удар
    this.bodyLean = new THREE.Vector3(); // Наклон корпуса от удара
    this.noseBleedLevel = 0;
    this.bruises = new Array();
    this.animPhase = Math.random() * Math.PI * 2;
    this.velocity = new THREE.Vector3();

    this.root = new THREE.Group();
    this.root.position.copy(position);
    this.root.scale.setScalar(arch.scale);
    this.scene.add(this.root);

    this.initFaceCanvas();
    this.buildDetailedBody();
    this.createSpeechBubble();
  }

  initFaceCanvas() {
    this.faceCanvas = document.createElement('canvas');
    this.faceCanvas.width = 512;
    this.faceCanvas.height = 512;
    this.faceCtx = this.faceCanvas.getContext('2d');
    this.faceTex = new THREE.CanvasTexture(this.faceCanvas);
    this.faceTex.colorSpace = THREE.SRGBColorSpace;
    this.redrawFace();
  }

  redrawFace() {
    const ctx = this.faceCtx;
    const w = 512, h = 512;
    ctx.fillStyle = this.skinColor;
    ctx.fillRect(0, 0, w, h);

    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 60, w * 0.5, h * 0.5, 260);
    grad.addColorStop(0, 'rgba(255,220,200,0.12)');
    grad.addColorStop(1, 'rgba(65,30,18,0.3)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (this.archetype.type === 'bouncer' || this.archetype.type === 'boxer') {
      ctx.fillStyle = 'rgba(28, 20, 16, 0.24)';
      ctx.beginPath();
      ctx.ellipse(256, 365, 95, 75, 0, 0, Math.PI);
      ctx.fill();
    }

    ctx.strokeStyle = '#241811';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    const browAng = (this.state === 'fight') ? 16 : -4;
    ctx.beginPath();
    ctx.moveTo(155, 195 + browAng);
    ctx.lineTo(222, 195 - browAng * 0.5);
    ctx.moveTo(357, 195 + browAng);
    ctx.lineTo(290, 195 - browAng * 0.5);
    ctx.stroke();

    ctx.fillStyle = '#9e4747';
    if (this.state === 'knocked' || this.state === 'leave' || this.hp < this.maxHp * 0.45) {
      ctx.beginPath();
      ctx.ellipse(256, 355, 26, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b0d0d';
      ctx.beginPath();
      ctx.ellipse(256, 355, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(256, 352, 34, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.goreEnabled) {
      for (const b of this.bruises) {
        const bg = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, b.r);
        bg.addColorStop(0, 'rgba(38, 12, 55, 0.88)');
        bg.addColorStop(0.55, 'rgba(98, 22, 65, 0.58)');
        bg.addColorStop(0.85, 'rgba(130, 95, 30, 0.25)');
        bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();

        if (b.cut) {
          ctx.strokeStyle = '#7f0909';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(b.x - 10, b.y - 6);
          ctx.lineTo(b.x + 12, b.y + 8);
          ctx.stroke();
        }
      }

      if (this.noseBleedLevel > 0) {
        ctx.fillStyle = 'rgba(165, 8, 8, 0.92)';
        ctx.strokeStyle = 'rgba(145, 5, 5, 0.95)';
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(244, 294, 6, 0, Math.PI * 2);
        ctx.arc(268, 294, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.lineWidth = 5 + this.noseBleedLevel * 3;
        ctx.beginPath();
        ctx.moveTo(244, 295);
        ctx.quadraticCurveTo(241, 325, 245, 345 + this.noseBleedLevel * 35);
        ctx.stroke();

        if (this.noseBleedLevel > 0.35) {
          ctx.beginPath();
          ctx.moveTo(268, 295);
          ctx.quadraticCurveTo(272, 330, 266, 355 + this.noseBleedLevel * 45);
          ctx.stroke();
        }
      }
    }
    this.faceTex.needsUpdate = true;
  }
    buildDetailedBody() {
    const skinMat = new THREE.MeshStandardMaterial({ color: this.skinColor, roughness: 0.62 });
    const faceMat = new THREE.MeshStandardMaterial({ map: this.faceTex, roughness: 0.58 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: this.shirtColor, roughness: 0.78 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x161922, roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.5 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1f1610, roughness: 0.9 });

    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 0.95, 0);
    this.root.add(this.pelvis);

    const hipMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.14, 8, 16), pantsMat);
    hipMesh.rotation.z = Math.PI / 2;
    this.pelvis.add(hipMesh);

    this.leftLeg = this.createLimb(pantsMat, shoeMat, -0.11);
    this.rightLeg = this.createLimb(pantsMat, shoeMat, 0.11);
    this.pelvis.add(this.leftLeg.hip, this.rightLeg.hip);

    this.torso = new THREE.Group();
    this.torso.position.set(0, 0.08, 0);
    this.pelvis.add(this.torso);

    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 10, 18), shirtMat);
    chest.position.y = 0.25;
    chest.scale.set(1.16, 1, 0.78);
    this.torso.add(chest);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.52, 0);
    this.torso.add(this.headGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.078, 0.12, 14), skinMat);
    neck.position.y = 0.04;
    this.headGroup.add(neck);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.135, 24, 24), faceMat);
    skull.position.set(0, 0.18, 0);
    skull.scale.set(0.92, 1.08, 0.98);
    skull.rotation.y = -Math.PI / 2;
    this.headGroup.add(skull);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.055, 10), skinMat);
    nose.position.set(0, 0.175, 0.135);
    nose.rotation.x = 0.35;
    this.headGroup.add(nose);

    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), skinMat);
      ear.scale.set(0.45, 1.1, 0.8);
      ear.position.set(side * 0.125, 0.18, 0);
      this.headGroup.add(ear);

      const eyeWhite = new THREE.Mesh(
        new THREE.SphereGeometry(0.021, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 })
      );
      eyeWhite.position.set(side * 0.044, 0.205, 0.112);

      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.011, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.1 })
      );
      pupil.position.set(0, 0, 0.014);
      eyeWhite.add(pupil);
      this.headGroup.add(eyeWhite);
    });

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.141, 18, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hair.position.set(0, 0.19, -0.01);
    hair.rotation.x = -0.18;
    this.headGroup.add(hair);

    this.leftArm = this.createArm(shirtMat, skinMat, -0.25);
    this.rightArm = this.createArm(shirtMat, skinMat, 0.25);
    this.torso.add(this.leftArm.shoulder, this.rightArm.shoulder);
  }

  createLimb(pantsMat, shoeMat, offsetX) {
    const hip = new THREE.Group();
    hip.position.set(offsetX, -0.04, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.34, 8, 12), pantsMat);
    thigh.position.y = -0.2;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.34, 8, 12), pantsMat);
    shin.position.y = -0.2;
    knee.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.22), shoeMat);
    shoe.position.set(0, -0.41, 0.04);
    knee.add(shoe);

    return { hip, knee };
  }

  createArm(shirtMat, skinMat, offsetX) {
    const shoulder = new THREE.Group();
    shoulder.position.set(offsetX, 0.43, 0);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.22, 8, 12), shirtMat);
    upperArm.position.y = -0.13;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.27;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.22, 8, 12), skinMat);
    forearm.position.y = -0.13;
    elbow.add(forearm);

    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.095, 0.098), skinMat);
    fist.position.set(0, -0.27, 0.01);
    elbow.add(fist);

    return { shoulder, elbow, fist };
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
    this.bubbleSprite.scale.set(1.45, 0.36, 1);
    this.bubbleSprite.visible = false;
    this.root.add(this.bubbleSprite);
    this.bubbleHideTimer = 0;
  }

  say(text, isPain = false, duration = 2.6) {
    const ctx = this.bubbleCtx;
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(15, 10, 28, 0.88)';
    ctx.strokeStyle = this.isAlly ? '#00f5d4' : '#ff2a85';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(16, 18, 480, 92, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${this.name}: ${text}`, 256, 64, 450);

    this.bubbleTex.needsUpdate = true;
    this.bubbleSprite.visible = true;
    this.bubbleHideTimer = duration;
    this.audio.speak(text, this.pitch, isPain);
  }

  // Реакция на удар: учёт блока, силы, типа удара (джеб/хук/апперкот/лещ) и реалистичное падение
  takeHit({ damage, isHeadshot, isSlap, punchType = 'jab', attacker, hitLocalPoint, hitDirection }) {
    if (this.state === 'knocked' || this.state === 'leave') return;

    // Если NPC держит глухой блок — удар гасится на 75%!
    if (this.isBlocking && !isSlap && damage < 36) {
      this.hp -= Math.round(damage * 0.25);
      this.audio.playPunch('block', 0.6);
      if (hitDirection) this.velocity.addScaledVector(hitDirection, 1.5);
      return;
    }

    this.hp -= damage;
    this.isAlly = false;

    // Физический отклик головы и корпуса от направления и силы удара
    const force = Math.min(2.2, damage / 18);
    if (isHeadshot) {
      if (punchType === 'uppercut') {
        this.headSnap.x = -0.85 * force; // Подбородок подбрасывает вверх
      } else if (punchType === 'hook' || isSlap) {
        this.headSnap.y = (Math.random() < 0.5 ? 1 : -1) * 0.85 * force; // Голову крутит вбок
        this.headSnap.z = 0.4 * force;
      } else {
        this.headSnap.x = -0.55 * force; // Голова откидывается назад от джеба/кросса
      }

      const fx = hitLocalPoint ? THREE.MathUtils.clamp(256 + hitLocalPoint.x * 750, 120, 392) : (220 + Math.random() * 72);
      const fy = hitLocalPoint ? THREE.MathUtils.clamp(260 - hitLocalPoint.y * 750, 140, 390) : (210 + Math.random() * 80);
      this.bruises.push({
        x: fx,
        y: fy,
        r: isSlap ? 46 : (24 + Math.min(36, damage * 0.9)),
        cut: !isSlap && damage > 22
      });

      if (punchType === 'uppercut' || punchType === 'jab' || damage > 20) {
        this.noseBleedLevel = Math.min(1.0, this.noseBleedLevel + 0.35 + damage * 0.015);
      }
      this.redrawFace();
    } else {
      this.bodyLean.x = -0.45 * force; // Сгибается от удара в корпус
    }

    if (hitDirection) {
      this.velocity.addScaledVector(hitDirection, (isSlap ? 3.0 : 4.2) * force);
    }

    // Если удар сбил с ног (сильный апперкот/хук или кончилось HP)
    if (this.hp <= 0 || (isHeadshot && damage >= 28 && Math.random() < 0.5)) {
      this.knockDown(damage >= 30);
      return;
    }

    // После пропущенного удара опытный боец сразу ставит блок
    if (Math.random() < this.skill) {
      this.isBlocking = true;
      this.blockTimer = 1.1 + Math.random() * 0.8;
    }

    this.state = 'fight';
    this.target = attacker;
    const phrases = isSlap
      ? ['Ты кому леща дал?!', 'За леща ответишь!']
      : (punchType === 'uppercut' ? ['Ух, челюсть чуть не снёс!', 'Нормальный апперкот...'] : ['Ай, нос разбил!', 'Держись, щас прилетит!']);
    this.say(phrases.at(Math.floor(Math.random() * phrases.length)), true);
  }

  // Естественное складывание тела при нокдауне (подкашиваются колени, падает на спину)
  knockDown(hardImpact = false) {
    this.state = 'knocked';
    this.isBlocking = false;
    this.knockedTimer = hardImpact ? 5.5 : 3.8;
    this.pelvis.position.y = 0.24;
    this.root.rotation.x = -Math.PI / 2;
    this.leftLeg.hip.rotation.x = 0.65;
    this.leftLeg.knee.rotation.x = 1.1;
    this.rightLeg.hip.rotation.x = 0.35;
    this.rightLeg.knee.rotation.x = 0.7;
    this.torso.rotation.x = 0.25;

    if (hardImpact) {
      this.bruises.push({ x: 256, y: 150, r: 42, cut: true });
      this.noseBleedLevel = Math.min(1.0, this.noseBleedLevel + 0.35);
      this.redrawFace();
    }
    this.say('Всё, я в ауте... хватит...', true, 3.0);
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

  update(dt, playerPos, allNpcs, roomBounds, onHitPlayer) {
    if (this.leftClub) return;

    this.animPhase += dt * (this.state === 'fight' ? 10 : 4.5);

    if (this.bubbleHideTimer > 0) {
      this.bubbleHideTimer -= dt;
      if (this.bubbleHideTimer <= 0) this.bubbleSprite.visible = false;
    }

    // Плавное возвращение головы и корпуса после удара
    this.headSnap.multiplyScalar(0.82);
    this.bodyLean.multiplyScalar(0.84);
    this.headGroup.rotation.set(this.headSnap.x, this.headSnap.y, this.headSnap.z);
    this.torso.rotation.x = this.bodyLean.x;

    this.root.position.addScaledVector(this.velocity, dt);
    this.velocity.multiplyScalar(0.85);
    this.root.position.x = THREE.MathUtils.clamp(this.root.position.x, -roomBounds.x, roomBounds.x);
    this.root.position.z = THREE.MathUtils.clamp(this.root.position.z, -roomBounds.z, roomBounds.z);

    // 1. Лежит в нокдауне -> затем поднимается и УХОДИТ из клуба через дверь!
    if (this.state === 'knocked') {
      this.knockedTimer -= dt;
      if (this.knockedTimer <= 0) {
        this.state = 'leave';
        this.root.rotation.x = 0;
        this.pelvis.position.y = 0.95;
        this.leftLeg.hip.rotation.x = 0;
        this.leftLeg.knee.rotation.x = 0;
        this.rightLeg.hip.rotation.x = 0;
        this.rightLeg.knee.rotation.x = 0;
        this.say('Ну нафиг, я домой пошёл...', true, 3.5);
      }
      return;
    }

    // 2. Побитый человек хромает к выходной двери (z = 7.1) и уходит из помещения
    if (this.state === 'leave') {
      const exitDoor = new THREE.Vector3(0, 0, roomBounds.z + 0.4);
      const toDoor = new THREE.Vector3().subVectors(exitDoor, this.root.position).setY(0);
      if (toDoor.length() < 0.75) {
        this.leftClub = true;
        this.scene.remove(this.root);
        return;
      }
      toDoor.normalize();
      this.root.position.addScaledVector(toDoor, 1.35 * dt);
      this.root.lookAt(exitDoor.x, 0, exitDoor.z);
      // Хромающая походка, держится рукой за разбитое лицо
      const limp = Math.sin(this.animPhase * 0.7);
      this.pelvis.position.y = 0.91 + Math.abs(limp) * 0.04;
      this.leftLeg.hip.rotation.x = limp * 0.35;
      this.rightLeg.hip.rotation.x = -limp * 0.2;
      this.rightArm.shoulder.rotation.x = -1.3;
      this.rightArm.elbow.rotation.x = -1.9;
      return;
    }

    // 3. Союзник в банде игрока
    if (this.isAlly) {
      this.allyTimer -= dt;
      if (this.allyTimer <= 0) {
        this.isAlly = false;
        this.state = 'chill';
      }
      const enemy = allNpcs.find((n) => n !== this && !n.leftClub && n.state === 'fight' && n.target === 'player');
      if (enemy) {
        this.state = 'fight';
        this.target = enemy;
      } else {
        const dir = new THREE.Vector3().subVectors(playerPos, this.root.position).setY(0);
        if (dir.length() > 1.55) {
          dir.normalize();
          this.root.position.addScaledVector(dir, this.baseSpeed * 0.9 * dt);
          this.root.lookAt(playerPos.x, 0, playerPos.z);
          this.animateWalk();
        } else {
          this.animateBoxerGuard();
        }
        return;
      }
    } else if (this.state === 'chill') {
      const brawl = allNpcs.find((n) => n !== this && !n.leftClub && n.state === 'fight' && n.root.position.distanceTo(this.root.position) < 4.2);
      if (brawl && Math.random() < (this.chaosMode === 'high' ? 0.012 : 0.004)) {
        this.state = 'fight';
        this.target = Math.random() < 0.65 ? 'player' : brawl;
        this.say(this.target === 'player' ? 'Эй, наших не трогай!' : 'Замес! Я в деле!');
      } else {
        this.torso.rotation.z = Math.sin(this.animPhase) * 0.08;
        this.leftArm.shoulder.rotation.x = -0.5 + Math.sin(this.animPhase * 2) * 0.25;
        this.rightArm.shoulder.rotation.x = -0.5 - Math.sin(this.animPhase * 2) * 0.25;
        this.leftArm.elbow.rotation.x = -1.2;
        this.rightArm.elbow.rotation.x = -1.2;
        return;
      }
    }

    // 4. Боксёрский поединок (футворк, блок, уклоны и 4 вида ударов)
    if (this.state === 'fight') {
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

      // Боксёрский футворк (смещение в сторону)
      if (this.dodgeTimer > 0) {
        this.dodgeTimer -= dt;
        const side = new THREE.Vector3(-toTarget.z * this.dodgeDir, 0, toTarget.x * this.dodgeDir);
        this.root.position.addScaledVector(side, 2.1 * dt);
        this.torso.rotation.z = 0.22 * this.dodgeDir;
      } else {
        this.torso.rotation.z *= 0.85;
        if (Math.random() < 0.015 * this.skill) {
          this.dodgeTimer = 0.45;
          this.dodgeDir = Math.random() < 0.5 ? 1 : -1;
        }
      }

      if (dist > 1.08) {
        this.root.position.addScaledVector(toTarget, this.baseSpeed * dt);
        this.animateWalk();
      } else {
        this.animateBoxerGuard();
        this.attackCooldown -= dt;
        if (this.attackCooldown <= 0 && !this.isBlocking) {
          this.attackCooldown = 1.05 + Math.random() * 0.85;
          this.executeBoxerCombo(onHitPlayer, toTarget);
        }
      }
    }
  }

  // Серия из 4 разных боксёрских ударов: джеб, кросс, хук и апперкот
  executeBoxerCombo(onHitPlayer, dir) {
    const roll = Math.random();
    let punchType = 'jab';
    if (roll < 0.32) punchType = 'jab';
    else if (roll < 0.62) punchType = 'cross';
    else if (roll < 0.84) punchType = 'hook';
    else punchType = 'uppercut';

    if (punchType === 'jab') {
      } else if (punchType === 'cross') {
      this.rightArm.shoulder.rotation.x = -1.65;
      this.rightArm.elbow.rotation.x = -0.15;
      this.torso.rotation.y = -0.35;
    } else if (punchType === 'hook') {
      this.rightArm.shoulder.rotation.set(-1.35, 0.4, -0.75);
      this.rightArm.elbow.rotation.x = -1.25;
      this.torso.rotation.y = -0.5;
    } else {
      // Апперкот снизу
      this.rightArm.shoulder.rotation.x = -1.85;
      this.rightArm.elbow.rotation.x = -1.45;
      this.pelvis.position.y = 0.88;
    }

    setTimeout(() => {
      if (this.torso) {
        this.torso.rotation.y = 0;
        this.pelvis.position.y = 0.95;
        this.rightArm.shoulder.rotation.set(-0.7, 0, 0);
        this.leftArm.shoulder.rotation.set(-0.85, 0, 0);
      }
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
        hitDirection: dir
      });
    }
  }

  animateWalk() {
    const s = Math.sin(this.animPhase);
    this.leftLeg.hip.rotation.x = s * 0.5;
    this.rightLeg.hip.rotation.x = -s * 0.5;
    this.animateBoxerGuard();
  }

  animateBoxerGuard() {
    const bob = Math.sin(this.animPhase * 1.4) * 0.05;
    if (this.isBlocking) {
      // Глухой блок перед лицом
      this.leftArm.shoulder.rotation.set(-1.35, -0.25, 0.2);
      this.leftArm.elbow.rotation.x = -2.15;
      this.rightArm.shoulder.rotation.set(-1.35, 0.25, -0.2);
      this.rightArm.elbow.rotation.x = -2.15;
    } else {
      // Классическая стойка боксёра у подбородка
      this.leftArm.shoulder.rotation.set(-0.85 + bob, -0.15, 0.1);
      this.leftArm.elbow.rotation.x = -1.85;
      this.rightArm.shoulder.rotation.set(-0.75 - bob, 0.15, -0.1);
      this.rightArm.elbow.rotation.x = -1.95;
    }
  }
}
