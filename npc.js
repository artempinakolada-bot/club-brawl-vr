// npc.js — Живые лица с гримасами, компании/пары, разные танцы, коктейли, шлепки и захват за голову
const THREE = window.THREE;

const MALE_NAMES = ['Артур', 'Димон', 'Макс', 'Серый', 'Колян', 'Влад', 'Руслан', 'Жека', 'Тимур'];
const FEMALE_NAMES = ['Алина', 'Кристина', 'Вика', 'Даша', 'Настя', 'Лера', 'Катя', 'Юля'];

const ARCHETYPES = [
  { type: 'boxer', hp: 160, power: 1.35, speed: 2.5, skill: 0.8, scale: 1.05, pitch: 0.85 },
  { type: 'bouncer', hp: 190, power: 1.55, speed: 2.15, skill: 0.6, scale: 1.13, pitch: 0.75 },
  { type: 'hothead', hp: 120, power: 1.2, speed: 2.65, skill: 0.5, scale: 1.02, pitch: 0.95 },
  { type: 'drunk', hp: 105, power: 0.95, speed: 1.85, skill: 0.25, scale: 1.0, pitch: 1.05 },
  { type: 'coward', hp: 90, power: 0.8, speed: 2.9, skill: 0.3, scale: 0.97, pitch: 1.15 }
];

const SKIN_TONES = ['#f3c6a5', '#e4ae84', '#d19464', '#f8d8be', '#c2814e'];
const HAIR_COLORS = [0x1a120b, 0x3b2314, 0x7c4a21, 0xd4a359, 0x111115, 0x6b1d2f];
const MALE_TOPS = [0x18181b, 0x7f1d1d, 0x14532d, 0x1e3a8a, 0x78350f, 0x312e81];
const FEMALE_TOPS = [0xbe185d, 0x991b1b, 0x6b21a8, 0x0f766e, 0xd97706, 0x831843];

export function preloadHumanModel() {
  return Promise.resolve(true);
}

export class ClubNPC {
  constructor(scene, audio, position, options = {}) {
    this.scene = scene;
    this.audio = audio;
    this.goreEnabled = options.goreEnabled !== false;
    this.chaosMode = options.chaosMode || 'high';
    this.bounds = options.bounds || { minX: -10.5, maxX: 10.5, minZ: -12.5, maxZ: 12.5 };

    this.gender = options.gender || (Math.random() < 0.42 ? 'female' : 'male');
    const isFem = this.gender === 'female';

    const arch = ARCHETYPES.at(Math.floor(Math.random() * ARCHETYPES.length));
    this.name = isFem
      ? FEMALE_NAMES.at(Math.floor(Math.random() * FEMALE_NAMES.length))
      : MALE_NAMES.at(Math.floor(Math.random() * MALE_NAMES.length));

    this.archetype = arch;
    this.maxHp = isFem ? 90 : arch.hp;
    this.hp = this.maxHp;
    this.power = isFem ? 0.68 : arch.power;
    this.baseSpeed = isFem ? 2.55 : arch.speed;
    this.skill = isFem ? 0.35 : arch.skill;
    this.pitch = isFem ? 1.38 : arch.pitch;
    this.skinColor = SKIN_TONES.at(Math.floor(Math.random() * SKIN_TONES.length));
    this.hairColor = HAIR_COLORS.at(Math.floor(Math.random() * HAIR_COLORS.length));
    this.topColor = isFem
      ? FEMALE_TOPS.at(Math.floor(Math.random() * FEMALE_TOPS.length))
      : MALE_TOPS.at(Math.floor(Math.random() * MALE_TOPS.length));
    this.hairStyle = Math.floor(Math.random() * 4);

    // Занятие в клубе: dance (танцует), drink (пьёт коктейль), chat (болтает в компании)
    this.activity = options.activity || ['dance', 'drink', 'chat'].at(Math.floor(Math.random() * 3));
    this.danceStyle = Math.floor(Math.random() * 4); // 4 разных стиля танца
    this.groupId = options.groupId || null; // ID компании или пары
    this.partner = options.partner || null; // Парень/девушка в паре

    // Настроение для гримас: happy, chill, angry, scared, pain
    this.mood = this.activity === 'dance' ? 'happy' : 'chill';
    this.state = 'wander'; // wander, fight, flee, knocked, leave, ally, grabbed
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
    this.grabbedByHand = null; // Захвачен игроком за голову!
    this.tableHitCooldown = 0;

    this.neckRot = new THREE.Vector3();
    this.neckVel = new THREE.Vector3();
    this.spineRot = new THREE.Vector3();
    this.spineVel = new THREE.Vector3();

    this.blinkTimer = 1.2 + Math.random() * 2.5;
    this.blinkAmount = 0;
    this.mouthOpen = 0;
    this.mouthTimer = 0;
    this.sipTimer = 2 + Math.random() * 4;

    this.noseBleedLevel = 0;
    this.bruises = new Array();
    this.animPhase = Math.random() * Math.PI * 2;
    this.velocity = new THREE.Vector3();

    this.wanderTarget = options.spot || this.pickActivitySpot();
    this.wanderWait = 3 + Math.random() * 5;

    this.root = new THREE.Group();
    this.root.position.copy(position);
    this.root.scale.setScalar(isFem ? 0.93 : arch.scale);
    this.scene.add(this.root);

    this.initFaceCanvas();
    this.buildDetailedHuman();
    this.createSpeechBubble();
  }

  pickActivitySpot() {
    if (this.activity === 'drink') {
      return new THREE.Vector3(-3.2 + Math.random() * 6.4, 0, -9.1 + Math.random() * 0.6);
    }
    if (this.activity === 'chat') {
      return Math.random() < 0.5
        ? new THREE.Vector3(6.5 + Math.random() * 2.2, 0, -4.5 + Math.random() * 5.5)
        : new THREE.Vector3(-6.5 - Math.random() * 2.2, 0, -2.5 + Math.random() * 5.5);
    }
    return new THREE.Vector3(-3.8 + Math.random() * 7.6, 0, -4.5 + Math.random() * 5.5);
  }

  setMood(newMood) {
    if (this.mood !== newMood) {
      this.mood = newMood;
      this.redrawFace();
    }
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

  // Живая мимика и гримасы в зависимости от настроения (улыбка, злость, испуг, боль) + синяки и кровь
  redrawFace() {
    const ctx = this.faceCtx;
    const w = 512, h = 512;
    const isFem = this.gender === 'female';

    ctx.fillStyle = this.skinColor;
    ctx.fillRect(0, 0, w, h);

    // Светотень скул, носа и подбородка
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.48, 55, w * 0.5, h * 0.5, 255);
    grad.addColorStop(0, 'rgba(255,235,220,0.16)');
    grad.addColorStop(1, 'rgba(60,25,14,0.34)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (isFem) {
      ctx.fillStyle = 'rgba(235, 90, 120, 0.22)';
      ctx.beginPath();
      ctx.arc(172, 275, 36, 0, Math.PI * 2);
      ctx.arc(340, 275, 36, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.archetype.type === 'bouncer' || this.archetype.type === 'boxer') {
      ctx.fillStyle = 'rgba(24, 16, 12, 0.24)';
      ctx.beginPath();
      ctx.ellipse(256, 368, 92, 72, 0, 0, Math.PI);
      ctx.fill();
    }

    // Брови меняют форму от настроения!
    ctx.strokeStyle = isFem ? '#2c1a12' : '#1b110b';
    ctx.lineWidth = isFem ? 9 : 15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (this.mood === 'angry') {
      // Злой прищур: брови сведены к переносице
      ctx.moveTo(150, 182);
      ctx.lineTo(226, 212);
      ctx.moveTo(362, 182);
      ctx.lineTo(286, 212);
    } else if (this.mood === 'scared' || this.mood === 'pain') {
      // Испуг / боль: домиком вверх
      ctx.moveTo(152, 206);
      ctx.lineTo(224, 182);
      ctx.moveTo(360, 206);
      ctx.lineTo(288, 182);
    } else {
      // Спокойное / весёлое настроение
      ctx.moveTo(154, 194);
      ctx.quadraticCurveTo(188, 180, 224, 192);
      ctx.moveTo(358, 194);
      ctx.quadraticCurveTo(324, 180, 288, 192);
    }
    ctx.stroke();

    // Гримаса рта на текстуре (улыбка, злой оскал, крик боли)
    ctx.lineWidth = 8;
    ctx.strokeStyle = isFem ? '#be123c' : '#7f2d2d';
    ctx.fillStyle = isFem ? '#e11d48' : '#9e4747';
    ctx.beginPath();
    if (this.mood === 'happy') {
      ctx.arc(256, 338, 34, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (this.mood === 'angry') {
      // Злой оскал с зубами
      ctx.fillStyle = '#3f0d12';
      ctx.roundRect(216, 342, 80, 22, 8);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(222, 345, 68, 7);
    } else if (this.mood === 'pain' || this.mood === 'scared') {
      ctx.fillStyle = '#3b0712';
      ctx.ellipse(256, 354, 24, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.moveTo(226, 352);
      ctx.quadraticCurveTo(256, 358, 286, 352);
      ctx.stroke();
    }

    // Травмы: гематомы и кровь из носа
    if (this.goreEnabled) {
      for (const b of this.bruises) {
        const bg = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, b.r);
        bg.addColorStop(0, 'rgba(36, 10, 52, 0.9)');
        bg.addColorStop(0.55, 'rgba(98, 20, 62, 0.6)');
        bg.addColorStop(0.85, 'rgba(130, 95, 30, 0.25)');
        bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (this.noseBleedLevel > 0) {
        ctx.strokeStyle = 'rgba(175, 8, 8, 0.95)';
        ctx.lineWidth = 5 + this.noseBleedLevel * 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(244, 294);
        ctx.quadraticCurveTo(241, 325, 245, 348 + this.noseBleedLevel * 35);
        ctx.stroke();
        if (this.noseBleedLevel > 0.35) {
          ctx.beginPath();
          ctx.moveTo(268, 294);
          ctx.quadraticCurveTo(272, 330, 266, 358 + this.noseBleedLevel * 45);
          ctx.stroke();
        }
      }
    }
    this.faceTex.needsUpdate = true;
  }

  buildDetailedHuman() {
    const isFem = this.gender === 'female';
    const skinMat = new THREE.MeshStandardMaterial({ color: this.skinColor, roughness: 0.54 });
    const faceMat = new THREE.MeshStandardMaterial({ map: this.faceTex, roughness: 0.52 });
    const topMat = new THREE.MeshStandardMaterial({ color: this.topColor, roughness: 0.72 });
    const bottomMat = new THREE.MeshStandardMaterial({ color: isFem ? 0x1e293b : 0x111827, roughness: 0.82 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: isFem ? 0xf8fafc : 0xd1d5db, roughness: 0.45 });
    const hairMat = new THREE.MeshStandardMaterial({ color: this.hairColor, roughness: 0.82 });

    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 0.95, 0);
    this.root.add(this.pelvis);

    const hipMesh = new THREE.Mesh(new THREE.CapsuleGeometry(isFem ? 0.148 : 0.14, isFem ? 0.165 : 0.13, 8, 16), bottomMat);
    hipMesh.rotation.z = Math.PI / 2;
    this.pelvis.add(hipMesh);

    this.leftLeg = this.createLimb(bottomMat, shoeMat, isFem ? -0.1 : -0.11, isFem);
    this.rightLeg = this.createLimb(bottomMat, shoeMat, isFem ? 0.1 : 0.11, isFem);
    this.pelvis.add(this.leftLeg.hip, this.rightLeg.hip);

    this.spine = new THREE.Group();
    this.spine.position.set(0, 0.06, 0);
    this.pelvis.add(this.spine);

    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(isFem ? 0.152 : 0.19, 0.34, 10, 18), topMat);
    chest.position.y = 0.25;
    chest.scale.set(isFem ? 1.02 : 1.18, 1, isFem ? 0.74 : 0.8);
    this.spine.add(chest);

    if (isFem) {
      [-1, 1].forEach((s) => {
        const bust = new THREE.Mesh(new THREE.SphereGeometry(0.078, 14, 14), topMat);
        bust.position.set(s * 0.068, 0.31, 0.105);
        this.spine.add(bust);
      });
    }

    this.neckGroup = new THREE.Group();
    this.neckGroup.position.set(0, 0.5, 0);
    this.spine.add(this.neckGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(isFem ? 0.052 : 0.066, isFem ? 0.062 : 0.078, 0.12, 14), skinMat);
    neck.position.y = 0.05;
    this.neckGroup.add(neck);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.11, 0);
    this.neckGroup.add(this.headGroup);
    this.headAnchor = this.headGroup;

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.132, 24, 24), faceMat);
    skull.position.set(0, 0.14, 0);
    skull.scale.set(isFem ? 0.88 : 0.93, 1.06, 0.98);
    skull.rotation.y = -Math.PI / 2;
    this.headGroup.add(skull);

    this.jawGroup = new THREE.Group();
    this.jawGroup.position.set(0, 0.09, 0.02);
    this.headGroup.add(this.jawGroup);

    const chin = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 14), skinMat);
    chin.scale.set(isFem ? 0.85 : 1.0, 0.85, 1.15);
    chin.position.set(0, -0.025, 0.045);
    this.jawGroup.add(chin);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(isFem ? 0.018 : 0.024, 0.05, 10), skinMat);
    nose.position.set(0, 0.135, 0.132);
    nose.rotation.x = 0.35;
    this.headGroup.add(nose);

    this.eyelids = new Array();
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), skinMat);
      ear.scale.set(0.45, 1.1, 0.8);
      ear.position.set(side * 0.12, 0.14, 0);
      this.headGroup.add(ear);

      const eyeWhite = new THREE.Mesh(
        new THREE.SphereGeometry(0.021, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.15 })
      );
      eyeWhite.position.set(side * 0.042, 0.165, 0.11);

      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.011, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0x111827 })
      );
      pupil.position.set(0, 0, 0.014);
      eyeWhite.add(pupil);

      const eyelid = new THREE.Mesh(
        new THREE.SphereGeometry(0.0225, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        skinMat
      );
      eyelid.rotation.x = -Math.PI * 0.45;
      eyeWhite.add(eyelid);
      this.eyelids.push(eyelid);

      this.headGroup.add(eyeWhite);
    });

    this.buildHair(hairMat, isFem);

    const shoulderX = isFem ? 0.205 : 0.255;
    this.leftArm = this.createArm(topMat, skinMat, -shoulderX, isFem);
    this.rightArm = this.createArm(topMat, skinMat, shoulderX, isFem);
    this.spine.add(this.leftArm.shoulder, this.rightArm.shoulder);

    // Если человек пьёт коктейль — даём ему бокал в правую руку!
    if (this.activity === 'drink') {
      const cocktail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.026, 0.11, 12),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 })
      );
      cocktail.position.set(0, -0.32, 0.04);
      this.rightArm.elbow.add(cocktail);
      this.cocktailMesh = cocktail;
    }
  }

  buildHair(hairMat, isFem) {
    if (isFem) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.138, 18, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
      cap.position.set(0, 0.15, -0.01);
      this.headGroup.add(cap);
      if (this.hairStyle % 2 === 0) {
        const backHair = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.155, 0.34, 14), hairMat);
        backHair.position.set(0, 0.01, -0.045);
        this.headGroup.add(backHair);
      } else {
        const ponytail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 12), hairMat);
        ponytail.position.set(0, 0.14, -0.16);
        ponytail.rotation.x = -2.4;
        this.headGroup.add(ponytail);
      }
    } else if (this.hairStyle !== 3) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.138, 18, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
      cap.position.set(0, 0.15, -0.01);
      this.headGroup.add(cap);
    }
  }

  createLimb(pantsMat, shoeMat, offsetX, isFem) {
    const hip = new THREE.Group();
    hip.position.set(offsetX, -0.04, 0);
    const r = isFem ? 0.062 : 0.075;
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(r, 0.34, 8, 12), pantsMat);
    thigh.position.y = -0.2;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.82, 0.34, 8, 12), pantsMat);
    shin.position.y = -0.2;
    knee.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.065, 0.21), shoeMat);
    shoe.position.set(0, -0.41, 0.04);
    knee.add(shoe);

    return { hip, knee };
  }

  createArm(shirtMat, skinMat, offsetX, isFem) {
    const shoulder = new THREE.Group();
    shoulder.position.set(offsetX, 0.43, 0);
    const r = isFem ? 0.044 : 0.056;
    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(r, 0.22, 8, 12), shirtMat);
    upperArm.position.y = -0.13;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.27;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.86, 0.22, 8, 12), skinMat);
    forearm.position.y = -0.13;
    elbow.add(forearm);

    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.09, 0.092), skinMat);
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
    this.bubbleSprite.scale.set(1.55, 0.38, 1);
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

  // Реакция на шлепок по заду!
  onButtSlap(allNpcs) {
    if (this.state === 'knocked') return;
    this.spineVel.x = -12;
    this.neckVel.x = 10;
    this.mouthTimer = 0.8;

    // Если девушку в компании с парнем шлёпнули по заду — её парень сразу начинает жёстко бычить!
    if (this.gender === 'female' && this.partner && !this.partner.leftClub && this.partner.state !== 'knocked') {
      this.setMood('scared');
      this.say('Ой! Лёша, он меня по заду шлёпнул!', true);
      this.partner.setMood('angry');
      this.partner.isAlly = false;
      this.partner.state = 'fight';
      this.partner.target = 'player';
      this.partner.say('Ты чё мою девушку лапаешь?! Щас ляжешь!');
      return;
    }

    if (this.gender === 'female') {
      if (Math.random() < 0.55) {
        this.setMood('angry');
        this.state = 'fight';
        this.target = 'player';
        this.say('Нахал! Щас по роже получишь!', true);
      } else {
        this.setMood('scared');
        this.state = 'leave';
        this.say('Фу, извращенец! Я ухожу!', true);
      }
    } else {
      // Парень может возмутиться и полезть в драку или растеряться
      this.setMood('angry');
      this.state = 'fight';
      this.target = 'player';
      this.say('Ты чё берега попутал?! За такое бьют!');
    }
  }

  // Удар головой об стол или барную стойку, когда игрок держит NPC за голову
  slamAgainstTable(tablePos) {
    this.neckVel.x = 22;
    this.spineVel.x = 16;
    this.bruises.push({ x: 256, y: 145, r: 48 });
    this.noseBleedLevel = Math.min(1.0, this.noseBleedLevel + 0.45);
    this.setMood('pain');
    this.audio.playPunch('uppercut', 1.0);
    this.say('ААА! Башкой об стол!!', true, 2.5);
    this.hp -= 45;
    this.grabbedByHand = null;
    this.knockDown(true);
  }

  // Реакция на удары (включая уходящих к выходу и лежачих!)
  takeHit({ damage, isHeadshot, isSlap, isButtSlap, punchType = 'jab', attacker, hitLocalPoint, hitDirection, allNpcs }) {
    if (isButtSlap && attacker === 'player') {
      this.onButtSlap(allNpcs);
      return;
    }

    // Если человек уже уходит к выходу — его всё равно можно бить и сбить с ног!
    if (this.state === 'leave') {
      this.state = 'fight';
      this.target = attacker;
      this.setMood('pain');
    }

    if (this.state === 'knocked') {
      this.knockedTimer = Math.min(8.0, this.knockedTimer + 1.8);
      this.neckVel.x = (Math.random() - 0.5) * 16;
      this.neckVel.y = (Math.random() - 0.5) * 16;
      this.mouthTimer = 0.7;
      this.bruises.push({ x: 180 + Math.random() * 150, y: 180 + Math.random() * 140, r: 28 });
      this.noseBleedLevel = Math.min(1.0, this.noseBleedLevel + 0.25);
      this.setMood('pain');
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
    this.setMood('angry');

    // Вся компания / парень заступаются за своего!
    if (attacker === 'player' && Array.isArray(allNpcs)) {
      for (const friend of allNpcs) {
        if (friend !== this && !friend.leftClub && friend.state !== 'knocked') {
          const sameGang = this.groupId && friend.groupId === this.groupId;
          const defendGirl = this.gender === 'female' && friend.gender === 'male' && friend.root.position.distanceTo(this.root.position) < 6.5;
          if (sameGang || defendGirl) {
            friend.isAlly = false;
            friend.state = 'fight';
            friend.target = 'player';
            friend.setMood('angry');
            friend.say(this.gender === 'female' ? 'Эй, девушку не трогай!' : 'Наших бьют! Впрягаемся!');
          }
        }
      }
    }

    const force = Math.min(2.4, damage / 15);
    if (isHeadshot) {
      if (punchType === 'uppercut') this.neckVel.x = -18 * force;
      else if (punchType === 'hook' || isSlap) {
        this.neckVel.y = (Math.random() < 0.5 ? 1 : -1) * 20 * force;
        this.neckVel.z = 10 * force;
      } else {
        this.neckVel.x = -14 * force;
        this.neckVel.y = (Math.random() - 0.5) * 9 * force;
      }

      const fx = hitLocalPoint ? THREE.MathUtils.clamp(256 + hitLocalPoint.x * 750, 120, 392) : (210 + Math.random() * 90);
      const fy = hitLocalPoint ? THREE.MathUtils.clamp(260 - hitLocalPoint.y * 750, 140, 390) : (200 + Math.random() * 90);
      this.bruises.push({ x: fx, y: fy, r: isSlap ? 46 : (24 + Math.min(36, damage * 0.9)) });

      if (punchType === 'uppercut' || punchType === 'jab' || damage > 20) {
        this.noseBleedLevel = Math.min(1.0, this.noseBleedLevel + 0.35 + damage * 0.015);
      }
      this.redrawFace();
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
      this.setMood('scared');
      this.say('Ай! Помогите!', true);
    } else {
      const phrases = isSlap ? ['Ты кому леща дал?!', 'За леща ответишь!'] : ['Ай, нос разбил!', 'Держись, щас прилетит!'];
      this.say(phrases.at(Math.floor(Math.random() * phrases.length)), true);
    }
  }

  knockDown(hardImpact = false) {
    this.state = 'knocked';
    this.isBlocking = false;
    this.painFoldTimer = 0;
    this.knockedTimer = hardImpact ? 5.5 : 4.0;
    this.pelvis.position.y = 0.24;
    this.root.rotation.x = -Math.PI / 2;
    this.leftLeg.hip.rotation.x = 0.65;
    this.leftLeg.knee.rotation.x = 1.1;
    this.rightLeg.hip.rotation.x = 0.35;
    this.rightLeg.knee.rotation.x = 0.7;
    this.spine.rotation.x = 0.25;
    this.setMood('pain');

    if (hardImpact) {
      this.bruises.push({ x: 256, y: 150, r: 42 });
      this.noseBleedLevel = Math.min(1.0, this.noseBleedLevel + 0.35);
      this.redrawFace();
    }
    this.say('Всё, я в ауте...', true, 3.0);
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
    this.setMood('happy');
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

    // Моргание и открывание рта
    if (this.state === 'knocked') {
      this.blinkAmount = 0.85;
    } else {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        this.blinkAmount = 1.0;
        if (this.blinkTimer <= -0.14) {
          this.blinkAmount = 0;
          this.blinkTimer = 1.8 + Math.random() * 3.2;
        }
      }
    }
    for (const lid of this.eyelids) {
      lid.rotation.x = -Math.PI * 0.45 + this.blinkAmount * 0.65;
    }

    if (this.mouthTimer > 0) {
      this.mouthTimer -= dt;
      this.mouthOpen = 0.25 + Math.abs(Math.sin(this.animPhase * 2.2)) * 0.28;
    } else {
      this.mouthOpen *= 0.8;
    }
    this.jawGroup.rotation.x = this.mouthOpen;

    // Пружинная физика шеи и позвоночника
    this.neckVel.addScaledVector(this.neckRot, -65 * dt);
    this.neckVel.multiplyScalar(0.8);
    this.neckRot.addScaledVector(this.neckVel, dt);
    this.neckGroup.rotation.set(this.neckRot.x, this.neckRot.y, this.neckRot.z);

    if (this.painFoldTimer > 0) {
      this.painFoldTimer -= dt;
      this.spineRot.x = THREE.MathUtils.lerp(this.spineRot.x, 0.72, 10 * dt);
    } else {
      this.spineVel.addScaledVector(this.spineRot, -55 * dt);
      this.spineVel.multiplyScalar(0.8);
      this.spineRot.addScaledVector(this.spineVel, dt);
    }
    this.spine.rotation.x = this.spineRot.x;

    // Если игрок держит этого человека за голову — он тащится за рукой игрока!
    if (this.grabbedByHand) {
      const hp = new THREE.Vector3();
      this.grabbedByHand.ctrl.getWorldPosition(hp);
      this.root.position.set(hp.x, Math.max(0, hp.y - 1.55), hp.z);
      this.spineRot.x = 0.55;
      return;
    }

    this.root.position.addScaledVector(this.velocity, dt);
    this.velocity.multiplyScalar(0.85);
    this.root.position.x = THREE.MathUtils.clamp(this.root.position.x, this.bounds.minX, this.bounds.maxX);
    this.root.position.z = THREE.MathUtils.clamp(this.root.position.z, this.bounds.minZ, this.bounds.maxZ);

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
      this.pelvis.position.y = 0.91 + Math.abs(limp) * 0.04;
      this.leftLeg.hip.rotation.x = limp * 0.35;
      this.rightLeg.hip.rotation.x = -limp * 0.2;
      return;
    }

    if (this.isAlly) {
      this.allyTimer -= dt;
      if (this.allyTimer <= 0) { this.isAlly = false; this.state = 'wander'; }
      const enemy = allNpcs.find((n) => n !== this && !n.leftClub && n.state === 'fight' && n.target === 'player');
      if (enemy) { this.state = 'fight'; this.target = enemy; }
      else {
        const dir = new THREE.Vector3().subVectors(playerPos, this.root.position).setY(0);
        if (dir.length() > 1.65) {
          dir.normalize();
          this.root.position.addScaledVector(dir, this.baseSpeed * 0.9 * dt);
          this.root.lookAt(playerPos.x, 0, playerPos.z);
          this.animateWalk();
        } else { this.animateBoxerGuard(); }
        return;
      }
    }

    // Отдых в клубе: 4 разных танца, питьё коктейлей у бара или общение в компании
    if (this.state === 'wander') {
      const brawl = allNpcs.find((n) => n !== this && !n.leftClub && n.state === 'fight' && n.root.position.distanceTo(this.root.position) < 4.5);
      if (brawl && this.gender === 'male' && Math.random() < (this.chaosMode === 'high' ? 0.012 : 0.004)) {
        this.state = 'fight';
        this.target = Math.random() < 0.65 ? 'player' : brawl;
        this.setMood('angry');
        this.say(this.target === 'player' ? 'Эй, наших не трогай!' : 'Замес! Я в деле!');
        return;
      }

            const toSpot = new THREE.Vector3().subVectors(this.wanderTarget, this.root.position).setY(0);
      if (toSpot.length() > 0.65) {
        toSpot.normalize();
        this.root.position.addScaledVector(toSpot, 1.15 * dt);
        this.root.lookAt(this.wanderTarget.x, 0, this.wanderTarget.z);
        const s = Math.sin(this.animPhase * 0.6);
        this.leftLeg.hip.rotation.x = s * 0.35;
        this.rightLeg.hip.rotation.x = -s * 0.35;
      } else {
        this.leftLeg.hip.rotation.x *= 0.85;
        this.rightLeg.hip.rotation.x *= 0.85;

        if (this.activity === 'drink') {
          // Стоит у бара и подносит коктейль ко рту
          this.root.lookAt(this.root.position.x, 0, -11);
          this.sipTimer -= dt;
          if (this.sipTimer < 1.2) {
            this.rightArm.shoulder.rotation.x = -1.6;
            this.rightArm.elbow.rotation.x = -2.1;
            if (this.sipTimer <= 0) this.sipTimer = 4 + Math.random() * 4;
          } else {
            this.rightArm.shoulder.rotation.x = -0.4;
            this.rightArm.elbow.rotation.x = -1.1;
          }
        } else if (this.activity === 'chat' && this.partner && !this.partner.leftClub) {
          // Разговаривает с партнёром из своей компании и жестикулирует
          this.root.lookAt(this.partner.root.position.x, 0, this.partner.root.position.z);
          this.leftArm.shoulder.rotation.x = -0.5 + Math.sin(this.animPhase * 1.5) * 0.25;
          this.leftArm.elbow.rotation.x = -1.3;
          if (Math.random() < 0.004) this.mouthTimer = 0.7;
        } else {
          // 4 разных стиля танцев
          this.animateDistinctDance();
        }

        this.wanderWait -= dt;
        if (this.wanderWait <= 0 && !this.groupId) {
          this.wanderTarget = this.pickActivitySpot();
          this.wanderWait = 5 + Math.random() * 6;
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
        this.spine.rotation.z = 0.24 * this.dodgeDir;
      } else {
        this.spine.rotation.z *= 0.85;
        if (Math.random() < 0.016 * this.skill) {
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
          this.attackCooldown = 1.0 + Math.random() * 0.85;
          this.executeBoxerCombo(onHitPlayer, toTarget, allNpcs);
        }
      }
    }
  }

  animateDistinctDance() {
    const t = this.animPhase;
    if (this.danceStyle === 0) {
      this.pelvis.position.y = 0.93 + Math.abs(Math.sin(t * 2)) * 0.05;
      this.leftArm.shoulder.rotation.set(-2.6 + Math.sin(t * 2) * 0.3, 0, 0.3);
      this.rightArm.shoulder.rotation.set(-2.6 - Math.sin(t * 2) * 0.3, 0, -0.3);
    } else if (this.danceStyle === 1) {
      this.spine.rotation.z = Math.sin(t) * 0.16;
      this.spine.rotation.y = Math.cos(t * 0.5) * 0.25;
      this.leftArm.shoulder.rotation.x = -0.8;
      this.leftArm.elbow.rotation.x = -1.5;
      this.rightArm.shoulder.rotation.x = -0.8;
      this.rightArm.elbow.rotation.x = -1.5;
    } else if (this.danceStyle === 2) {
      this.neckRot.x = Math.sin(t * 2) * 0.22;
      this.leftArm.shoulder.rotation.x = -1.1 + Math.sin(t * 2) * 0.5;
      this.rightArm.shoulder.rotation.x = -1.1 - Math.sin(t * 2) * 0.5;
    } else {
      this.leftLeg.hip.rotation.x = Math.sin(t) * 0.2;
      this.rightLeg.hip.rotation.x = -Math.sin(t) * 0.2;
      this.spine.rotation.z = Math.sin(t) * 0.08;
    }
  }

  executeBoxerCombo(onHitPlayer, dir, allNpcs) {
    const roll = Math.random();
    const punchType = roll < 0.32 ? 'jab' : (roll < 0.62 ? 'cross' : (roll < 0.84 ? 'hook' : 'uppercut'));

    if (punchType === 'jab') {
      this.leftArm.shoulder.rotation.x = -1.55;
      this.leftArm.elbow.rotation.x = -0.15;
    } else if (punchType === 'cross') {
      this.rightArm.shoulder.rotation.x = -1.65;
      this.rightArm.elbow.rotation.x = -0.15;
      this.spine.rotation.y = -0.35;
    } else if (punchType === 'hook') {
      this.rightArm.shoulder.rotation.set(-1.35, 0.4, -0.75);
      this.rightArm.elbow.rotation.x = -1.25;
      this.spine.rotation.y = -0.5;
    } else {
      this.rightArm.shoulder.rotation.x = -1.85;
      this.rightArm.elbow.rotation.x = -1.45;
      this.pelvis.position.y = 0.88;
    }

    setTimeout(() => {
      if (this.spine) {
        this.spine.rotation.y = 0;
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
      this.target.takeHit({ damage: dmg, isHeadshot: true, isSlap: false, punchType, attacker: this, hitDirection: dir, allNpcs });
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
      this.leftArm.shoulder.rotation.set(-1.35, -0.25, 0.2);
      this.leftArm.elbow.rotation.x = -2.15;
      this.rightArm.shoulder.rotation.set(-1.35, 0.25, -0.2);
      this.rightArm.elbow.rotation.x = -2.15;
    } else {
      this.leftArm.shoulder.rotation.set(-0.85 + bob, -0.15, 0.1);
      this.leftArm.elbow.rotation.x = -1.85;
      this.rightArm.shoulder.rotation.set(-0.75 - bob, 0.15, -0.1);
      this.rightArm.elbow.rotation.x = -1.95;
    }
  }
}

