/**
 * Composed-tree helpers (E22).
 *
 * `Node.contains` and `compareDocumentPosition` stop at a shadow boundary: a
 * target inside a shadow root is not "contained" by a host's ancestor, and two
 * nodes from different shadow trees compare as disconnected. Regions, F6 order
 * and modal containment must follow what the user sees (the composed tree), so
 * every check walks `node → parentNode`, stepping from a shadow root to its
 * host, and only falls back to `compareDocumentPosition` for siblings that
 * really share a tree.
 */

function isShadowRoot(node: Node | null): node is ShadowRoot {
  return node !== null && node.nodeType === 11 && "host" in node;
}

/**
 * The node's parent in the composed tree.
 *
 * A shadow root is transparent: its children's composed parent is the host.
 *
 * @param node Any node.
 * @returns The composed parent, or `null` at the document.
 */
export function composedParent(node: Node): Node | null {
  const parent = node.parentNode;
  if (parent === null) {
    const root = node.getRootNode();
    return isShadowRoot(root) && root !== node ? root.host : null;
  }
  if (isShadowRoot(parent)) {
    return parent.host;
  }
  return parent;
}

/**
 * Whether `ancestor` contains `node` in the composed tree (E22).
 *
 * Unlike `Element.contains`, a target inside a descendant's shadow root counts:
 * the walk steps out through `ShadowRoot.host` until it meets `ancestor`.
 *
 * @param ancestor The candidate container.
 * @param node The candidate descendant.
 */
export function composedContains(ancestor: Node, node: Node): boolean {
  // A non-DOM node (a test double, a foreign-realm object) cannot be walked;
  // fall back to plain containment so callers never see a TypeError.
  if (typeof (node as Node).getRootNode !== "function") {
    return typeof (ancestor as Element).contains === "function"
      ? (ancestor as Element).contains(node)
      : ancestor === node;
  }
  let current: Node | null = node;
  while (current !== null) {
    if (current === ancestor) {
      return true;
    }
    current = composedParent(current);
  }
  return false;
}

/** The composed path from the root document down to `node`. */
function composedChain(node: Node): Node[] {
  const chain: Node[] = [];
  let current: Node | null = node;
  while (current !== null) {
    chain.push(current);
    current = composedParent(current);
  }
  return chain.reverse();
}

/**
 * Document order in the composed tree (E22).
 *
 * Two nodes in different shadow trees are ordered by the outermost hosts that
 * share a tree, so F6 visits a region inside a custom element where a reader
 * would expect it. Nodes of a host's shadow tree sort after its light-DOM
 * children when the two trees are compared (their composed paths diverge at the
 * host, and the shadow branch has no common tree with the light one).
 *
 * @param left The first node.
 * @param right The second node.
 * @returns A negative number when `left` comes first, positive when it comes
 *   last, `0` when they are the same node.
 */
export function composedCompare(left: Node, right: Node): number {
  if (left === right) {
    return 0;
  }

  const leftChain = composedChain(left);
  const rightChain = composedChain(right);
  let index = 0;
  while (
    index < leftChain.length &&
    index < rightChain.length &&
    leftChain[index] === rightChain[index]
  ) {
    index += 1;
  }

  // One chain is a prefix of the other: that node is an ancestor.
  if (index === leftChain.length) {
    return -1;
  }
  if (index === rightChain.length) {
    return 1;
  }

  const leftNode = leftChain[index];
  const rightNode = rightChain[index];
  if (leftNode === undefined || rightNode === undefined) {
    return 0;
  }

  const position = leftNode.compareDocumentPosition(rightNode);
  if (position & 4 /* DOCUMENT_POSITION_FOLLOWING */) {
    return -1;
  }
  if (position & 2 /* DOCUMENT_POSITION_PRECEDING */) {
    return 1;
  }

  // Disconnected (different trees under the same host): keep shadow-tree nodes
  // after light-DOM ones, and otherwise preserve registration order.
  const leftShadow = isShadowRoot(leftNode.getRootNode());
  const rightShadow = isShadowRoot(rightNode.getRootNode());
  if (leftShadow !== rightShadow) {
    return leftShadow ? 1 : -1;
  }
  return 0;
}
