window.PrinceDesignModules = window.PrinceDesignModules || {};

window.PrinceDesignModules.enableElementMovement = function enableElementMovement(canvas, design) {
  let active = null;
  let mode = null;
  let startPointer = null;
  let initial = null;

  function getPoint(event) {
    const rect = canvas.getBoundingClientRect();

    return {
      x: (event.clientX - rect.left) * (900 / rect.width),
      y: (event.clientY - rect.top) * (600 / rect.height)
    };
  }

  canvas.addEventListener("pointerdown", event => {
    const node = event.target.closest(".design-element");

    if (!node) return;

    const id = Number(node.dataset.id);
    const item = design.getElements().find(el => el.id === id);

    if (!item) return;

    event.preventDefault();

    design.select(id);

    active = item;

    mode = event.target.classList.contains("resize-handle")
      ? "resize"
      : "move";

    startPointer = getPoint(event);

    initial = {
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height
    };

    node.setPointerCapture?.(event.pointerId);

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop, { once: true });
  });

  function move(event) {
    if (!active) return;

    const point = getPoint(event);

    const dx = point.x - startPointer.x;
    const dy = point.y - startPointer.y;

    if (mode === "move") {
      design.update(active.id, {
        x: Math.max(0, Math.min(900 - active.width, initial.x + dx)),
        y: Math.max(0, Math.min(600 - active.height, initial.y + dy))
      });
    }

    if (mode === "resize") {
      design.update(active.id, {
        width: Math.max(20, Math.min(900 - initial.x, initial.width + dx)),
        height: Math.max(20, Math.min(600 - initial.y, initial.height + dy))
      });
    }
  }

  function stop() {
    active = null;
    mode = null;

    window.removeEventListener("pointermove", move);
  }
};
