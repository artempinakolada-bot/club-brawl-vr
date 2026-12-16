// npc.js — Детализированные 3D-персонажи, травмы лица в реальном времени и непредсказуемый ИИ
import * as THREE from 'three';

const NAMES = ['Артур', 'Димон', 'Макс', 'Серый', 'Колян', 'Влад', 'Руслан', 'Жека'];
const ARCHETYPES = [
  { type: 'bouncer', label: 'Вышибала', hp: 160, power: 1.5, speed: 2.1, courage: 0.95, scale: 1.14, pitch: 0.78 },
  { type: 'hothead', label: 'Задира', hp: 110, power: 1.2, speed: 2.6, courage: 0.85, scale: 1.02, pitch: 0.95 },
  { type: 'drunk', label: 'Пьяный тусовщик', hp: 95, power: 0.95, speed: 1.9, courage: 0.75, scale: 1.0, pitch: 1.05 },
  { type: 'coward', label: 'Мажор', hp: 80, power: 0.7, speed: 3.0, courage: 0.25, scale: 0.96, pitch: 1.22 },
  { type: 'loyal', label: 'Верный кореш', hp: 120, power: 1.15, speed: 2.4, courage: 0.8, scale: 1.05, pitch: 0.92 }
];

const SHIRT_COLORS = [0x1a1a2e, 0x8b1e3f, 0x1b4332, 0xd97706, 0x3b0764, 0x0f172a, 0x991b1b];
const SKIN_TONES = ['#f2c6a0', '#e5b085', '#d49a6a', '#f7d5b8', '#c68652'];

export class ClubNPC {
  constructor(scene, audio, position, options = {}) {
    this.scene = scene;
    this.audio = audio;
    this.goreEnabled = options.goreEnabled !== false;
    this.chaosMode = options.chaosMode || 'high';

    const arch = ARCHETYPES[Math.floor(Math.random() * ARCHETYPES.length)];
    this.name = NAMES[Math.floor(Math.random() * NAMES.length)];
    this.archetype = arch;
    this.maxHp = arch.hp;
    this.hp = arch.hp;
    this.power = arch.power;
    this.baseSpeed = arch.speed;
    this.courage = arch.courage;
    this.pitch = arch.pitch;
    this.skinColor = SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)];
    this.shirtColor = SHIRT_COLORS[Math.floor(Math.random() * SHIRT_COLORS.length)];

    // Состояния ИИ и физики
    this.state = 'chill'; // chill, dance, fight, flee, knocked, ally
    this.target = null; // 'player' или другой ClubNPC
    this.isAlly = false;
    this.allyTimer = 0;
    this.knockedTimer = 0;
    this.attackCooldown = 0;
    this.dodgeTimer = 0;
    this.speechCooldown = 1 + Math.random() * 4;
    this.drunkLevel = arch.type === 'drunk' ? 0.65 : Math.random() * 0.25;
    this.heldWeapon = null;
    this.noseBleedLevel = 0;
    this.bruises = [];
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

    // База кожи и лёгкий румянец / тени скул
    ctx.fillStyle = this.skinColor;
    ctx.fillRect(0, 0, w, h);

    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 60, w * 0.5, h * 0.5, 260);
    grad.addColorStop(0, 'rgba(255,220,200,0.12)');
    grad.addColorStop(1, 'rgba(70,35,20,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Щетина / борода у некоторых персонажей
    if (this.archetype.type === 'bouncer' || this.archetype.type === 'hothead') {
      ctx.fillStyle = 'rgba(30, 22, 18, 0.22)';
      ctx.beginPath();
      ctx.ellipse(256, 365, 95, 75, 0, 0, Math.PI);
      ctx.fill();
    }

    // Брови (хмурятся в драке)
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

    // Губы и рот (меняется выражение при боли/крике)
    ctx.fillStyle = '#9e4747';
    if (this.state === 'knocked' || this.hp < this.maxHp * 0.4) {
      ctx.beginPath();
      ctx.ellipse(256, 355, 28, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b0d0d';
      ctx.beginPath();
      ctx.ellipse(256, 355, 18, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(256, 352, 34, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Травмы: синяки и ссадины (если включены в настройках)
    if (this.goreEnabled) {
      for (const b of this.bruises) {
        const bg = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, b.r);
        bg.addColorStop(0, 'rgba(42, 14, 58, 0.85)');
        bg.addColorStop(0.55, 'rgba(98, 24, 68, 0.55)');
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

      // Кровь из носа (потеки к губам и подбородку)
      if (this.noseBleedLevel > 0) {
        ctx.fillStyle = 'rgba(165, 8, 8, 0.9)';
        ctx.strokeStyle = 'rgba(145, 5, 5, 0.95)';
        ctx.lineCap = 'round';

        // Ноздри
        ctx.beginPath();
        ctx.arc(244, 294, 6, 0, Math.PI * 2);
        ctx.arc(268, 294, 6, 0, Math.PI * 2);
        ctx.fill();

        // Струйки вниз
        ctx.lineWidth = 5 + this.noseBleedLevel * 3;
        ctx.beginPath();
        ctx.moveTo(244, 295);
        ctx.quadraticCurveTo(241, 325, 245, 345 + this.noseBleedLevel * 35);
        ctx.stroke();

        if (this.noseBleedLevel > 0.4) {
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

    // Таз и ноги
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 0.95, 0);
    this.root.add(this.pelvis);

    const hipMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.14, 8, 16), pantsMat);
    hipMesh.rotation.z = Math.PI / 2;
    this.pelvis.add(hipMesh);

    this.leftLeg = this.createLimb(pantsMat, shoeMat, -0.11);
    this.rightLeg = this.createLimb(pantsMat, shoeMat, 0.11);
    this.pelvis.add(this.leftLeg.hip, this.rightLeg.hip);

    // Торс (грудная клетка + плечи)
    this.torso = new THREE.Group();
    this.torso.position.set(0, 0.08, 0);
    this.pelvis.add(this.torso);

    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 10, 18), shirtMat);
    chest.position.y = 0.25;
    chest.scale.set(1.15, 1, 0.78);
    chest.castShadow = true;
    this.torso.add(chest);

    // Шея и скульптурная голова
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.52, 0);
    this.torso.add(this.headGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.078, 0.12, 14), skinMat);
    neck.position.y = 0.04;
    this.headGroup.add(neck);

    // Череп + текстура лица спереди
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.135, 24, 24), faceMat);
    skull.position.set(0, 0.18, 0);
    skull.scale.set(0.92, 1.08, 0.98);
    skull.rotation.y = -Math.PI / 2; // Разворот UV-центра лица вперёд (+Z)
    skull.castShadow = true;
    this.headGroup.add(skull);

    // Объёмный нос, уши и 3D-глаза (уровень детализации как в VR-экшенах)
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

    // Причёска
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.141, 18, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hair.position.set(0, 0.19, -0.01);
    hair.rotation.x = -0.18;
    this.headGroup.add(hair);

    // Руки с плечом, локтем, предплечьем и кулаком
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

    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.09, 0.095), skinMat);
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

  say(text, duration = 2.6) {
    const ctx = this.bubbleCtx;
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(15, 10, 28, 0.85)';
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
    this.audio.speak(text, this.pitch, 1.05);
  }
    // Получение урона от кулака, "леща", брошенной бутылки или падения
  takeHit({ damage, isHeadshot, isSlap, attacker, hitLocalPoint, hitDirection }) {
    if (this.state === 'knocked') return;

    this.hp -= damage;

    // Если удар пришёлся в голову — рисуем синяк в точке попадания и пускаем кровь из носа
    if (isHeadshot) {
      const fx = hitLocalPoint ? THREE.MathUtils.clamp(256 + hitLocalPoint.x * 750, 120, 392) : 256;
      const fy = hitLocalPoint ? THREE.MathUtils.clamp(260 - hitLocalPoint.y * 750, 140, 390) : 250;
      this.bruises.push({
        x: fx,
        y: fy,
        r: isSlap ? 46 : (26 + Math.min(35, damage * 0.9)),
        cut: !isSlap && damage > 22
      });

      // Попадание в центр лица (нос) вызывает кровотечение
      if (Math.abs(fx - 256) < 65 && Math.abs(fy - 285) < 75) {
        this.noseBleedLevel = Math.min(1.0, this.noseBleedLevel + 0.35 + damage * 0.015);
      }
      this.redrawFace();
    }

    // Отбрасывание от удара
    if (hitDirection) {
      this.velocity.addScaledVector(hitDirection, isSlap ? 3.2 : 4.5);
    }

    // Проверка на нокдаун / падение с ударом головой
    if (this.hp <= 0 || (isHeadshot && damage > 28 && Math.random() < 0.45)) {
      this.knockDown(damage > 30);
      return;
    }

    // Реакция характера: трус может убежать, задира — полезть в драку
    this.isAlly = false;
    if (this.archetype.type === 'coward' && this.hp < this.maxHp * 0.65) {
      this.state = 'flee';
      this.target = attacker;
      this.say('Не бей, братан, я ухожу!');
    } else {
      this.state = 'fight';
      this.target = attacker;
      const phrases = isSlap
        ? ['Ты кому леща дал?!', 'Ах ты ж... щас получишь!']
        : ['Ай, нос разбил!', 'Ну всё, держись!', 'Охрана, сюда!'];
      this.say(phrases[Math.floor(Math.random() * phrases.length)]);
    }
  }

  knockDown(hardHeadImpact = false) {
    this.state = 'knocked';
    this.knockedTimer = hardHeadImpact ? 8.5 : 5.0;
    this.root.rotation.x = -Math.PI / 2;
    this.root.position.y = 0.22;

    if (hardHeadImpact) {
      // Удар головой об пол при падении добавляет гематому на затылок/лоб
      this.bruises.push({ x: 256, y: 150, r: 42, cut: true });
      this.noseBleedLevel = Math.min(1.0, this.noseBleedLevel + 0.3);
      this.redrawFace();
      this.say('Ой, башка трещит...', 3.0);
    } else {
      this.say('Уф... пол кружится...', 2.5);
    }
  }

  // Попытка позвать NPC в свою временную банду (жест/угощение/поддержка)
  recruitToGang() {
    if (this.state === 'knocked') return false;
    if (this.state === 'fight' && this.target === 'player') {
      this.say('Мы уже дерёмся, поздно!');
      return false;
    }
    this.isAlly = true;
    this.allyTimer = 45; // 45 секунд в твоей банде
    this.state = 'ally';
    this.say('Базару нет, я с тобой в одной банде!');
    return true;
  }

  update(dt, playerPos, allNpcs, roomBounds, onHitPlayer) {
    this.animPhase += dt * (this.state === 'fight' ? 11 : 4.5);

    if (this.bubbleHideTimer > 0) {
      this.bubbleHideTimer -= dt;
      if (this.bubbleHideTimer <= 0) this.bubbleSprite.visible = false;
    }

    // Инерция и столкновения со стенами клуба (из помещения выйти нельзя)
    this.root.position.addScaledVector(this.velocity, dt);
    this.velocity.multiplyScalar(0.86);
    this.root.position.x = THREE.MathUtils.clamp(this.root.position.x, -roomBounds.x, roomBounds.x);
    this.root.position.z = THREE.MathUtils.clamp(this.root.position.z, -roomBounds.z, roomBounds.z);

    // Если нокаутирован — лежит, затем встаёт
    if (this.state === 'knocked') {
      this.knockedTimer -= dt;
      if (this.knockedTimer <= 0) {
        this.state = 'fight';
        this.hp = Math.max(35, this.maxHp * 0.45);
        this.root.rotation.x = 0;
        this.root.position.y = 0;
        this.say('Я ещё не закончил!');
      }
      return;
    }

    // Таймер временной банды
    if (this.isAlly) {
      this.allyTimer -= dt;
      if (this.allyTimer <= 0) {
        this.isAlly = false;
        this.state = 'chill';
        this.say('Всё, я дальше отдыхать.');
      }
    }

    // Непредсказуемое поведение: союзник защищает игрока, остальные могут впрячься за друзей
    if (this.isAlly) {
      const enemy = allNpcs.find((n) => n !== this && n.state === 'fight' && n.target === 'player');
      if (enemy) {
        this.state = 'fight';
        this.target = enemy;
      } else {
        this.followPosition(playerPos, 1.5, dt);
        this.animateIdle(dt);
        return;
      }
    } else if (this.state === 'chill') {
      // Проверяем, не бьют ли рядом другого посетителя — может впрячься!
      const brawlNearby = allNpcs.find((n) => n !== this && n.state === 'fight' && n.root.position.distanceTo(this.root.position) < 4.2);
      if (brawlNearby && Math.random() < (this.chaosMode === 'high' ? 0.012 : 0.004)) {
        this.state = 'fight';
        this.target = Math.random() < 0.65 ? 'player' : brawlNearby;
        this.say(this.target === 'player' ? 'Эй, наших не трогай!' : 'Замес! Я в деле!');
      } else {
        this.animateDance(dt);
        return;
      }
    }

    // Поведение в бою или бегстве
    const targetPos = this.target === 'player'
      ? playerPos
      : (this.target && this.target.root ? this.target.root.position : playerPos);

    if (this.state === 'flee') {
      const away = new THREE.Vector3().subVectors(this.root.position, targetPos).setY(0).normalize();
      this.root.position.addScaledVector(away, this.baseSpeed * 1.25 * dt);
      this.root.lookAt(this.root.position.clone().add(away));
      this.animateRun(dt);
      return;
    }

    if (this.state === 'fight') {
      const toTarget = new THREE.Vector3().subVectors(targetPos, this.root.position).setY(0);
      const dist = toTarget.length();
      toTarget.normalize();
      this.root.lookAt(this.root.position.x + toTarget.x, this.root.position.y, this.root.position.z + toTarget.z);

      // Случайное уклонение в сторону
      if (this.dodgeTimer > 0) {
        this.dodgeTimer -= dt;
        const side = new THREE.Vector3(-toTarget.z, 0, toTarget.x);
        this.root.position.addScaledVector(side, 2.2 * dt);
      } else if (Math.random() < 0.015) {
        this.dodgeTimer = 0.45;
      }

      if (dist > 1.05) {
        this.root.position.addScaledVector(toTarget, this.baseSpeed * dt);
        this.animateRun(dt);
      } else {
        this.animateFightStance(dt);
        this.attackCooldown -= dt;
        if (this.attackCooldown <= 0) {
          this.attackCooldown = 1.1 + Math.random() * 0.9;
          this.performAttack(onHitPlayer);
        }
      }
    }
  }

  performAttack(onHitPlayer) {
    // Резкий выпад правой рукой
    this.rightArm.shoulder.rotation.x = -1.65;
    this.rightArm.elbow.rotation.x = -0.35;
    setTimeout(() => {
      if (this.rightArm) {
        this.rightArm.shoulder.rotation.x = -0.4;
        this.rightArm.elbow.rotation.x = -1.1;
      }
    }, 220);

    const dmg = Math.round((10 + Math.random() * 10) * this.power);
    this.audio.playPunch(false, 0.7);

    if (this.target === 'player') {
      onHitPlayer(dmg);
    } else if (this.target && typeof this.target.takeHit === 'function') {
      this.target.takeHit({
        damage: dmg,
        isHeadshot: Math.random() < 0.5,
        isSlap: false,
        attacker: this,
        hitDirection: new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion)
      });
    }
  }

  followPosition(pos, stopDist, dt) {
    const dir = new THREE.Vector3().subVectors(pos, this.root.position).setY(0);
    if (dir.length() > stopDist) {
      dir.normalize();
      this.root.position.addScaledVector(dir, this.baseSpeed * 0.9 * dt);
      this.root.lookAt(pos.x, this.root.position.y, pos.z);
    }
  }

  animateDance(dt) {
    const sway = Math.sin(this.animPhase) * (0.08 + this.drunkLevel * 0.14);
    this.torso.rotation.z = sway;
    this.headGroup.rotation.z = -sway * 0.7;
    this.leftArm.shoulder.rotation.x = -0.5 + Math.sin(this.animPhase * 2) * 0.25;
    this.rightArm.shoulder.rotation.x = -0.5 - Math.sin(this.animPhase * 2) * 0.25;
    this.leftArm.elbow.rotation.x = -1.2;
    this.rightArm.elbow.rotation.x = -1.2;
  }

  animateIdle() {
    this.torso.rotation.z = Math.sin(this.animPhase * 0.5) * 0.04;
    this.leftArm.shoulder.rotation.x = -0.2;
    this.rightArm.shoulder.rotation.x = -0.2;
  }

  animateRun() {
    const s = Math.sin(this.animPhase);
    this.leftLeg.hip.rotation.x = s * 0.55;
    this.rightLeg.hip.rotation.x = -s * 0.55;
    this.leftArm.shoulder.rotation.x = -s * 0.5;
    this.rightArm.shoulder.rotation.x = s * 0.5;
  }

  animateFightStance() {
    this.torso.rotation.z = Math.sin(this.animPhase) * 0.07;
    this.leftArm.shoulder.rotation.x = -0.75;
    this.leftArm.elbow.rotation.x = -1.35;
    this.rightArm.shoulder.rotation.x = -0.65;
    this.rightArm.elbow.rotation.x = -1.25;
  }
}



