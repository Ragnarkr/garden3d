import * as THREE from "three";
import { state } from "./state.js";
import { elementFactories } from "./elements/index.js";
import { inspectorCopy, structuralElementTypes } from "./config.js";
import { applyInstanceState } from "./instance-core.js";

export function addElementAt(type, position) {
  const createInstance = elementFactories[type];
  if (!createInstance) return;
  const instance = createInstance({ id: state.nextInstanceId, position });
  state.nextInstanceId += 1;
  state.instances.push(instance);
  state.scene.add(instance.root);
  setSelection(instance);
  updateCanvasStatus();
}

export function setSelection(instance) {
  state.selectedInstance = instance;
  for (const item of state.instances) item.selectionRing.visible = item === instance;

  if (!instance) {
    state.transformControls.detach();
    state.inspector.classList.add("is-hidden");
    return;
  }

  state.transformControls.attach(instance.root);
  state.inspector.classList.remove("is-hidden");
  state.selectedTitle.textContent = instance.name;
  syncInspectorFromInstance(instance);
}

export function syncInspectorFromInstance(instance) {
  const copy = inspectorCopy[instance.type] ?? inspectorCopy.pavilion;
  state.opacityLabel.textContent = copy.opacity;
  state.layerLegend.textContent = structuralElementTypes.has(instance.type) ? "结构层" : "组成层";
  state.designNote.textContent = copy.note;
  document.querySelector("#explode").value = String(instance.state.explode);
  document.querySelector("#roofOpacity").value = String(instance.state.roofOpacity);
  document.querySelector("#labelsVisible").checked = instance.state.labelsVisible;
  document.querySelectorAll("[data-layer]").forEach((input) => {
    input.checked = instance.state.layers[input.dataset.layer];
  });
  document.querySelectorAll("[data-layer-label]").forEach((label) => {
    label.textContent = copy.layers[label.dataset.layerLabel];
  });
}

export function disposeInstance(instance) {
  if (!instance) return;
  instance.root.traverse((node) => {
    if (node.isMesh) {
      node.geometry?.dispose();
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      mats.forEach((m) => m?.dispose());
    }
  });
  state.scene.remove(instance.root);
}

export function replaceInstances(newInstances = []) {
  for (const instance of state.instances) {
    disposeInstance(instance);
  }
  state.instances = newInstances;
  setSelection(null);
  updateCanvasStatus();
}

export function removeInstance(instance) {
  if (!instance) return;
  disposeInstance(instance);
  state.instances = state.instances.filter((i) => i !== instance);
  if (state.selectedInstance === instance) {
    setSelection(null);
  }
  updateCanvasStatus();
}

export function updateCanvasStatus() {
  const isEmpty = state.instances.length === 0;
  state.emptyHint.classList.toggle("is-hidden", !isEmpty);
  state.statusReadout.textContent = `当前 ${state.instances.length} 个元素`;
}
