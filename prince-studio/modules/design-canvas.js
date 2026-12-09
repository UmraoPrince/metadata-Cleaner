window.PrinceDesignModules = window.PrinceDesignModules || {};

window.PrinceDesignModules.createDesignCanvas = function createDesignCanvas(canvas) {
  let elements = [];
  let selectedId = null;
  let nextId = 1;

  function getElements() {
    return elements;
  }

  function getSelected() {
    return elements.find(item => item.id === selectedId) || null;
  }

  function select(id) {
    selectedId = id;
    render();
  }

  function add(data) {
    const item = {
      id: nextId++,
      type: data.type || "text",
      text: data.text || "",
      shape: data.shape || "",
      x: data.x ?? 100,
      y: data.y ?? 100,
      width: data.width ?? 250,
      height: data.height ?? 70,
      color: data.color || "#243b64",
      background: data.background || "transparent",
      fontSize: data.fontSize || 30,
      bold: Boolean(data.bold),
      imageUrl: data.imageUrl || ""
    };

    elements.push(item);
    selectedId = item.id;

    render();

    return item;
  }

  function update(id, changes) {
    const item = elements.find(element => element.id === id);

    if (!item) return;

    Object.assign(item, changes);

    render();
  }

  function remove(id = selectedId) {
    if (id == null) return;

    elements = elements.filter(item => item.id !== id);
    selectedId = null;

    render();
  }

  function setBackground(color) {
    canvas.style.background = color;
  }

  function setElements(data) {
    elements = data.map(item => ({
      ...item,
      id: nextId++
    }));

    selectedId = null;
    render();
  }

  function render() {
    canvas.querySelectorAll(".design-element").forEach(node => {
      node.remove();
    });

    elements.forEach(item => {
      const node = document.createElement("div");

      node.className =
        "design-element" +
        (item.id === selectedId ? " selected" : "");

      node.dataset.id = item.id;

      Object.assign(node.style, {
        left: item.x + "px",
        top: item.y + "px",
        width: item.width + "px",
        height: item.height + "px",
        color: item.color,
        background: item.background,
        fontSize: item.fontSize + "px",
        fontWeight: item.bold ? "bold" : "normal"
      });

      if (item.type === "image") {
        const img = document.createElement("img");
        img.src = item.imageUrl;
        img.alt = "Design image";
        node.appendChild(img);
      } else if (item.type === "shape") {
        node.textContent = "";

        if (item.shape === "circle") {
          node.style.borderRadius = "50%";
        }

        if (item.shape === "line") {
          node.style.height = "4px";
          node.style.alignSelf = "center";
        }
      } else {
        node.textContent = item.text;
      }

      node.addEventListener("pointerdown", event => {
        if (event.target.classList.contains("resize-handle")) return;
        select(item.id);
      });

      if (item.id === selectedId) {
        const handle = document.createElement("span");
        handle.className = "resize-handle";
        node.appendChild(handle);
      }

      canvas.appendChild(node);
    });

    const empty = document.getElementById("canvasEmpty");
    empty.style.display = elements.length ? "none" : "grid";
  }

  return {
    add,
    update,
    remove,
    select,
    render,
    getElements,
    getSelected,
    setElements,
    setBackground
  };
};
