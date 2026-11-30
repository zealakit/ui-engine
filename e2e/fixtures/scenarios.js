import "./fakes/fake-editor.js";
import "./fakes/fake-grid.js";
import "./fakes/fake-select.js";
import "./fakes/fake-dialog.js";

const table = document.getElementById("table");
const input = document.getElementById("cell-input");
const select = document.getElementById("select-panel");
const editorMenu = document.getElementById("editor-menu");
const gridMenu = document.getElementById("grid-menu");
const editor = document.getElementById("editor");

window.__scenario = {
  openAll() {
    window.__editor.openTable();
    window.__grid.openEdit();
    window.__select.open();
  },
  state() {
    return {
      table: !table.hidden,
      edit: !input.hidden,
      select: !select.hidden,
      editorMenu: !editorMenu.hidden,
      gridMenu: !gridMenu.hidden,
      locked: document.documentElement.style.overflow === "hidden",
    };
  },
  log: () => window.__log.slice(),
  resetLog: () => {
    window.__log.length = 0;
  },
  activeId: () => document.activeElement?.id ?? "",
  caretInEditor() {
    const active = document.activeElement;
    const selection = getSelection();
    return Boolean(
      active !== null &&
      (active === editor || editor.contains(active)) &&
      selection !== null &&
      selection.anchorNode !== null &&
      editor.contains(selection.anchorNode),
    );
  },
};
