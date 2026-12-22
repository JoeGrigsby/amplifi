import {
  confirmEmail, getSettings, getUser, handleAuthCallback, login, logout, oauthLogin, recoverPassword,
  requestPasswordRecovery, signup,
} from "@netlify/identity";
import { emptyStudioWorkspace, importDemoRoster, loadTestProfiles, studioPhotoData, studioPhotoUrl } from "./studio-profiles.mjs";

const byId = (id) => document.getElementById(id);
const account = byId("account");
const profile = byId("profile");
const status = byId("status");
const profileStatus = byId("profile-status");
let storedProfile;
let selectedOperator;
let savingOperator = false;
const unsaved = new Map();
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
  selectedOperator = null;
  unsaved.clear();
  profile.hidden = true;
  account.hidden = false;
  googleButton.hidden = true;
  if (["login", "signup"].includes(next)) void showGoogleIfAvailable();
}

async function profileRequest(options) {
  const response = await fetch("/api/operator-profile", options);
  const payload = await response.json();
  if (!response.ok) {
    const error = Error(payload.error || "Profile storage is unavailable.");
    error.status = response.status;
    throw error;
  }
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
    const message = error.status === 401
      ? "Your session expired. Sign in again to open your operator profile."
      : "Your profile could not be loaded. Sign in again to retry.";
    showAccount("login", message);
  }
}

function showProfile(user, saved, message = "") {
  byId("email").textContent = user.email;
  displayProfile(null);
  byId("admin-link").hidden = !user.roles?.includes("platform_admin");
  const profileComplete = saved.complete;
  byId("dashboard-link").hidden = !profileComplete;
  byId("continue").hidden = !profileComplete;
  status.textContent = message || (saved.draft ? "Your saved draft is ready to continue." : "");
  showProfileStatus("");
  account.reset();
  account.hidden = true;
  profile.hidden = false;
  byId("studio-operator-section").hidden = false;
  void updateStudioOperators();
}

const studioOperator = byId("active-operator");
const loadProfiles = byId("load-test-profiles");
const rosterFile = byId("demo-roster");
const importRoster = byId("import-demo-roster");
const photoInput = profile.elements.namedItem("profile_photo");
const photoPreview = byId("operator-photo-preview");
const photoInitials = byId("operator-photo-initials");
const photoFile = byId("operator-photo-file");
const deletePhoto = byId("operator-photo-delete");
const photoStatus = byId("operator-photo-status");
byId("operator-photo-actions").hidden = false;
photoPreview.onerror = () => {
  photoPreview.hidden = true;
  photoInitials.hidden = false;
};
const studioOperatorStatus = byId("studio-operator-status");
let updatingStudioOperators = false;

function displayProfile(operator) {
  selectedOperator = operator;
  const values = unsaved.get(operator?.id ?? "") ?? (operator
    ? operator.profileDraft ?? {
      full_name: operator.name, expertise: operator.domain, background: operator.credentials,
      headline: operator.profileHeadline, website: operator.profileWebsite,
    }
    : storedProfile.draft ?? storedProfile.values);
  byId("title").textContent = operator ? operator.name + " · Operator profile" : "Your operator profile";
  const photoUrl = studioPhotoUrl(values.profile_photo ?? operator?.profilePhoto);
  const photo = photoUrl || studioPhotoData(operator?.profilePhotoData);
  byId("operator-photo").hidden = !operator;
  photoInput.value = photoUrl;
  photoFile.value = "";
  deletePhoto.hidden = !photo;
  photoStatus.textContent = "";
  photoPreview.hidden = !photo;
  if (photo) photoPreview.src = photo;
  else photoPreview.removeAttribute("src");
  photoInitials.hidden = Boolean(photo);
  photoInitials.textContent = operator?.name?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase() ?? "";
  byId("intro").textContent = operator?.synthetic
    ? ["Synthetic demo profile", operator.location].filter(Boolean).join(" · ")
    : operator
    ? "Edit the professional details for this Studio operator."
    : "Describe what you do and where your expertise comes from.";
  byId("profile-visibility").textContent = operator
    ? "These details are saved to the selected Studio operator."
    : "Your profile is saved to your account. It is visible to you and AmpliFi administrators.";
  for (const key of fields) {
    profile.elements.namedItem(key).value = typeof values[key] === "string" ? values[key] : "";
  }
  byId("dashboard-link").hidden = !(operator || storedProfile.complete);
  byId("continue").hidden = byId("dashboard-link").hidden;
  showProfileStatus("");
}

function readProfile() {
  const values = Object.fromEntries(fields.map(key => [key, profile.elements.namedItem(key).value.trim()]));
  if (selectedOperator) values.profile_photo = photoInput.value.trim();
  return values;
}

function saveWorkspace(workspace, revision) {
  return studioWorkspaceRequest({
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ workspace, revision }),
  });
}

async function saveOperatorProfile(id, values, draft) {
  const { workspace, revision } = await studioWorkspaceRequest();
  const operator = workspace?.operators.find(item => item.id === id);
  if (!operator || workspace.active !== id) {
    throw Error("The active Studio operator changed. Select the operator again before saving.");
  }
  const photo = studioPhotoUrl(values.profile_photo);
  if (values.profile_photo && !photo) throw Error("Enter an HTTPS URL for the profile photo.");
  if (draft) {
    operator.profileDraft = values;
  } else {
    Object.assign(operator, {
      name: values.full_name, domain: values.expertise, credentials: values.background,
      profileHeadline: values.headline, profileWebsite: values.website, profilePhoto: photo,
    });
    delete operator.profileDraft;
  }
  await saveWorkspace(workspace, revision);
  unsaved.delete(id);
  displayStudioOperators(workspace);
  displayProfile(operator);
}

async function studioWorkspaceRequest(options) {
  const response = await fetch("/api/studio-workspace", options);
  const payload = await response.json();
  if (!response.ok) throw Error(payload.error || "Studio workspace is unavailable.");
  return payload;
}

function displayStudioOperators(workspace) {
  studioOperator.replaceChildren(new Option("My account profile", ""));
  for (const operator of workspace.operators) {
    studioOperator.add(new Option(operator.name, operator.id));
  }
  studioOperator.value = workspace.active ?? "";
  if (studioOperator.selectedIndex < 0) studioOperator.value = "";
}

async function updateStudioOperators(change, onSaved) {
  if (updatingStudioOperators || savingOperator) return;
  updatingStudioOperators = true;
  studioOperator.disabled = true;
  loadProfiles.disabled = true;
  importRoster.disabled = true;
  let workspace;
  try {
    const current = await studioWorkspaceRequest();
    workspace = current.workspace ?? emptyStudioWorkspace();
    displayStudioOperators(workspace);
    if (change) {
      const next = structuredClone(workspace);
      const changeResult = await change(next);
      await saveWorkspace(next, current.revision);
      workspace = next;
      onSaved?.();
      displayStudioOperators(workspace);
      studioOperatorStatus.textContent = typeof changeResult === "string" ? changeResult : workspace.active
        ? "Studio operator saved. View Dashboard to open their workspace."
        : "Studio operator selection cleared.";
    } else {
      studioOperatorStatus.textContent = "";
    }
    if (!profile.hidden) displayProfile(workspace.operators.find(operator => operator.id === workspace.active) ?? null);
    return true;
  } catch (error) {
    studioOperatorStatus.textContent = error.message || "Studio operator settings could not be loaded.";
  } finally {
    updatingStudioOperators = false;
    studioOperator.disabled = studioOperator.options.length <= 1;
    loadProfiles.disabled = false;
    importRoster.disabled = !rosterFile.files.length;
  }
}

async function encodeOperatorPhoto(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10_000_000) {
    throw Error("Choose a JPEG, PNG, or WebP image under 10 MB.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const data = studioPhotoData(canvas.toDataURL("image/webp", 0.82));
    if (!data) throw Error("This browser could not prepare the profile photo.");
    return data;
  } finally {
    bitmap.close();
  }
}

async function changeOperatorPhoto(file) {
  if (!selectedOperator || updatingStudioOperators || savingOperator) return;
  const id = selectedOperator.id;
  const message = file ? "Profile photo updated." : "Profile photo deleted.";
  photoFile.disabled = true;
  deletePhoto.disabled = true;
  photoStatus.textContent = file ? "Uploading photo…" : "Deleting photo…";
  try {
    const saved = await updateStudioOperators(async workspace => {
      const operator = workspace.operators.find(item => item.id === id);
      if (!operator || workspace.active !== id) throw Error("Select the operator again before changing the photo.");
      operator.profilePhotoData = file ? await encodeOperatorPhoto(file) : "";
      delete operator.profilePhoto;
      if (operator.profileDraft) delete operator.profileDraft.profile_photo;
      return message;
    }, () => {
      const unsavedProfile = unsaved.get(id);
      if (unsavedProfile) delete unsavedProfile.profile_photo;
    });
    photoStatus.textContent = saved ? message : studioOperatorStatus.textContent;
  } finally {
    photoFile.value = "";
    photoFile.disabled = false;
    deletePhoto.disabled = false;
  }
}

photoFile.onchange = () => {
  const file = photoFile.files[0];
  if (file) void changeOperatorPhoto(file);
};
deletePhoto.onclick = () => void changeOperatorPhoto();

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
rosterFile.onchange = () => { importRoster.disabled = updatingStudioOperators || !rosterFile.files.length; };
importRoster.onclick = async () => {
  const file = rosterFile.files[0];
  if (!file) return;
  importRoster.disabled = true;
  try {
    if (file.size > 1_500_000) throw Error("The demo roster file is too large.");
    const roster = JSON.parse(await file.text());
    await updateStudioOperators(workspace => {
      importDemoRoster(workspace, roster);
      return `Imported ${roster.length} synthetic operator profiles and their private Mechs.`;
    });
  } catch (error) {
    studioOperatorStatus.textContent = error instanceof SyntaxError ? "Choose a valid JSON demo roster." : error.message;
  } finally {
    importRoster.disabled = updatingStudioOperators || !rosterFile.files.length;
  }
};
for (const id of ["dashboard-link", "continue"]) {
  byId(id).addEventListener("click", event => {
    if (updatingStudioOperators || savingOperator) {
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

profile.addEventListener("input", () => {
  unsaved.set(selectedOperator?.id ?? "", readProfile());
  showProfileStatus("");
});
profile.onsubmit = (event) => {
  event.preventDefault();
  if (updatingStudioOperators || savingOperator) return;
  const data = readProfile();
  const draft = event.submitter === byId("save-progress");
  if (selectedOperator) {
    if (!draft && (!data.full_name || !data.expertise || (data.website && !/^https?:\/\//i.test(data.website)))) {
      showProfileStatus("Enter the operator name and expertise, and use a valid HTTP or HTTPS website if provided.", "error");
      return;
    }
    const id = selectedOperator.id;
    savingOperator = true;
    studioOperator.disabled = true;
    loadProfiles.disabled = true;
    return submit(profile, async () => {
      await saveOperatorProfile(id, data, draft);
      showProfileStatus(draft ? "Operator profile progress saved." : "Profile Saved", draft ? "success" : "saved");
    }).finally(() => {
      savingOperator = false;
      studioOperator.disabled = studioOperator.options.length <= 1;
      loadProfiles.disabled = false;
    });
  }
  if (draft) {
    return submit(profile, async () => {
      storedProfile = await saveStoredProfile({ ...storedProfile, draft: data });
      unsaved.delete("");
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
    unsaved.delete("");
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
