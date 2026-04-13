function isChessTab(url) {
  return /^https?:\/\/(www\.)?chess\.com\//i.test(url || "");
}

function isMissingReceiverError(error) {
  const message = error?.message || String(error || "");
  return (
    message.includes("Receiving end does not exist") ||
    message.includes("Could not establish connection")
  );
}

async function ensureContentScriptInjected(tab) {
  if (!tab?.id || !isChessTab(tab.url) || !extensionAPI.raw?.scripting) {
    return false;
  }

  await extensionAPI.raw.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["js/extension-api.js", "js/content.js"],
  });

  return true;
}

async function sendMessageToTab(tab, message) {
  try {
    return await extensionAPI.tabs.sendMessage(tab.id, message);
  } catch (error) {
    if (!isMissingReceiverError(error)) {
      throw error;
    }

    const injected = await ensureContentScriptInjected(tab);
    if (!injected) {
      throw error;
    }

    return extensionAPI.tabs.sendMessage(tab.id, message);
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  try {
    // Load preferences
    const result = await extensionAPI.storage.local.get([
      "playerColor",
      "autoAnalyzeEnabled",
    ]);

    // Set color toggle
    const colorToggle = document.getElementById("colorToggle");
    const colorOptions = colorToggle.querySelectorAll(".color-option");

    if (result.playerColor) {
      colorToggle.dataset.selected = result.playerColor;
      colorOptions.forEach((option) => {
        option.classList.toggle(
          "selected",
          option.dataset.color === result.playerColor
        );
      });
    }

    // Set button state
    const analyzeButton = document.getElementById("analyze");
    analyzeButton.classList.toggle(
      "active",
      result.autoAnalyzeEnabled || false
    );
    analyzeButton.textContent = result.autoAnalyzeEnabled
      ? "Auto Analyze: ON"
      : "Auto Analyze: OFF";

    // Color toggle click handler
    colorToggle.addEventListener("click", async (event) => {
      const newColor =
        colorToggle.dataset.selected === "white" ? "black" : "white";
      colorToggle.dataset.selected = newColor;

      colorOptions.forEach((option) => {
        option.classList.toggle("selected", option.dataset.color === newColor);
      });

      await extensionAPI.storage.local.set({ playerColor: newColor });
      console.log("Color preference saved:", newColor);

      // If auto-analyze is enabled, restart with new color
      const state = await extensionAPI.storage.local.get("autoAnalyzeEnabled");
      if (state.autoAnalyzeEnabled) {
        const tabs = await extensionAPI.tabs.query({
          active: true,
          currentWindow: true,
        });
        await sendMessageToTab(tabs[0], {
          action: "colorChanged",
          color: newColor,
        });
      }
    });
  } catch (error) {
    console.error("Error loading preferences:", error);
  }
});

document.getElementById("analyze").addEventListener("click", async () => {
  try {
    const tabs = await extensionAPI.tabs.query({
      active: true,
      currentWindow: true,
    });
    const activeTab = tabs[0];

    // Toggle auto-analyze state
    const result = await extensionAPI.storage.local.get("autoAnalyzeEnabled");
    const newState = !result.autoAnalyzeEnabled;
    await extensionAPI.storage.local.set({ autoAnalyzeEnabled: newState });

    // Update button appearance
    const button = document.getElementById("analyze");
    button.classList.toggle("active", newState);
    button.textContent = newState ? "Auto Analyze: ON" : "Auto Analyze: OFF";

    // Notify content script
    await sendMessageToTab(activeTab, {
      action: "toggleAutoAnalyze",
      enabled: newState,
    });
  } catch (error) {
    console.error("Error:", error);
  }
});
