// Penglai: every .pl-art button carries its text in data-*; a click shows the
// picture large in the dialog, with the previous and next one.
(function () {
  var view = document.querySelector(".pl-view");
  if (!view || !view.showModal) return;
  var arts = Array.prototype.slice.call(document.querySelectorAll(".pl-art"));
  var q = function (s) { return view.querySelector(s); };
  var img = q(".pl-view__pic img");
  var link = q(".pl-view__src a");
  var at = 0;

  function show(i) {
    at = (i + arts.length) % arts.length;
    var d = arts[at].dataset;
    var small = arts[at].querySelector("img");
    img.src = small.currentSrc || small.src;
    img.alt = small.alt;
    q(".pl-view__t").textContent = d.t;
    q(".pl-view__a").textContent = d.a + ", " + d.d;
    q(".pl-view__note").textContent = d.note;
    link.textContent = d.src + " ↗";
    link.href = d.page;
    q(".pl-view__n").textContent = at + 1 + " / " + arts.length;
  }

  arts.forEach(function (b, i) {
    b.addEventListener("click", function () {
      show(i);
      view.showModal();
    });
  });
  view.querySelectorAll("[data-go]").forEach(function (b) {
    b.addEventListener("click", function () { show(at + Number(b.dataset.go)); });
  });
  q("[data-close]").addEventListener("click", function () { view.close(); });
  view.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft") show(at - 1);
    if (e.key === "ArrowRight") show(at + 1);
  });
  // A click on the empty space closes it. The img box fills its column and the
  // picture is fitted inside, so the bands beside the picture count as empty.
  function empty(e) {
    if (e.target === img) {
      if (!img.naturalWidth) return false;
      var r = img.getBoundingClientRect();
      var k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
      return Math.abs(e.clientX - (r.left + r.right) / 2) > img.naturalWidth * k / 2 ||
        Math.abs(e.clientY - (r.top + r.bottom) / 2) > img.naturalHeight * k / 2;
    }
    return !e.target.closest("p, .pl-view__nav");
  }
  // the press must start there too, so selecting text never closes it
  var pressed = false;
  view.addEventListener("pointerdown", function (e) { pressed = empty(e); });
  view.addEventListener("click", function (e) {
    if (pressed && empty(e)) view.close();
    pressed = false;
  });
  view.addEventListener("close", function () { arts[at].focus(); });

  var verb = document.querySelector(".pl-hint__verb");
  if (verb && !matchMedia("(hover: hover) and (pointer: fine)").matches) verb.textContent = "Tap";
})();
