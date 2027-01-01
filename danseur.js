// Le danseur en arrière-plan. Tout ce qui se règle est ici.
// version allégée de Three.js : pour utiliser une nouvelle classe, l'ajouter dans outils/three-leger.js
import * as THREE from './vendor/three-leger.js';

const REGLAGES = {
  flou: 0.42,       // 0 = net, 0.4 = on devine, 1 = fantôme
  trainee: 0.10,    // secondes de rémanence derrière les gestes
  lumiere: 0.78,    // intensité maximale du squelette
  hasard: 1.0,      // 0 = mocap pure, 1 = un peu tordu, 2 = possédé
  vitesse: 0.75,
  teinte: 1.0,      // 0 = lumière blanche, 1 = elle prend la couleur de la toile regardée
  inactif: 60,      // secondes sans rien toucher avant qu'il s'arrête et te regarde
  fond: 1.0,        // teinte du noir derrière les toiles : 0 = noir pur, 1 = à peine, 2 = franc
  imagesParSeconde: 30,
  hauteurRendu: 300 // pixels ; petit = léger
};

const fond = document.getElementById('fond');
const calme = matchMedia('(prefers-reduced-motion: reduce)');
const alea = (a, b) => a + Math.random() * (b - a);

try { await demarrer(); }
catch (e) { console.warn('Danseur 3D indisponible, image fixe à la place.', e); }

async function demarrer() {
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
  r.setPixelRatio(1);
  const gltf = await new THREE.GLTFLoader().loadAsync('models/danseur.glb');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const corps = gltf.scene;
  corps.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  scene.add(corps);
  const cle = new THREE.DirectionalLight(0xfff4ea, 3.4); cle.position.set(-2.2, 2.6, 2.4);
  const contre = new THREE.DirectionalLight(0xffffff, 1.6); contre.position.set(2.5, 1.2, -2);
  scene.add(cle, contre, new THREE.AmbientLight(0xffffff, 0.12));
  const cote = new THREE.DirectionalLight(0xffffff, 0); cote.position.set(-2.6, .4, -1.4); scene.add(cote);
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 20);

  // --- la lumière prend la couleur de la toile la plus proche du centre de l'écran
  // pour forcer une couleur : <figure class="toile" data-couleur="#c02030">
  const BLANC = new THREE.Color(0xffffff), teinteVisee = new THREE.Color(0xffffff), teinte = new THREE.Color(0xffffff);
  // le noir derrière les toiles suit leur couleur ; menu et header restent noirs
  const noir = [0, 0, 0], noirVise = [0, 0, 0], tsl = {}, tmp = new THREE.Color();
  let noirEcrit = '0 0 0';
  function teinterPage(k) {
    for (let i = 0; i < 3; i++) noir[i] += (noirVise[i] - noir[i]) * k;
    const n = noir.map(x => Math.round(x * 255)).join(' ');
    if (n === noirEcrit) return; // on n'écrit que si la couleur a vraiment changé
    noirEcrit = n; document.documentElement.style.setProperty('--fond', n);
  }
  let forceVisee = 0, force = 0, prochainRegard = 0;
  const loupe = document.getElementById('lightbox'), loupeImg = document.getElementById('lightbox-img');
  const toiles = [...document.querySelectorAll('.toile')].map(el => ({ el, img: el.querySelector('img'), couleur: undefined }));
  function choisirToile() {
    let mieux = null;
    if (loupe?.classList.contains('open')) mieux = toiles.find(x => x.img.src === loupeImg.src);
    else {
      let d = innerHeight * .55;
      for (const x of toiles) { const b = x.img.getBoundingClientRect(), e = Math.abs((b.top + b.bottom) / 2 - innerHeight / 2); if (b.height && e < d) { d = e; mieux = x; } }
    }
    if (mieux && mieux.couleur === undefined && (mieux.el.dataset.couleur || (mieux.img.complete && mieux.img.naturalWidth)))
      mieux.couleur = mieux.el.dataset.couleur ? new THREE.Color(mieux.el.dataset.couleur) : couleurDominante(mieux.img);
    const c = mieux?.couleur; teinteVisee.copy(c || BLANC); forceVisee = c ? 1 : 0;
    if (c) { c.getHSL(tsl, THREE.SRGBColorSpace); tmp.setHSL(tsl.h, .5, Math.min(.2, .068 * REGLAGES.fond), THREE.SRGBColorSpace).convertLinearToSRGB(); tmp.toArray(noirVise); } else noirVise.fill(0);
  }

  // --- tout en haut : bras ouverts, figé ; dès qu'on scrolle, il danse
  let attente = scrollY < 5 ? 1 : 0;
  const tous = []; corps.getObjectByName('Hips').traverse(o => tous.push({ o, q: o.quaternion.clone() }));
  const pose = new THREE.Quaternion(), ep = new THREE.Euler();
  function poseOuverte(nom, haut) { // angles de la pose, os par os
    const S = nom.startsWith('Left') ? 1 : -1;
    switch (nom.replace(/^(Left|Right)/, '')) {
      case 'UpLeg': return ep.set(0, 0, -S * .27);
      case 'Arm': return ep.set(-.5, 0, S * haut);
      case 'ForeArm': return ep.set(-.75, 0, S * .1);
      case 'Hand': return ep.set(-.2, 0, S * .12);
      case 'Neck1': return ep.set(.1, 0, 0);
      case 'Head': return ep.set(.14, 0, .1);
      default: return ep.set(0, 0, 0);
    }
  }

  // --- fin de page : il s'arrête, te regarde, te salue, puis se remet à danser
  const DUREE_SALUT = 3.6;
  let gel = 0, regard = 0, salut = -1, arme = true, immobile = 0, fixe = 0;
  for (const e of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart', 'scroll']) addEventListener(e, () => { immobile = 0; }, { passive: true, capture: true });
  const m4 = new THREE.Matrix4(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), pt = new THREE.Vector3(), HAUT = new THREE.Vector3(0, 1, 0);
  const X = new THREE.Vector3(1, 0, 0), dir = new THREE.Vector3(), ex = new THREE.Vector3(), ey = new THREE.Vector3(), ez = new THREE.Vector3();
  const os = n => corps.getObjectByName(n), osTete = os('Head'), hanches = os('Hips'), bras = os('LeftArm'), avant_bras = os('LeftForeArm'), main = os('LeftHand');
  function viser(o, monde, force) { // oriente un os (axe +x) vers une direction du monde
    o.parent.getWorldQuaternion(qa).invert(); qb.setFromUnitVectors(X, dir.copy(monde).normalize().applyQuaternion(qa));
    o.quaternion.slerp(qb, force); o.updateMatrixWorld(true);
  }

  // --- animation : une danse au hasard, puis une autre
  const mixer = new THREE.AnimationMixer(corps);
  const danses = gltf.animations.map(a => mixer.clipAction(a));
  let danse = danses[Math.floor(alea(0, danses.length))], change = alea(5, 11), t = 0;
  danse.time = alea(0, 3); danse.play();
  let allure = 1, allureVisee = 1, prochainCoup = 2;

  // --- hasard : chaque articulation dérive à son rythme
  const derive = [['Head', .16], ['Neck1', .10], ['Spine', .07], ['Spine1', .08], ['LeftArm', .20], ['RightArm', .20],
    ['LeftForeArm', .22], ['RightForeArm', .22], ['LeftHand', .35], ['RightHand', .35]]
    .map(([n, a]) => ({ o: corps.getObjectByName(n), a, f: [alea(.25, .7), alea(.25, .7), alea(.25, .7)], p: [alea(0, 9), alea(0, 9), alea(0, 9)]  }));
  const eu = new THREE.Euler(), dq = new THREE.Quaternion(), tete = new THREE.Vector3(), suivi = new THREE.Vector3(0, 1.3, 0);
  let sursaut = 0;

  function bouger(vrai) {
    const reste = document.documentElement.scrollHeight - innerHeight - scrollY;
    if (reste > innerHeight * .5) arme = true; // il faut remonter un peu pour qu'il resalue
    if (reste < 60 && arme && scrollY > 0) { arme = false; salut = 0; }
    if (salut >= 0 && (salut += vrai) > DUREE_SALUT) salut = -1;
    const observe = (immobile += vrai) > REGLAGES.inactif; // plus personne ne bouge : il s'arrête et fixe
    fixe += ((observe ? 1 : 0) - fixe) * (1 - Math.exp(-vrai * (observe ? 1.6 : 5)));
    const actif = salut >= 0 || observe;
    gel += ((actif ? 1 : 0) - gel) * (1 - Math.exp(-vrai * (actif ? 12 : 2.5)));
    regard += ((salut > .3 ? 1 : 0) - regard) * (1 - Math.exp(-vrai * 5));
    if ((prochainRegard -= vrai) < 0) { prochainRegard = .2; choisirToile(); }
    const k = 1 - Math.exp(-vrai * 1.8); teinte.lerp(teinteVisee, k); force += (forceVisee - force) * k; teinterPage(k);
    const f = force * REGLAGES.teinte;
    contre.color.copy(BLANC).lerp(teinte, f); contre.intensity = 1.6 + 5 * f;
    cote.color.copy(teinte); cote.intensity = 5 * f;
    attente += ((scrollY < 5 ? 1 : 0) - attente) * (1 - Math.exp(-vrai * (scrollY < 5 ? 3 : 4.5)));
    const dt = vrai * (1 - Math.max(gel, scrollY < 5 ? attente : 0));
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
    for (const b of tous) b.o.quaternion.copy(b.q); // on repart de la danse pure
    mixer.update(dt * REGLAGES.vitesse * allure);
    for (const b of tous) b.q.copy(b.o.quaternion);
    const h = REGLAGES.hasard;
    for (const d of derive) {
      const v = i => (Math.sin(t * d.f[i] * 6.28 + d.p[i]) + .5 * Math.sin(t * d.f[i] * 14.1 + d.p[i] * 2)) * d.a * h * (.6 + 1.6 * sursaut);
      d.o.quaternion.multiply(dq.setFromEuler(eu.set(v(0), v(1) * .7, v(2))));
    }
    if (attente > .001) {
      const haut = innerWidth > 900 ? .1 : .5, a = attente * attente * (3 - 2 * attente);
      for (const b of tous) {
        b.o.quaternion.slerp(pose.setFromEuler(poseOuverte(b.o.name, haut)), a);
      }
    }
    corps.rotation.y = 0;
    if (Math.max(regard, fixe) > .002) {
      const large = innerWidth > 900;
      dir.set(0, 0, 1).applyQuaternion(hanches.quaternion); corps.rotation.y = -Math.atan2(dir.x, dir.z) * regard; // il se met face à toi
      corps.updateMatrixWorld(true);
      osTete.getWorldPosition(pt); m4.lookAt(cam.position, pt, HAUT); qb.setFromRotationMatrix(m4);
      osTete.parent.getWorldQuaternion(qa); qb.premultiply(qa.invert());
      osTete.quaternion.slerp(qb, Math.max(regard, fixe) * Math.min(1, 1.9 / Math.max(osTete.quaternion.angleTo(qb), .001)));
      const v = Math.sin(Math.max(0, salut - .8) * 8.5) * .42 - .12; // le coucou
      viser(bras, ex.set(large ? .8 : .45, large ? .12 : -.1, .5), regard);
      viser(avant_bras, ex.set(-v * .75, 1, .12), regard);
      ex.set(-v * 1.25, 1, .05).normalize(); ey.set(0, 0, -1); ey.addScaledVector(ex, -ey.dot(ex)).normalize(); ez.crossVectors(ex, ey);
      qb.setFromRotationMatrix(m4.makeBasis(ex, ey, ez)); main.parent.getWorldQuaternion(qa); main.quaternion.slerp(qb.premultiply(qa.invert()), regard);
    }
    corps.updateMatrixWorld(true);
    corps.getObjectByName('Spine1').getWorldPosition(tete);
    suivi.lerp(tete, 1 - Math.exp(-vrai * 2.6));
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
  const mFin = nuance('uniform sampler2D a;uniform vec3 n;uniform float g,t;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2))+t)*43758.5);}void main(){vec3 c=texture2D(a,v).rgb;c=c*c*1.5/(.35+c*1.25);c=pow(c,vec3(1./2.2))*g*vec3(1.,.95,.89);c=n+c*(1.-n);c+=(h(gl_FragCoord.xy)-.5)*.018;gl_FragColor=vec4(c,1.);}', { a: { value: null }, n: { value: new THREE.Vector3() }, g: { value: REGLAGES.lumiere }, t: { value: 0 } });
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
    const g = regard * regard * (3 - 2 * regard);
    const a = attente * attente * (3 - 2 * attente); // on recule pour voir les bras ouverts ou la main qui salue
    cam.position.set(suivi.x, suivi.y + .06, suivi.z + (large ? 2.35 + .5 * g + .75 * a : 2.9 + .9 * g + 2.5 * a)); cam.lookAt(suivi.x, suivi.y - .08 + .16 * g - .06 * a, suivi.z);
    if (large) cam.setViewOffset(W, H, -W * (.2 - .095 * a), 0, W, H); else cam.setViewOffset(W, H, W * .14 * g, H * .06 * a, W, H);
    cam.updateProjectionMatrix();
    r.setRenderTarget(net); r.render(scene, cam);
    const e = REGLAGES.flou * H / 300 * .95;
    mFlou.uniforms.a.value = net.texture; mFlou.uniforms.d.value.set(e / W, 0); passe(mFlou, f1);
    mFlou.uniforms.a.value = f1.texture; mFlou.uniforms.d.value.set(0, e / H); passe(mFlou, f2);
    mTrace.uniforms.a.value = f2.texture; mTrace.uniforms.b.value = av.texture; mTrace.uniforms.k.value = neuf ? 1 : 1 - Math.exp(-dt / REGLAGES.trainee); neuf = false; passe(mTrace, ap);
    [av, ap] = [ap, av];
    mFin.uniforms.a.value = av.texture; mFin.uniforms.t.value = t % 10; mFin.uniforms.n.value.fromArray(noirEcrit.split(' ').map(x => x / 255)); passe(mFin, null);
  }

  taille(); bouger(.01); suivi.copy(tete); dessiner(1);
  // la photo d'attente a exactement le même cadrage : le fondu ne se voit pas
  fond.append(canvas); requestAnimationFrame(() => requestAnimationFrame(() => canvas.classList.add('pret'))); performance.mark('danseur-pret');
  addEventListener('resize', () => { taille(); dessiner(1); });
  canvas.addEventListener('webglcontextlost', () => { marche = false; canvas.remove(); });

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
  if (location.search.includes('essai')) { marche = false; window.essai = { etat: () => [salut, gel, regard, attente, fixe], couleurs: () => toiles.map(x => x.couleur?.getHexString()), teinte, scene, cam, r, bouger, dessiner, corps, mixer, danses, THREE, REGLAGES, net, f2 }; }
}

// Teinte vive la plus présente dans l'image ; null si elle est en noir et blanc
function couleurDominante(img) {
  try {
    const n = 32, c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data, cases = new Float32Array(24), h = {}, col = new THREE.Color();
    let total = 0;
    for (let i = 0; i < d.length; i += 4) {
      const max = Math.max(d[i], d[i + 1], d[i + 2]) / 255, min = Math.min(d[i], d[i + 1], d[i + 2]) / 255, vif = max - min;
      if (vif < .18) continue; // gris, noir, blanc : on ignore
      col.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace).getHSL(h, THREE.SRGBColorSpace);
      cases[Math.floor(h.h * 24) % 24] += vif; total += vif;
    }
    if (total < n * n * .03) return null;
    let b = 0, best = -1;
    for (let i = 0; i < 24; i++) { const v = cases[i] + .5 * (cases[(i + 1) % 24] + cases[(i + 23) % 24]); if (v > best) { best = v; b = i; } }
    const a = cases[(b + 23) % 24], m = cases[b], z = cases[(b + 1) % 24];
    return new THREE.Color().setHSL(((b + .5 + (z - a) / (a + m + z)) / 24 + 1) % 1, .9, .5, THREE.SRGBColorSpace);
  } catch { return null; }
}
