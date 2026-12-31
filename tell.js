// two tiles on the home page. tap a question and the line under it says what my tool really answered
for (const seg of document.querySelectorAll("[data-tell]")) {
  const say = seg.parentElement.querySelector(".say");
  seg.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    [...seg.children].forEach((o, i) => { o.setAttribute("aria-pressed", o === b); if (o === b) seg.style.setProperty("--i", i); });
    say.textContent = b.dataset.say;
  });
}
