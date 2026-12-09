window.PrinceDesignModules = window.PrinceDesignModules || {};

window.PrinceDesignModules.createDesignHistory = function createDesignHistory(design, onChange = () => {}) {
  const history = [];
  let currentIndex = -1;

  function snapshot() {
    return {
      elements: JSON.parse(JSON.stringify(design.getElements())),
      background: document.getElementById("designCanvas").style.background
    };
  }

  function save() {
    const state = snapshot();
    const serialized = JSON.stringify(state);

    if (
      currentIndex >= 0 &&
      JSON.stringify(history[currentIndex]) === serialized
    ) {
      return;
    }

    history.splice(currentIndex + 1);

    history.push(state);

    if (history.length > 50) {
      history.shift();
    }

    currentIndex = history.length - 1;

    onChange();
  }

  function restore(index) {
    if (index < 0 || index >= history.length) return;

    currentIndex = index;

    const state = history[currentIndex];

    design.setElements(
      JSON.parse(JSON.stringify(state.elements))
    );

    design.setBackground(state.background);

    onChange();
  }

  function undo() {
    restore(currentIndex - 1);
  }

  function redo() {
    restore(currentIndex + 1);
  }

  function canUndo() {
    return currentIndex > 0;
  }

  function canRedo() {
    return currentIndex < history.length - 1;
  }

  return {
    save,
    undo,
    redo,
    canUndo,
    canRedo
  };
};
