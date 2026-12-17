// Enhance plain, selectable contact text. No mail client or clipboard read is needed.
function addCopyButton(source, kind, label) {
  if (!source) return;
  const controls = document.createElement("div");
  controls.className = "copy-controls";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "copy-" + kind;
  button.textContent = label;
  const result = document.createElement("span");
  result.setAttribute("role", "status");
  controls.append(button, result);
  source.after(controls);

  button.addEventListener("click", async () => {
    result.textContent = "";
    try {
      await navigator.clipboard.writeText(source.textContent.trim());
      result.textContent = "コピーしました。";
    } catch {
      const selection = window.getSelection();
      if (selection) selection.selectAllChildren(source);
      result.textContent = "選択した部分を手動でコピーしてください。";
    }
  });
}

addCopyButton(document.querySelector(".contact-email, .inquiry-address"), "address", "アドレスをコピー");
addCopyButton(document.querySelector(".mail-example"), "example", "文例をコピー");
