const A = window.__engineA;
const B = window.__engineB;
const V2 = window.__engineV2;

const aPanel = document.getElementById("a-panel");
const bPanel = document.getElementById("b-panel");
const v2Panel = document.getElementById("v2-panel");

let aLayer = null;
let bLayer = null;
let v2Layer = null;
window.__copyLog = [];

function releaseA() {
  aLayer?.release();
  aLayer = null;
  aPanel.hidden = true;
}

function releaseB() {
  bLayer?.release();
  bLayer = null;
  bPanel.hidden = true;
}

window.__fixture = {
  openA() {
    aPanel.hidden = false;
    aLayer = A.createLayer({
      element: aPanel,
      onDismiss: (reason) => {
        window.__copyLog.push(`a:${reason}`);
        releaseA();
      },
    });
    return aLayer.id;
  },
  openB() {
    bPanel.hidden = false;
    bLayer = B.createLayer({
      element: bPanel,
      parent: aLayer,
      onDismiss: (reason) => {
        window.__copyLog.push(`b:${reason}`);
        releaseB();
      },
    });
    return bLayer.id;
  },
  openV2() {
    v2Panel.hidden = false;
    v2Layer = V2.createLayer({
      element: v2Panel,
      onDismiss: (reason) => {
        window.__copyLog.push(`v2:${reason}`);
        v2Layer?.release();
        v2Layer = null;
        v2Panel.hidden = true;
      },
    });
    return v2Layer.id;
  },
  closeV2() {
    v2Layer?.release();
    v2Layer = null;
    v2Panel.hidden = true;
  },
  topA: () => A.getTopLayer()?.id ?? null,
  topB: () => B.getTopLayer()?.id ?? null,
  topV2: () => V2.getTopLayer()?.id ?? null,
  log: () => window.__copyLog.slice(),
  listeners: () => ({ ...window.__docListeners }),
};
