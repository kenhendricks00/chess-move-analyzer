(function initPopup() {
    function isChessTab(url) {
        return /^https?:\/\/(www\.)?chess\.com\//i.test(url || "");
    }
    function isMissingReceiverError(error) {
        const message = error?.message || String(error || "");
        return (message.includes("Receiving end does not exist") ||
            message.includes("Could not establish connection") ||
            message.includes("message channel closed") ||
            message.includes("Extension context invalidated"));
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
        }
        catch (error) {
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
    const STRENGTH_PRESETS = {
        fast: { searchMode: "time", movetime: 500, depth: 12, hashMb: 64, threads: 2 },
        balanced: {
            searchMode: "time",
            movetime: 1500,
            depth: 18,
            hashMb: 128,
            threads: 4,
        },
        strong: {
            searchMode: "depth",
            movetime: 3000,
            depth: 20,
            hashMb: 256,
            threads: 4,
        },
        max: { searchMode: "depth", movetime: 5000, depth: 24, hashMb: 512, threads: 8 },
        ultimate: {
            searchMode: "depth",
            movetime: 8000,
            depth: 28,
            hashMb: 512,
            threads: 8,
        },
    };
    function buildAnalysisSettings(engineMode, strengthPreset, multiPv) {
        return {
            ...(STRENGTH_PRESETS[strengthPreset] || STRENGTH_PRESETS.strong),
            multiPv: Number.parseInt(multiPv, 10) || 1,
            engineMode,
        };
    }
    function normalizePredictionSide(value) {
        return value === "white" || value === "black" ? value : "both";
    }
    async function getCurrentEngineSettings() {
        const result = await extensionAPI.storage.local.get([
            "engineMode",
            "strengthPreset",
            "multiPv",
        ]);
        const engineMode = result.engineMode || "full";
        const strengthPreset = result.strengthPreset === "deep"
            ? "ultimate"
            : result.strengthPreset || "strong";
        const multiPv = result.multiPv || "2";
        return {
            engineMode,
            strengthPreset,
            multiPv,
            analysisSettings: buildAnalysisSettings(engineMode, strengthPreset, multiPv),
        };
    }
    async function notifySettingsChanged() {
        const state = await extensionAPI.storage.local.get("autoAnalyzeEnabled");
        if (!state.autoAnalyzeEnabled) {
            return;
        }
        const tabs = await extensionAPI.tabs.query({
            active: true,
            currentWindow: true,
        });
        const settings = await getCurrentEngineSettings();
        await sendMessageToTab(tabs[0], {
            action: "engineSettingsChanged",
            engineMode: settings.engineMode,
            analysisSettings: settings.analysisSettings,
        });
    }
    async function notifyDisplaySettingsChanged() {
        const state = await extensionAPI.storage.local.get([
            "autoAnalyzeEnabled",
            "playerColor",
            "showMoveHints",
        ]);
        if (!state.autoAnalyzeEnabled) {
            return;
        }
        const tabs = await extensionAPI.tabs.query({
            active: true,
            currentWindow: true,
        });
        await sendMessageToTab(tabs[0], {
            action: "displaySettingsChanged",
            color: normalizePredictionSide(state.playerColor),
            showMoveHints: state.showMoveHints !== false,
        });
    }
    document.addEventListener("DOMContentLoaded", async () => {
        try {
            // Load preferences
            const result = await extensionAPI.storage.local.get([
                "playerColor",
                "autoAnalyzeEnabled",
                "engineMode",
                "strengthPreset",
                "multiPv",
                "showMoveHints",
            ]);
            // Set color toggle
            const colorToggle = document.getElementById("colorToggle");
            const colorOptions = colorToggle.querySelectorAll(".color-option");
            const selectedColor = result.playerColor === "white" || result.playerColor === "black"
                ? result.playerColor
                : "both";
            colorToggle.dataset.selected = selectedColor;
            colorOptions.forEach((option) => {
                const colorOption = option;
                option.classList.toggle("selected", colorOption.dataset.color === selectedColor);
            });
            if (result.playerColor !== selectedColor) {
                await extensionAPI.storage.local.set({ playerColor: selectedColor });
            }
            // Set button state
            const analyzeButton = document.getElementById("analyze");
            analyzeButton.classList.toggle("active", result.autoAnalyzeEnabled || false);
            analyzeButton.textContent = result.autoAnalyzeEnabled
                ? "Auto Analyze: ON"
                : "Auto Analyze: OFF";
            const engineModeSelect = document.getElementById("engineMode");
            const strengthPresetSelect = document.getElementById("strengthPreset");
            const multiPvSelect = document.getElementById("multiPv");
            const showMoveHintsInput = document.getElementById("showMoveHints");
            engineModeSelect.value = result.engineMode || "full";
            strengthPresetSelect.value =
                result.strengthPreset === "deep"
                    ? "ultimate"
                    : result.strengthPreset || "strong";
            multiPvSelect.value = result.multiPv || "2";
            showMoveHintsInput.checked = result.showMoveHints !== false;
            engineModeSelect.addEventListener("change", async () => {
                await extensionAPI.storage.local.set({
                    engineMode: engineModeSelect.value,
                });
                await notifySettingsChanged();
            });
            strengthPresetSelect.addEventListener("change", async () => {
                await extensionAPI.storage.local.set({
                    strengthPreset: strengthPresetSelect.value,
                });
                await notifySettingsChanged();
            });
            multiPvSelect.addEventListener("change", async () => {
                await extensionAPI.storage.local.set({ multiPv: multiPvSelect.value });
                await notifySettingsChanged();
            });
            showMoveHintsInput.addEventListener("change", async () => {
                await extensionAPI.storage.local.set({
                    showMoveHints: showMoveHintsInput.checked,
                });
                await notifyDisplaySettingsChanged();
            });
            // Color toggle click handler
            colorToggle.addEventListener("click", async (event) => {
                const target = event.target;
                const selectedOption = target.closest(".color-option");
                if (!selectedOption) {
                    return;
                }
                const newColor = normalizePredictionSide(selectedOption?.dataset.color);
                colorToggle.dataset.selected = newColor;
                colorOptions.forEach((option) => {
                    const colorOption = option;
                    colorOption.classList.toggle("selected", colorOption.dataset.color === newColor);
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
        }
        catch (error) {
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
            const settings = await getCurrentEngineSettings();
            const displaySettings = await extensionAPI.storage.local.get([
                "playerColor",
                "showMoveHints",
            ]);
            // Notify content script
            await sendMessageToTab(activeTab, {
                action: "toggleAutoAnalyze",
                enabled: newState,
                color: normalizePredictionSide(displaySettings.playerColor),
                showMoveHints: displaySettings.showMoveHints !== false,
                engineMode: settings.engineMode,
                analysisSettings: settings.analysisSettings,
            });
        }
        catch (error) {
            console.error("Error:", error);
        }
    });
})();
