import { getUser } from "@netlify/identity";

const accountLink = document.getElementById("operator-account");
const dashboardLink = document.getElementById("operator-dashboard");
const registerLink = document.getElementById("operator-register");
const startLink = document.getElementById("operator-start");

async function updateOperatorNavigation() {
  const operator = await getUser().catch(() => null);
  const adminLink = document.getElementById("admin-link");
  adminLink.hidden = !operator?.roles?.includes("platform_admin");
  if (!accountLink) return;
  const signedIn = Boolean(operator);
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
