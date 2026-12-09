window.PrinceDesignModules = window.PrinceDesignModules || {};

window.PrinceDesignModules.createDesignLayers = function createDesignLayers(design, listElement) {
  function render() {
    listElement.innerHTML = "";

    const items = [...design.getElements()].reverse();

    items.forEach(item => {
      const row = document.createElement("div");

      row.className = "layer-item";

      if (design.getSelected()?.id === item.id) {
        row.classList.add("active");
      }

      const label =
        item.type === "text" ? item.text :
        item.type === "image" ? "Image" :
        item.shape || "Shape";

      const name = document.createElement("span");
      name.textContent = label.substring(0, 22) || "Untitled";

      row.appendChild(name);

      row.addEventListener("click", () => {
        design.select(item.id);
        render();
      });

      listElement.appendChild(row);
    });
  }

  function move(direction) {
    const selected = design.getSelected();

    if (!selected) return;

    const elements = design.getElements();
    const index = elements.findIndex(item => item.id === selected.id);

    const next = index + direction;

    if (next < 0 || next >= elements.length) return;

    [elements[index], elements[next]] =
      [elements[next], elements[index]];

    design.render();
    render();
  }

  return {
    render,
    forward: () => move(1),
    backward: () => move(-1)
  };
};
