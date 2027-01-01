const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxCaption = document.getElementById("lightbox-caption");
const lbCompte = document.getElementById("lb-compte");
const figures = Array.from(document.querySelectorAll(".toile"));
let courante = -1;

function montrer(i) {
  courante = (i + figures.length) % figures.length;
  const img = figures[courante].querySelector("img");
  lightboxImg.src = img.src;
  lightboxImg.alt = img.alt;
  lightboxCaption.textContent = figures[courante].querySelector("figcaption").innerText;
  lbCompte.textContent = courante + 1 + " / " + figures.length;
  // la suivante est chargée d'avance
  new Image().src = figures[(courante + 1) % figures.length].querySelector("img").src;
}

function ouvrir(i) {
  montrer(i);
  lightbox.classList.add("open");
  lightbox.setAttribute("aria-hidden", "false");
  document.documentElement.style.overflow = "hidden";
  document.getElementById("lb-fermer").focus({ preventScroll: true });
}

function fermer() {
  if (!lightbox.classList.contains("open")) return;
  lightbox.classList.remove("open");
  lightbox.setAttribute("aria-hidden", "true");
  document.documentElement.style.overflow = "";
  // on revient à hauteur de la dernière toile vue
  figures[courante].scrollIntoView({ block: "center", behavior: "instant" });
  figures[courante].focus({ preventScroll: true });
}

figures.forEach((figure, i) => {
  figure.tabIndex = 0;
  figure.setAttribute("role", "button");
  figure.setAttribute("aria-label", "Voir en grand : " + figure.querySelector("img").alt);
  figure.addEventListener("click", () => ouvrir(i));
  figure.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ouvrir(i); }
  });
});

document.getElementById("lb-avant").addEventListener("click", (e) => { e.stopPropagation(); montrer(courante - 1); });
document.getElementById("lb-apres").addEventListener("click", (e) => { e.stopPropagation(); montrer(courante + 1); });

document.addEventListener("keydown", (e) => {
  if (!lightbox.classList.contains("open")) return;
  if (e.key === "Escape") fermer();
  if (e.key === "ArrowLeft") montrer(courante - 1);
  if (e.key === "ArrowRight") montrer(courante + 1);
  if (e.key === "Tab") { // le focus reste dans la fenêtre
    const b = Array.from(lightbox.querySelectorAll("button"));
    e.preventDefault();
    b[(b.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus();
  }
});

// téléphone : on glisse pour changer de toile
let departX = 0, departY = 0, glisse = 0;
lightbox.addEventListener("touchstart", (e) => {
  departX = e.touches.length === 1 ? e.touches[0].clientX : NaN;
  departY = e.touches[0].clientY;
}, { passive: true });
lightbox.addEventListener("touchend", (e) => {
  const dx = e.changedTouches[0].clientX - departX, dy = e.changedTouches[0].clientY - departY;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) { glisse = Date.now(); montrer(courante + (dx < 0 ? 1 : -1)); }
}, { passive: true });
lightbox.addEventListener("click", (e) => {
  if (Date.now() - glisse < 400 && !e.target.closest("button")) return; // fin d'un swipe
  fermer();
});

function anneeCourante() {
  return new Date().getFullYear();
}

const yearEl = document.getElementById("year");
if (yearEl) {
  yearEl.textContent = anneeCourante();
}

document.querySelectorAll(".melt-target").forEach((target) => {
  const nodes = Array.from(target.childNodes);
  target.textContent = "";
  nodes.forEach((node) => {
    if (node.nodeType === 1 && node.tagName === "BR") {
      target.appendChild(document.createElement("br"));
      return;
    }
    const cls = node.nodeType === 1 ? node.className : "";
    node.textContent.split("").forEach((ch) => {
      const s = document.createElement("span");
      s.className = ("ltr " + cls).trim();
      s.textContent = ch === " " ? " " : ch;
      target.appendChild(s);
    });
  });
});

setInterval(() => {
  const letters = document.querySelectorAll(".melt-target .ltr");
  if (!letters.length) return;
  const ltr = letters[Math.floor(Math.random() * letters.length)];
  ltr.classList.add("melting");
  setTimeout(() => ltr.classList.remove("melting"), 700);
}, 1600);

// menu : la section en cours est allumée, les années ne s'ouvrent que dans Huile ou Pastel
const nav = document.querySelector(".nav");
const liens = Array.from(nav.querySelectorAll('a[href^="#"]')).map((a) => ({ a, cible: document.querySelector(a.getAttribute("href")) })).filter((l) => l.cible);
let lienActif;
nav.classList.add("pret");

function suivreMenu() {
  const repere = innerHeight * 0.45;
  const enBas = document.documentElement.scrollHeight - innerHeight - scrollY < 4;
  let actif = null;
  // le dernier titre passé au-dessus du repère ; à égalité, le lien le plus précis
  for (const l of liens) if (l.cible.getBoundingClientRect().top <= repere) actif = l;
  if (enBas && scrollY > 0) actif = liens[liens.length - 1];
  if (actif === lienActif) return;
  lienActif = actif;
  nav.classList.toggle("suivi", !!actif);
  nav.querySelectorAll("li").forEach((li) => li.classList.toggle("ouvert", !!actif && li.contains(actif.a)));
  liens.forEach((l) => (l === actif ? l.a.setAttribute("aria-current", "location") : l.a.removeAttribute("aria-current")));
}
addEventListener("scroll", suivreMenu, { passive: true });
addEventListener("resize", suivreMenu);
addEventListener("load", suivreMenu);
suivreMenu();
