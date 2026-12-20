import { getUser } from "@netlify/identity";

const accountLink = document.getElementById("operator-account");

async function updateAccountLink() {
  const operator = await getUser();
  accountLink.textContent = operator ? "Manage Profile" : "Sign In";
  accountLink.href = operator ? "/operator/" : "/operator/?mode=signin";
}

window.addEventListener("pageshow", (event) => {
  if (event.persisted) void updateAccountLink();
});
void updateAccountLink();
