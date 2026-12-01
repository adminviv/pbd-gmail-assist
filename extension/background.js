import { DEFAULT_MODEL, PROMPT_FILES, buildSystem, generateReplies } from "./lib/generate.js";
import { citation, relatedPapers, threadText } from "./lib/papers.js";

let systemPrompt;
let paperIndex;

async function getPapers() {
  paperIndex ||= await fetch(chrome.runtime.getURL("papers.json")).then((r) => r.json());
  return paperIndex;
}

async function getSystem() {
  if (!systemPrompt) {
    const parts = await Promise.all(
      PROMPT_FILES.map((p) => fetch(chrome.runtime.getURL(p)).then((r) => r.text()))
    );
    systemPrompt = buildSystem(parts);
  }
  return systemPrompt;
}

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

// First install: open the key screen straight away, so setup is one step.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") chrome.runtime.openOptionsPage();
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "generate") {
    (async () => {
      const { apiKey, workspaceId, model } = await chrome.storage.local.get(["apiKey", "workspaceId", "model"]);
      if (!apiKey) {
        sendResponse({ error: "No API key yet. Open the extension's settings and paste the PBD key." , needsSetup: true });
        return;
      }
      try {
        const result = await generateReplies({
          apiKey,
          workspaceId,
          model: model || DEFAULT_MODEL,
          system: await getSystem(),
          thread: msg.thread,
          notes: msg.notes,
        });
        sendResponse({ options: result.options, ms: result.ms });
      } catch (e) {
        sendResponse({ error: e.message });
      }
    })();
    return true; // keep the channel open for the async response
  }
  if (msg.type === "papers") {
    // Local lookup in the PeroxiOS paper list; no API call.
    getPapers()
      .then((index) => relatedPapers(index, threadText(msg.thread, msg.notes))
        .map((p) => ({ title: p.title, author: p.author, year: p.year, journal: p.journal, open: p.open,
                       link: p.link, citation: citation(p) })))
      .then((papers) => sendResponse({ papers }), (e) => sendResponse({ papers: [], error: e.message }));
    return true;
  }
  if (msg.type === "openOptions") {
    chrome.runtime.openOptionsPage();
  }
});
