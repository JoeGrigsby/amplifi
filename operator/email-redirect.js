const callback = new URLSearchParams(location.hash.slice(1));
if (callback.has("confirmation_token") || callback.has("recovery_token") || callback.has("access_token") || callback.has("error")) {
  location.replace("/operator/" + location.hash);
}
