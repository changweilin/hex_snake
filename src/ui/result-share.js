export function resultShareText(data) {
  return [data?.text, data?.url].filter(Boolean).join("\n");
}

export function createResultShareController({
  uiDom,
  uiReplay,
  getLastResultShareData,
  setLastResultShareDataValue,
  getResultShareInProgress,
  isGameOver,
}) {
  function updateMatchHistorySharePanel() {
    if (!uiDom.matchHistorySharePreview) return;
    const shareData = getLastResultShareData();
    const inProgress = getResultShareInProgress();
    const hasShareData = Boolean(shareData);
    uiDom.matchHistoryShareEmpty.hidden = hasShareData;
    uiDom.matchHistoryShareContent.hidden = !hasShareData;
    uiDom.matchHistorySharePreview.textContent = hasShareData
      ? resultShareText(shareData)
      : "";
    uiDom.matchHistoryShareCopyButton.disabled = !hasShareData || inProgress;
    uiDom.matchHistorySystemShareButton.disabled = !hasShareData || inProgress;
  }

  function setResultShareStatus(text = "", state = "") {
    uiDom.shareResultStatus.textContent = text;
    uiDom.shareResultStatus.hidden = !text;
    uiDom.resultSharePanel.hidden = !text;
    if (state) uiDom.shareResultStatus.dataset.state = state;
    else delete uiDom.shareResultStatus.dataset.state;
    updateMatchHistorySharePanel();
  }

  function updateResultSharePanel() {
    const shareData = getLastResultShareData();
    const inProgress = getResultShareInProgress();
    const replayMode =
      typeof uiReplay.isPlaybackMode === "function" &&
      uiReplay.isPlaybackMode();
    const visible =
      Boolean(shareData) &&
      isGameOver() &&
      !replayMode &&
      !uiDom.overlayTitle.hidden;
    uiDom.replayArchiveButton.hidden = !visible;
    uiDom.overlayText.classList.toggle(
      "is-copyable-result",
      visible && !inProgress,
    );
    if (visible) {
      uiDom.overlayText.setAttribute("role", "button");
      uiDom.overlayText.setAttribute("tabindex", "0");
      uiDom.overlayText.setAttribute("title", "點擊複製對戰結果");
      uiDom.overlayText.setAttribute(
        "aria-label",
        `${uiDom.overlayText.textContent.trim()}。點擊複製對戰結果。`,
      );
    } else {
      uiDom.overlayText.classList.remove("is-copyable-result");
      uiDom.overlayText.removeAttribute("role");
      uiDom.overlayText.removeAttribute("tabindex");
      uiDom.overlayText.removeAttribute("title");
      uiDom.overlayText.removeAttribute("aria-label");
      setResultShareStatus("");
    }
    updateMatchHistorySharePanel();
  }

  function setLastResultShareData(data) {
    setLastResultShareDataValue(data || null);
    if (!getLastResultShareData()) setResultShareStatus("");
    updateResultSharePanel();
  }

  return {
    updateMatchHistorySharePanel,
    setResultShareStatus,
    updateResultSharePanel,
    setLastResultShareData,
  };
}
