import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import * as CANNON from 'cannon-es';
import gsap from 'gsap';

class Game {
  constructor() {
    this.canvas = document.querySelector('#game-canvas');
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });

    // Physics
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    this.bots = [];
    this.bullets = [];

    // State
    this.isGameRunning = false;
    this.controls = null;
    this.keys = {};
    this.score = 0;
    this.health = 100;

    this.init();
    this.setupLights();
    this.setupEnvironment();
    this.setupPhysics();
    this.setupUI();
    this.handleResize();
    this.animate();
  }

  init() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.background = new THREE.Color('#87ceeb');
    this.scene.fog = new THREE.Fog('#87ceeb', 20, 100);

    this.camera.position.set(0, 2, 8);
    this.controls = new PointerLockControls(this.camera, document.body);

    window.addEventListener('keydown', (e) => this.keys[e.code] = true);
    window.addEventListener('keyup', (e) => this.keys[e.code] = false);

    document.addEventListener('mousedown', (e) => {
      if (this.isGameRunning && this.controls.isLocked && e.button === 0) {
        this.shoot();
      }
    });

    // Mobile/Esc handling
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.isGameRunning) {
        this.controls.unlock();
      }
    });
  }

  setupLights() {
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambientLight);

    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(50, 100, 50);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -100;
    sun.shadow.camera.right = 100;
    sun.shadow.camera.top = 100;
    sun.shadow.camera.bottom = -100;
    this.scene.add(sun);
  }

  setupEnvironment() {
    // Ground Texture
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#7cfc00';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#6ab04c';
    for (let i = 0; i < 1000; i++) {
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
    }
    const groundTex = new THREE.CanvasTexture(canvas);
    groundTex.wrapS = THREE.RepeatWrapping;
    groundTex.wrapT = THREE.RepeatWrapping;
    groundTex.repeat.set(50, 50);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1000, 1000),
      new THREE.MeshStandardMaterial({ map: groundTex })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Some Buildings
    for (let i = 0; i < 15; i++) {
      const h = 5 + Math.random() * 15;
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(10, h, 10),
        new THREE.MeshStandardMaterial({ color: 0x95a5a6 })
      );
      b.position.set(Math.random() * 160 - 80, h / 2, Math.random() * 160 - 80);
      b.castShadow = true;
      b.receiveShadow = true;
      this.scene.add(b);

      // Add to physics
      const bBody = new CANNON.Body({
        type: CANNON.Body.STATIC,
        shape: new CANNON.Box(new CANNON.Vec3(5, h / 2, 5)),
        position: new CANNON.Vec3(b.position.x, b.position.y, b.position.z)
      });
      this.world.addBody(bBody);
    }

    // Skybox (Procedural)
    const skyGeom = new THREE.SphereGeometry(500, 32, 32);
    const skyMat = new THREE.MeshBasicMaterial({ color: 0x87ceeb, side: THREE.BackSide });
    this.scene.add(new THREE.Mesh(skyGeom, skyMat));
  }

  setupPhysics() {
    const groundBody = new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Plane(),
    });
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(groundBody);

    this.playerBody = new CANNON.Body({
      mass: 1,
      shape: new CANNON.Sphere(0.5),
      position: new CANNON.Vec3(0, 5, 0),
      fixedRotation: true,
      linearDamping: 0.9
    });
    this.world.addBody(this.playerBody);
  }

  createChicken(isMenu = false) {
    const group = new THREE.Group();

    // Body
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 32, 32),
      new THREE.MeshStandardMaterial({ color: 0xffffff })
    );
    body.scale.set(1, 1.1, 1);
    body.castShadow = true;
    group.add(body);

    // Beak
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.1, 0.25, 32),
      new THREE.MeshStandardMaterial({ color: 0xffa500 })
    );
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0, 0.5);
    group.add(beak);

    // Eyes
    const eyeGeom = new THREE.SphereGeometry(0.06, 16, 16);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
    const e1 = new THREE.Mesh(eyeGeom, eyeMat);
    e1.position.set(-0.18, 0.25, 0.42);
    group.add(e1);
    const e2 = new THREE.Mesh(eyeGeom, eyeMat);
    e2.position.set(0.18, 0.25, 0.42);
    group.add(e2);

    // Comb
    const comb = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.3, 0.4),
      new THREE.MeshStandardMaterial({ color: 0xff0000 })
    );
    comb.position.set(0, 0.6, 0);
    group.add(comb);

    if (!isMenu) {
      // Legs
      const legGeom = new THREE.CylinderGeometry(0.03, 0.03, 0.4);
      const legMat = new THREE.MeshStandardMaterial({ color: 0xffa500 });
      const l1 = new THREE.Mesh(legGeom, legMat);
      l1.position.set(-0.2, -0.6, 0);
      group.add(l1);
      const l2 = new THREE.Mesh(legGeom, legMat);
      l2.position.set(0.2, -0.6, 0);
      group.add(l2);
    }

    return group;
  }

  setupUI() {
    const btnPlayOffline = document.getElementById('btn-play-offline');
    const btnShop = document.getElementById('btn-shop');
    const mainMenu = document.getElementById('main-menu');
    const shopMenu = document.getElementById('shop-menu');
    const gameHud = document.getElementById('game-hud');
    const btnShopBack = document.getElementById('btn-shop-back');

    const btnPlayMulti = document.getElementById('btn-play-multi');
    const serversMenu = document.getElementById('servers-menu');
    const btnServersBack = document.getElementById('btn-servers-back');

    btnPlayOffline.addEventListener('click', () => {
      mainMenu.classList.remove('active');
      gameHud.classList.add('active');
      this.isGameRunning = true;
      this.spawnBots();
      this.setupPlayerGun();
      this.controls.lock();
    });

    btnPlayMulti.addEventListener('click', () => {
      mainMenu.classList.remove('active');
      serversMenu.classList.add('active');
    });

    btnServersBack.addEventListener('click', () => {
      serversMenu.classList.remove('active');
      mainMenu.classList.add('active');
    });

    btnShop.addEventListener('click', () => {
      mainMenu.classList.remove('active');
      shopMenu.classList.add('active');
    });

    btnShopBack.addEventListener('click', () => {
      shopMenu.classList.remove('active');
      mainMenu.classList.add('active');
    });

    this.controls.addEventListener('unlock', () => {
      if (this.isGameRunning) {
        mainMenu.classList.add('active');
        gameHud.classList.remove('active');
      }
    });

    // Menu preview chicken
    this.menuChicken = this.createChicken(true);
    this.menuChicken.position.set(0, 0.5, 3);
    this.scene.add(this.menuChicken);
  }

  setupPlayerGun() {
    if (this.playerGun) this.scene.remove(this.playerGun);
    this.playerGun = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.25, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x333333 })
    );
    this.playerGun.add(body);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x222222 })
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = 0.5;
    this.playerGun.add(barrel);

    this.playerGun.position.set(0.4, -0.3, -0.5);
    this.camera.add(this.playerGun);
    this.scene.add(this.camera);
  }

  spawnBots() {
    this.bots.forEach(b => {
      this.scene.remove(b.mesh);
      this.world.removeBody(b.body);
    });
    this.bots = [];

    for (let i = 0; i < 15; i++) {
      const mesh = this.createChicken();
      const body = new CANNON.Body({
        mass: 1,
        shape: new CANNON.Sphere(0.5),
        position: new CANNON.Vec3(Math.random() * 100 - 50, 2, Math.random() * 100 - 50),
        fixedRotation: true
      });
      this.world.addBody(body);
      this.scene.add(mesh);
      this.bots.push({ mesh, body, health: 100, lastDmg: 0 });
    }
  }

  shoot() {
    const bulletMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffff00 })
    );
    bulletMesh.position.copy(this.camera.position);

    const direction = new THREE.Vector3();
    this.camera.getWorldDirection(direction);

    const bulletBody = new CANNON.Body({
      mass: 0.1,
      shape: new CANNON.Sphere(0.1),
      position: new CANNON.Vec3(this.camera.position.x, this.camera.position.y, this.camera.position.z)
    });
    bulletBody.velocity.set(direction.x * 100, direction.y * 100, direction.z * 100);
    bulletBody.collisionFilterGroup = 2; // Bullets
    bulletBody.collisionFilterMask = 1; // Wall/Chickens

    this.world.addBody(bulletBody);
    this.scene.add(bulletMesh);
    this.bullets.push({ mesh: bulletMesh, body: bulletBody, time: 0 });

    // Gun kick
    gsap.fromTo(this.playerGun.position, { z: -0.5 }, { z: -0.3, duration: 0.05, yoyo: true, repeat: 1 });

    // Check hit immediately with raycast for better feel
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const intersects = ray.intersectObjects(this.bots.map(b => b.mesh), true);

    if (intersects.length > 0) {
      const hitObj = intersects[0].object;
      let botMesh = hitObj;
      while (botMesh.parent && botMesh.parent.type !== 'Scene') botMesh = botMesh.parent;

      const bot = this.bots.find(b => b.mesh === botMesh);
      if (bot) {
        bot.health -= 35;
        this.showHitEffect(intersects[0].point);
        if (bot.health <= 0) this.killBot(bot);
      }
    }
  }

  showHitEffect(pos) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.15), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
    p.position.copy(pos);
    this.scene.add(p);
    gsap.to(p.scale, { x: 0, y: 0, z: 0, duration: 0.3, onComplete: () => this.scene.remove(p) });
  }

  killBot(bot) {
    this.score += 100;
    this.addToKillFeed("YOU KILLED A CHICKEN!");
    this.scene.remove(bot.mesh);
    this.world.removeBody(bot.body);
    this.bots = this.bots.filter(b => b !== bot);

    // Respawn
    setTimeout(() => {
      if (this.isGameRunning) this.spawnSingleBot();
    }, 3000);
  }

  spawnSingleBot() {
    const mesh = this.createChicken();
    const body = new CANNON.Body({
      mass: 1,
      shape: new CANNON.Sphere(0.5),
      position: new CANNON.Vec3(Math.random() * 100 - 50, 10, Math.random() * 100 - 50),
      fixedRotation: true
    });
    this.world.addBody(body);
    this.scene.add(mesh);
    this.bots.push({ mesh, body, health: 100 });
  }

  addToKillFeed(msg) {
    const feed = document.getElementById('kill-feed');
    const div = document.createElement('div');
    div.className = 'kill-msg';
    div.innerText = msg;
    feed.prepend(div);
    setTimeout(() => div.remove(), 4000);
  }

  updatePlayer() {
    if (!this.controls.isLocked) return;

    const speed = 15;
    const direction = new THREE.Vector3();
    const frontVector = new THREE.Vector3(0, 0, Number(this.keys['KeyS'] || 0) - Number(this.keys['KeyW'] || 0));
    const sideVector = new THREE.Vector3(Number(this.keys['KeyA'] || 0) - Number(this.keys['KeyD'] || 0), 0, 0);

    direction.subVectors(frontVector, sideVector).normalize().multiplyScalar(speed);
    direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.camera.rotation.y);

    this.playerBody.velocity.x = direction.x;
    this.playerBody.velocity.z = direction.z;

    if (this.keys['Space'] && Math.abs(this.playerBody.velocity.y) < 0.1) {
      this.playerBody.velocity.y = 8;
    }

    this.camera.position.set(
      this.playerBody.position.x,
      this.playerBody.position.y + 0.6,
      this.playerBody.position.z
    );
  }

  updateBots(dt) {
    this.bots.forEach(bot => {
      // Simple AI: Wander or Chase
      const dist = bot.body.position.distanceTo(this.playerBody.position);
      if (dist < 30) {
        const dir = new CANNON.Vec3().copy(this.playerBody.position).vsub(bot.body.position);
        dir.y = 0;
        dir.normalize();
        bot.body.velocity.x = dir.x * 5;
        bot.body.velocity.z = dir.z * 5;
        bot.mesh.lookAt(this.camera.position.x, bot.mesh.position.y, this.camera.position.z);
      } else {
        bot.body.velocity.x *= 0.9;
        bot.body.velocity.z *= 0.9;
      }

      bot.mesh.position.copy(bot.body.position);
      bot.mesh.quaternion.copy(bot.body.quaternion);
    });
  }

  updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.time += dt;
      b.mesh.position.copy(b.body.position);
      if (b.time > 1.5) {
        this.scene.remove(b.mesh);
        this.world.removeBody(b.body);
        this.bullets.splice(i, 1);
      }
    }
  }

  animate() {
    const dt = 1 / 60;
    this.world.step(dt);

    if (this.isGameRunning) {
      this.updatePlayer();
      this.updateBots(dt);
      this.updateBullets(dt);
    } else {
      if (this.menuChicken) this.menuChicken.rotation.y += 0.02;
    }

    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(() => this.animate());
  }

  handleResize() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }
}

new Game();
