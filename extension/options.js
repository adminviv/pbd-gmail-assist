const key = document.getElementById("key");
const ws = document.getElementById("ws");
const model = document.getElementById("model");
const saved = document.getElementById("saved");

chrome.storage.local.get(["apiKey", "workspaceId", "model"]).then((s) => {
  if (s.apiKey) key.value = s.apiKey;
  if (s.workspaceId) ws.value = s.workspaceId;
  if (s.model) model.value = s.model;
});

document.getElementById("save").addEventListener("click", async () => {
  const apiKey = key.value.trim();
  if (!apiKey.startsWith("sk-ant-")) {
    saved.textContent = apiKey ? "That doesn't look like a Claude API key (it starts with sk-ant-)." : "Paste the API key first.";
    saved.style.color = "#b3261e";
    return;
  }
  await chrome.storage.local.set({ apiKey, workspaceId: ws.value.trim(), model: model.value });
  saved.style.color = "";
  saved.textContent = "Saved";
  setTimeout(() => (saved.textContent = ""), 2000);
});

// For a new or lost computer: wipes the key from this browser.
document.getElementById("remove").addEventListener("click", async () => {
  await chrome.storage.local.remove(["apiKey", "workspaceId"]);
  key.value = "";
  ws.value = "";
  saved.style.color = "";
  saved.textContent = "Key removed from this browser";
});
