import { getUser } from "@netlify/identity";
import { studioPhotoData, studioPhotoUrl } from "./studio-profiles.mjs";

const accountLink = document.getElementById("operator-account");
const dashboardLink = document.getElementById("operator-dashboard");
const registerLink = document.getElementById("operator-register");
const startLink = document.getElementById("operator-start");

const rail = document.getElementById("featured-rail");
const controls = document.getElementById("featured-controls");
const previous = document.getElementById("featured-previous");
const next = document.getElementById("featured-next");
let railRequest = 0;

function updateRailControls() {
  previous.disabled = rail.scrollLeft < 2;
  next.disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 2;
}

if (rail && controls && previous && next) {
  const step = direction => {
    const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    rail.scrollBy({ left: direction * (rail.clientWidth + gap), behavior });
  };
  previous.onclick = () => step(-1);
  next.onclick = () => step(1);
  rail.addEventListener("scroll", updateRailControls, { passive: true });
  window.addEventListener("resize", updateRailControls);
}

async function updateFeaturedOperators(signedIn) {
  if (!rail || !controls) return;
  const request = ++railRequest;
  rail.querySelectorAll("[data-workspace-card]").forEach(card => card.remove());
  controls.hidden = true;
  rail.removeAttribute("tabindex");
  if (!signedIn) return;
  try {
    const response = await fetch("/api/studio-workspace", { cache: "no-store" });
    if (!response.ok || request !== railRequest) return;
    const { workspace } = await response.json();
    if (!workspace || request !== railRequest) return;
    for (const operator of workspace.operators.filter(item => item.synthetic)) {
      const card = rail.firstElementChild.cloneNode(true);
      card.dataset.workspaceCard = "";
      card.removeAttribute("aria-labelledby");
      const name = card.querySelector("h3");
      name.removeAttribute("id");
      name.textContent = operator.name;
      card.querySelector(".featured-identity p").textContent = [operator.domain, "Synthetic demo profile"].filter(Boolean).join(" · ");
      const portrait = card.querySelector("img");
      const photo = studioPhotoUrl(operator.profilePhoto) || studioPhotoData(operator.profilePhotoData);
      if (photo) {
        portrait.src = photo;
        portrait.addEventListener("error", () => portrait.remove(), { once: true });
      } else {
        portrait.remove();
      }
      const [work, brands] = (operator.credentials || "").split(". The shortlist lists work associated with ");
      const history = card.querySelectorAll(".featured-history > div");
      for (const [field, label, value] of [
        [history[0], "Where they’ve worked", work.replace(/^Synthetic demo profile based on shortlist career references, including /, "").replace(/\.$/, "")],
        [history[1], "Selected brands", brands?.replace(/\.$/, "")],
      ]) {
        if (!value) {
          field.remove();
          continue;
        }
        field.querySelector("dt").textContent = label;
        field.querySelector("dd").textContent = value;
      }
      card.querySelector("h4").textContent = "Workspace Mechs";
      const list = card.querySelector("ul");
      list.replaceChildren();
      for (const mech of workspace.mechs.filter(item => item.operatorId === operator.id)) {
        const entry = document.createElement("li");
        const status = mech.release?.visibility === "Marketplace" ? "Marketplace" : mech.release ? "Released" : "Draft";
        entry.textContent = `${mech.name} · ${status}`;
        list.append(entry);
      }
      card.querySelector(".featured-mechs").hidden = !list.childElementCount;
      rail.append(card);
    }
    controls.hidden = rail.childElementCount < 2;
    if (!controls.hidden) rail.tabIndex = 0;
    updateRailControls();
  } catch {
    // The public feature remains available if the signed-in workspace cannot load.
  }
}

async function updateOperatorNavigation() {
  const operator = await getUser().catch(() => null);
  const adminLink = document.getElementById("admin-link");
  adminLink.hidden = !operator?.roles?.includes("platform_admin");
  if (!accountLink) return;
  const signedIn = Boolean(operator);
  void updateFeaturedOperators(signedIn);
  accountLink.textContent = signedIn ? "Manage Profile" : "Sign In";
  accountLink.href = signedIn ? "/operator/" : "/operator/?mode=signin";
  dashboardLink.hidden = !signedIn;
  registerLink.hidden = signedIn;
  startLink.textContent = signedIn ? "View Dashboard →" : "Become an operator →";
  startLink.href = signedIn ? dashboardLink.href : registerLink.href;
}

window.addEventListener("pageshow", (event) => {
  if (event.persisted) void updateOperatorNavigation();
});
void updateOperatorNavigation();
