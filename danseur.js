// Le danseur en arrière-plan. Tout ce qui se règle est ici.
import * as THREE from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';

const REGLAGES = {
  flou: 0.42,       // 0 = net, 0.4 = on devine, 1 = fantôme
  trainee: 0.10,    // secondes de rémanence derrière les gestes
  lumiere: 0.78,    // intensité maximale du squelette
  hasard: 1.0,      // 0 = mocap pure, 1 = un peu tordu, 2 = possédé
  vitesse: 0.9,
  imagesParSeconde: 30,
  hauteurRendu: 300 // pixels ; petit = léger
};

const fond = document.getElementById('fond');
const calme = matchMedia('(prefers-reduced-motion: reduce)');
const alea = (a, b) => a + Math.random() * (b - a);

try { await demarrer(); }
catch (e) { console.warn('Danseur 3D indisponible, image fixe à la place.', e); fond.classList.add('fixe'); }

async function demarrer() {
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
  r.setPixelRatio(1);
  const gltf = await new GLTFLoader().loadAsync('models/danseur.glb');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const corps = gltf.scene;
  corps.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  scene.add(corps);
  const cle = new THREE.DirectionalLight(0xfff4ea, 3.4); cle.position.set(-2.2, 2.6, 2.4);
  const contre = new THREE.DirectionalLight(0xffffff, 1.6); contre.position.set(2.5, 1.2, -2);
  scene.add(cle, contre, new THREE.AmbientLight(0xffffff, 0.12));
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 20);

  // --- animation : une danse au hasard, puis une autre
  const mixer = new THREE.AnimationMixer(corps);
  const danses = gltf.animations.map(a => mixer.clipAction(a));
  let danse = danses[Math.floor(alea(0, danses.length))], change = alea(5, 11), t = 0;
  danse.time = alea(0, 3); danse.play();
  let allure = 1, allureVisee = 1, prochainCoup = 2;

  // --- hasard : chaque articulation dérive à son rythme
  const derive = [['Head', .16], ['Neck1', .10], ['Spine', .07], ['Spine1', .08], ['LeftArm', .20], ['RightArm', .20],
    ['LeftForeArm', .22], ['RightForeArm', .22], ['LeftHand', .35], ['RightHand', .35]]
    .map(([n, a]) => ({ o: corps.getObjectByName(n), a, f: [alea(.25, .7), alea(.25, .7), alea(.25, .7)], p: [alea(0, 9), alea(0, 9), alea(0, 9)], q: new THREE.Quaternion(), pret: false }));
  const eu = new THREE.Euler(), dq = new THREE.Quaternion(), tete = new THREE.Vector3(), suivi = new THREE.Vector3(0, 1.3, 0);
  let sursaut = 0;

  function bouger(dt) {
    t += dt;
    if (t > change) {
      const autres = danses.filter(d => d !== danse), n = autres[Math.floor(alea(0, autres.length))];
      n.reset(); n.time = alea(0, n.getClip().duration); n.play(); danse.crossFadeTo(n, 1.1, false); danse = n; change = t + alea(5, 13);
    }
    if (t > prochainCoup) { // de temps en temps il ralentit, s'emballe ou sursaute
      const d = Math.random(); allureVisee = d < .2 ? .4 : d < .4 ? 1.35 : alea(.85, 1.1);
      if (d > .8) sursaut = 1; prochainCoup = t + alea(.8, 3);
    }
    allure += (allureVisee - allure) * Math.min(1, dt * 4); sursaut *= Math.exp(-dt * 7);
    for (const d of derive) if (d.pret) d.o.quaternion.copy(d.q); // on enlève l'ancien hasard
    mixer.update(dt * REGLAGES.vitesse * allure);
    const h = REGLAGES.hasard;
    for (const d of derive) {
      d.q.copy(d.o.quaternion); d.pret = true;
      const v = i => (Math.sin(t * d.f[i] * 6.28 + d.p[i]) + .5 * Math.sin(t * d.f[i] * 14.1 + d.p[i] * 2)) * d.a * h * (.6 + 1.6 * sursaut);
      d.o.quaternion.multiply(dq.setFromEuler(eu.set(v(0), v(1) * .7, v(2))));
    }
    corps.updateMatrixWorld(true);
    corps.getObjectByName('Spine1').getWorldPosition(tete);
    suivi.lerp(tete, 1 - Math.exp(-dt * 2.6));
  }

  // --- image : petit rendu -> flou -> traînée -> écran
  const cible = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  const net = cible(), f1 = cible(), f2 = cible(); let av = cible(), ap = cible();
  net.samples = 4; net.depthBuffer = true;
  const plan = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc2 = new THREE.Scene(), c2 = new THREE.Camera(); plan.frustumCulled = false; sc2.add(plan);
  const nuance = (frag, u) => new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;' + frag });
  const mFlou = nuance('uniform sampler2D a;uniform vec2 d;void main(){vec3 c=vec3(0.);float s=0.;for(int i=-7;i<=7;i++){float x=float(i)/3.2;float w=exp(-.5*x*x);c+=texture2D(a,v+d*float(i)).rgb*w;s+=w;}gl_FragColor=vec4(c/s,1.);}', { a: { value: null }, d: { value: new THREE.Vector2() } });
  const mTrace = nuance('uniform sampler2D a,b;uniform float k;void main(){gl_FragColor=vec4(mix(texture2D(b,v).rgb,texture2D(a,v).rgb,k),1.);}', { a: { value: null }, b: { value: null }, k: { value: 1 } });
  const mFin = nuance('uniform sampler2D a;uniform float g,t;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2))+t)*43758.5);}void main(){vec3 c=texture2D(a,v).rgb;c=c*c*1.5/(.35+c*1.25);c=pow(c,vec3(1./2.2))*g*vec3(1.,.95,.89);c+=(h(gl_FragCoord.xy)-.5)*.018;gl_FragColor=vec4(c,1.);}', { a: { value: null }, g: { value: REGLAGES.lumiere }, t: { value: 0 } });
  const passe = (m, out) => { plan.material = m; r.setRenderTarget(out); r.render(sc2, c2); };
  let W, H, neuf = true;
  function taille() {
    H = REGLAGES.hauteurRendu; W = Math.max(120, Math.round(H * innerWidth / innerHeight));
    r.setSize(W, H, false); for (const x of [net, f1, f2, av, ap]) x.setSize(W, H);
    cam.aspect = W / H; neuf = true;
  }
  function dessiner(dt) {
    const large = innerWidth > 900;
    // décalé à droite sur ordi, centré sur téléphone
    cam.position.set(suivi.x, suivi.y + .06, suivi.z + (large ? 2.35 : 2.9)); cam.lookAt(suivi.x, suivi.y - .08, suivi.z);
    if (large) cam.setViewOffset(W, H, -W * .2, 0, W, H); else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    r.setRenderTarget(net); r.render(scene, cam);
    const e = REGLAGES.flou * H / 300 * .95;
    mFlou.uniforms.a.value = net.texture; mFlou.uniforms.d.value.set(e / W, 0); passe(mFlou, f1);
    mFlou.uniforms.a.value = f1.texture; mFlou.uniforms.d.value.set(0, e / H); passe(mFlou, f2);
    mTrace.uniforms.a.value = f2.texture; mTrace.uniforms.b.value = av.texture; mTrace.uniforms.k.value = neuf ? 1 : 1 - Math.exp(-dt / REGLAGES.trainee); neuf = false; passe(mTrace, ap);
    [av, ap] = [ap, av];
    mFin.uniforms.a.value = av.texture; mFin.uniforms.t.value = t % 10; passe(mFin, null);
  }

  taille(); bouger(.01); suivi.copy(tete); dessiner(1);
  fond.prepend(canvas);
  addEventListener('resize', () => { taille(); dessiner(1); });
  canvas.addEventListener('webglcontextlost', () => { marche = false; canvas.remove(); fond.classList.add('fixe'); });

  let marche = !calme.matches, avant = performance.now();
  calme.addEventListener('change', () => { marche = !calme.matches; if (marche) requestAnimationFrame(boucle); });
  function boucle(n) {
    if (!marche) return;
    requestAnimationFrame(boucle);
    if (document.hidden) { avant = n; return; }
    if (n - avant < 1000 / REGLAGES.imagesParSeconde - 3) return;
    const dt = Math.min(.1, (n - avant) / 1000); avant = n; bouger(dt); dessiner(dt);
  }
  if (marche) requestAnimationFrame(boucle);
  if (location.search.includes('essai')) { marche = false; window.essai = { scene, cam, r, bouger, dessiner, corps, mixer, danses, THREE, REGLAGES, net, f2 }; }
}
