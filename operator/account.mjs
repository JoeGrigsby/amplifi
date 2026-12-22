import {
  confirmEmail, getSettings, getUser, handleAuthCallback, login, logout, oauthLogin, recoverPassword,
  requestPasswordRecovery, signup,
} from "@netlify/identity";
import { emptyStudioWorkspace, loadTestProfiles } from "./studio-profiles.mjs";

const byId = (id) => document.getElementById(id);
const account = byId("account");
const profile = byId("profile");
const status = byId("status");
const profileStatus = byId("profile-status");
let storedProfile;
const saveProfileButton = byId("save-profile");

function showProfileStatus(message, state = "") {
  const saved = state === "saved";
  saveProfileButton.textContent = saved ? "Profile Saved" : "Save Profile";
  saveProfileButton.classList.toggle("is-saved", saved);
  profileStatus.dataset.state = state;
  profileStatus.textContent = message;
}
const password = account.elements.namedItem("password");
const fields = ["full_name", "headline", "expertise", "background", "website"];
const tokens = new URLSearchParams(location.hash.slice(1));
let recoveryToken = tokens.get("recovery_token");
let mode;
const googleButton = byId("google-sign-in");
googleButton.onclick = () => submit(account, () => oauthLogin("google"));

async function showGoogleIfAvailable() {
  try {
    const { providers } = await getSettings();
    googleButton.hidden = !providers.google || !["login", "signup"].includes(mode);
  } catch {
    googleButton.hidden = true;
  }
}

function showAccount(next, message = "") {
  mode = next;
  const titles = { signup: "Become an operator", login: "Sign in", forgot: "Reset password", recover: "Choose a new password" };
  byId("title").textContent = titles[next];
  byId("intro").textContent = next === "signup" ? "Create your account, then confirm your email to build your profile." : "";
  byId("submit").textContent = { signup: "Create account", login: "Sign in", forgot: "Send reset link", recover: "Save new password" }[next];
  const email = account.elements.namedItem("email");
  email.closest("label").hidden = next === "recover";
  email.required = next !== "recover";
  byId("password-field").hidden = next === "forgot";
  password.required = next !== "forgot";
  password.minLength = next === "signup" || next === "recover" ? 8 : 0;
  password.autocomplete = next === "login" ? "current-password" : "new-password";
  password.value = "";
  byId("switch").textContent = next === "login" ? "Create an account" : "Sign in";
  byId("forgot").hidden = next === "forgot" || next === "recover";
  status.textContent = message;
  byId("dashboard-link").hidden = true;
  byId("admin-link").hidden = true;
  byId("studio-operator-section").hidden = true;
  profile.hidden = true;
  account.hidden = false;
  googleButton.hidden = true;
  if (["login", "signup"].includes(next)) void showGoogleIfAvailable();
}

async function profileRequest(options) {
  const response = await fetch("/api/operator-profile", options);
  const payload = await response.json();
  if (!response.ok) throw Error(payload.error || "Profile storage is unavailable.");
  return payload.profile;
}

function saveStoredProfile(profile) {
  return profileRequest({
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ profile }),
  });
}

async function openProfile(user, message = "") {
  const data = user.userMetadata ?? {};
  const fallback = Object.fromEntries(fields.map(key => [key, typeof data[key] === "string" ? data[key] : ""]));
  try {
    storedProfile = await profileRequest() ?? {
      values: fallback,
      complete: Boolean(fallback.full_name && fallback.headline && fallback.expertise),
      draft: data.operator_profile_draft ?? null,
    };
    showProfile(user, storedProfile, message);
  } catch (error) {
    status.textContent = error.message;
  }
}

function showProfile(user, saved, message = "") {
  const draft = saved.draft;
  const values = draft ?? saved.values;
  byId("title").textContent = "Your operator profile";
  byId("intro").textContent = "Describe what you do and where your expertise comes from.";
  byId("email").textContent = user.email;
  for (const key of fields) {
    profile.elements.namedItem(key).value = typeof values[key] === "string" ? values[key] : "";
  }
  byId("admin-link").hidden = !user.roles?.includes("platform_admin");
  const profileComplete = saved.complete;
  byId("dashboard-link").hidden = !profileComplete;
  byId("continue").hidden = !profileComplete;
  status.textContent = message || (draft ? "Your saved draft is ready to continue." : "");
  showProfileStatus("");
  account.reset();
  account.hidden = true;
  profile.hidden = false;
  byId("studio-operator-section").hidden = false;
  void updateStudioOperators();
}

const studioOperator = byId("active-operator");
const loadProfiles = byId("load-test-profiles");
const studioOperatorStatus = byId("studio-operator-status");
let updatingStudioOperators = false;

async function studioWorkspaceRequest(options) {
  const response = await fetch("/api/studio-workspace", options);
  const payload = await response.json();
  if (!response.ok) throw Error(payload.error || "Studio workspace is unavailable.");
  return payload;
}

function displayStudioOperators(workspace) {
  studioOperator.replaceChildren(new Option("Select an operator", ""));
  for (const operator of workspace.operators) {
    studioOperator.add(new Option(operator.name, operator.id));
  }
  studioOperator.value = workspace.active ?? "";
  if (studioOperator.selectedIndex < 0) studioOperator.value = "";
}

async function updateStudioOperators(change) {
  if (updatingStudioOperators) return;
  updatingStudioOperators = true;
  studioOperator.disabled = true;
  loadProfiles.disabled = true;
  let workspace;
  try {
    const current = await studioWorkspaceRequest();
    workspace = current.workspace ?? emptyStudioWorkspace();
    displayStudioOperators(workspace);
    if (change) {
      const next = structuredClone(workspace);
      change(next);
      await studioWorkspaceRequest({
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspace: next, revision: current.revision }),
      });
      workspace = next;
      displayStudioOperators(workspace);
      studioOperatorStatus.textContent = workspace.active
        ? "Studio operator saved. View Dashboard to open their workspace."
        : "Studio operator selection cleared.";
    } else {
      studioOperatorStatus.textContent = "";
    }
  } catch (error) {
    studioOperatorStatus.textContent = error.message || "Studio operator settings could not be loaded.";
  } finally {
    updatingStudioOperators = false;
    studioOperator.disabled = studioOperator.options.length <= 1;
    loadProfiles.disabled = false;
  }
}

studioOperator.onchange = () => {
  const id = studioOperator.value;
  void updateStudioOperators(workspace => {
    if (id && !workspace.operators.some(operator => operator.id === id)) {
      throw Error("This operator is no longer available.");
    }
    workspace.active = id || null;
  });
};
loadProfiles.onclick = () => void updateStudioOperators(loadTestProfiles);
for (const id of ["dashboard-link", "continue"]) {
  byId(id).addEventListener("click", event => {
    if (updatingStudioOperators) {
      event.preventDefault();
      studioOperatorStatus.textContent = "Please wait for the Studio operator selection to save.";
    }
  });
}

async function submit(form, action) {
  const buttons = [...form.querySelectorAll("button")];
  buttons.forEach((button) => { button.disabled = true; });
  const feedback = form === profile ? showProfileStatus : (message) => { status.textContent = message; };
  feedback("Working…");
  try {
    await action();
  } catch (error) {
    feedback(error.message || "Something went wrong. Please try again.", "error");
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}

byId("switch").onclick = () => showAccount(mode === "login" ? "signup" : "login");
byId("forgot").onclick = () => showAccount("forgot");
account.onsubmit = (event) => {
  event.preventDefault();
  const data = new FormData(account);
  const email = data.get("email").trim();
  const secret = data.get("password");
  return submit(account, async () => {
    switch (mode) {
      case "signup":
        await signup(email, secret);
        showAccount("login", "Check your email for a confirmation link. Check spam if it doesn’t arrive.");
        break;
      case "forgot":
        await requestPasswordRecovery(email);
        showAccount("login", "If an account uses that email address, you’ll receive a reset link.");
        break;
      case "recover": {
        const user = await recoverPassword(recoveryToken, secret);
        recoveryToken = null;
        await openProfile(user, "Your password has been updated.");
        break;
      }
      default:
        await openProfile(await login(email, secret));
    }
  });
};

profile.addEventListener("input", () => showProfileStatus(""));
profile.onsubmit = (event) => {
  event.preventDefault();
  const data = Object.fromEntries(fields.map((key) => [key, profile.elements.namedItem(key).value.trim()]));
  if (event.submitter === byId("save-progress")) {
    return submit(profile, async () => {
      storedProfile = await saveStoredProfile({ ...storedProfile, draft: data });
      showProfileStatus("Progress saved. You can return to finish your profile later.", "success");
    });
  }
  if (!data.full_name || !data.headline || !data.expertise) {
    showProfileStatus("Enter your name, professional headline, and expertise areas.", "error");
    return;
  }
  if (data.website && !/^https?:\/\//i.test(data.website)) {
    showProfileStatus("Enter a website beginning with https:// or http://.", "error");
    return;
  }
  return submit(profile, async () => {
    storedProfile = await saveStoredProfile({ complete: true, values: data, draft: null });
    byId("dashboard-link").hidden = false;
    byId("continue").hidden = false;
    showProfileStatus("Profile Saved", "saved");
  });
};
byId("signout").onclick = () => submit(profile, async () => {
  profile.reset();
  await logout();
  showAccount("login", "Signed out.");
});

async function start() {
  const confirmation = tokens.get("confirmation_token");
  if (confirmation || recoveryToken) history.replaceState(null, "", location.pathname);
  try {
    if (confirmation) {
      await openProfile(await confirmEmail(confirmation), "Email confirmed. Complete your operator profile.");
      return;
    }
    if (recoveryToken) {
      showAccount("recover");
      return;
    }
    await handleAuthCallback();
    const user = await getUser();
    if (user) await openProfile(user);
    else showAccount(location.search === "?mode=signin" ? "login" : "signup");
  } catch {
    showAccount("login", "Sign-in could not be completed. Try signing in again or request a new password link.");
  }
}
start();
