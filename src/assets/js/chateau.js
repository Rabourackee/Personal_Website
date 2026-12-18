// Château des Oiseaux: the build-up viewer. Each <img> in .cdo-build__frame is
// one stage of the same view, with its caption in data-step. The slider, the
// arrows, the arrow keys on the slider and a horizontal swipe on the picture
// move between them. Without this script the last stage shows on its own.
(function () {
  document.querySelectorAll(".cdo-build").forEach(function (fig) {
    var imgs = Array.prototype.slice.call(fig.querySelectorAll(".cdo-build__frame img"));
    var frame = fig.querySelector(".cdo-build__frame");
    var range = fig.querySelector(".cdo-build__range");
    var prev = fig.querySelector("[data-dir='-1']");
    var next = fig.querySelector("[data-dir='1']");
    var count = fig.querySelector(".cdo-build__count");
    var step = fig.querySelector(".cdo-build__step");
    var n = imgs.length;
    var at = 0;

    function pad(i) {
      return (i < 10 ? "0" : "") + i;
    }

    function show(i) {
      at = Math.max(0, Math.min(n - 1, i));
      imgs.forEach(function (img, k) {
        img.classList.toggle("is-on", k === at);
      });
      // the next picture is fetched before it is needed
      if (imgs[at + 1]) imgs[at + 1].loading = "eager";
      range.value = at + 1;
      range.setAttribute("aria-valuetext", "Stage " + (at + 1) + " of " + n + ": " + imgs[at].dataset.step);
      count.textContent = pad(at + 1) + " / " + pad(n);
      step.textContent = imgs[at].dataset.step;
      prev.disabled = at === 0;
      next.disabled = at === n - 1;
    }

    range.max = n;
    range.addEventListener("input", function () {
      show(range.valueAsNumber - 1);
    });
    [prev, next].forEach(function (b) {
      b.addEventListener("click", function () {
        show(at + Number(b.dataset.dir));
      });
    });

    // a dragged picture would start the browser's own image drag instead
    imgs.forEach(function (img) {
      img.draggable = false;
    });
    var x0 = null;
    frame.addEventListener("pointerdown", function (e) {
      x0 = e.clientX;
    });
    frame.addEventListener("pointerup", function (e) {
      if (x0 === null) return;
      var dx = e.clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 40) show(at + (dx < 0 ? 1 : -1));
    });
    frame.addEventListener("pointercancel", function () {
      x0 = null;
    });

    fig.querySelector(".cdo-build__controls").hidden = false;
    fig.classList.add("is-ready");
    show(0);
  });
})();

// The collection: every .cdo-art button carries its work's facts in data-*;
// a click shows it larger in the dialog, with the previous and next work.
(function () {
  var view = document.querySelector(".cdo-view");
  if (!view || !view.showModal) return;
  var arts = Array.prototype.slice.call(document.querySelectorAll(".cdo-art:not(.cdo-art--example)"));
  var img = view.querySelector(".cdo-view__pic img");
  var title = view.querySelector(".cdo-view__title");
  var artist = view.querySelector(".cdo-view__artist");
  var facts = view.querySelector(".cdo-view__facts");
  var count = view.querySelector(".cdo-view__count");
  var at = 0;
  var opener = null; // the example button, when it opened the dialog

  function row(dt, dd, href) {
    if (!dd) return;
    var div = document.createElement("div");
    var t = document.createElement("dt");
    var d = document.createElement("dd");
    t.textContent = dt;
    if (href) {
      var a = document.createElement("a");
      a.href = href;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = dd + " ↗";
      d.appendChild(a);
    } else {
      d.textContent = dd;
    }
    div.append(t, d);
    facts.appendChild(div);
  }

  function show(i) {
    at = (i + arts.length) % arts.length;
    var b = arts[at].dataset;
    var small = arts[at].querySelector("img");
    img.src = small.currentSrc || small.src;
    img.alt = small.alt;
    title.textContent = b.t;
    artist.textContent = [b.a, b.d].filter(Boolean).join(", ");
    facts.replaceChildren();
    row("size", b.size);
    row("hangs in", b.room);
    row("also in", b.also);
    row("note", b.note);
    row("photo", [b.lic, b.by].filter(Boolean).join(", "));
    row("source", b.page ? "Wikimedia Commons" : "", b.page);
    count.textContent = at + 1 + " / " + arts.length;
  }

  arts.forEach(function (b, i) {
    b.addEventListener("click", function () {
      opener = null;
      show(i);
      view.showModal();
    });
  });
  // the example before the walls opens its own place in the sequence
  document.querySelectorAll(".cdo-art--example").forEach(function (b) {
    b.addEventListener("click", function () {
      var i = arts.findIndex(function (x) { return x.dataset.t === b.dataset.same; });
      if (i < 0) return;
      opener = b;
      show(i);
      view.showModal();
    });
  });
  view.querySelector("[data-go='-1']").addEventListener("click", function () {
    show(at - 1);
  });
  view.querySelector("[data-go='1']").addEventListener("click", function () {
    show(at + 1);
  });
  view.querySelector(".cdo-view__close").addEventListener("click", function () {
    view.close();
  });
  view.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft") show(at - 1);
    if (e.key === "ArrowRight") show(at + 1);
  });
  // a click on the dark surround closes it
  view.addEventListener("click", function (e) {
    if (e.target === view) view.close();
  });
  view.addEventListener("close", function () {
    (opener || arts[at]).focus();
  });

  // on a touch screen the hint says "Tap"
  var verb = document.querySelector(".cdo-coll__verb");
  if (verb && !matchMedia("(hover: hover) and (pointer: fine)").matches) verb.textContent = "Tap";

  // with a mouse, a black disc saying "open" follows the pointer over a work
  var cursor = document.querySelector(".cdo-cursor");
  if (!cursor || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  document.documentElement.classList.add("has-cdo-cursor");
  document.addEventListener("pointermove", function (e) {
    cursor.style.transform = "translate3d(" + e.clientX + "px," + e.clientY + "px,0)";
    var on = !view.open && e.target.closest && e.target.closest(".cdo-art");
    cursor.classList.toggle("is-on", !!on);
  }, { passive: true });
  document.addEventListener("scroll", function () {
    cursor.classList.remove("is-on");
  }, { passive: true });
  view.addEventListener("close", function () {
    cursor.classList.remove("is-on");
  });
})();
