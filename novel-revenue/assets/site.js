const copyButton = document.getElementById("copy-checklist");
const copyStatus = document.getElementById("copy-status");

copyButton.addEventListener("click", async () => {
  const topics = [...document.querySelectorAll("#partner-checklist li")];
  const checklist = [
    "小说业务合作沟通",
    ...topics.map((topic, index) => {
      const title = topic.querySelector("strong").textContent;
      const question = topic.querySelector("span").textContent;
      return `${index + 1}. ${title}　${question}`;
    }),
  ].join("\n");

  copyStatus.hidden = false;
  try {
    await navigator.clipboard.writeText(checklist);
    copyStatus.textContent = "已复制。可以粘贴到聊天窗口发给对接人。";
  } catch {
    copyStatus.textContent = "可以选中清单文字，手动复制。";
  }
});
