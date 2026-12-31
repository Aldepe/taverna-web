/** What the browser of the unit tests does not know, although the pages count on it. Nothing moves in there. */
if (!('animate' in Element.prototype)) {
  Object.assign(Element.prototype, { animate: () => undefined });
}
if (!('showModal' in HTMLDialogElement.prototype)) {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    },
  });
}
if (!('scrollIntoView' in Element.prototype)) {
  Object.assign(Element.prototype, { scrollIntoView: () => undefined, scrollTo: () => undefined });
}

if (!('ResizeObserver' in globalThis)) {
  // Nothing has a size here, so it never changes.
  const nothing = () => undefined;
  Object.assign(globalThis, {
    ResizeObserver: class {
      observe = nothing;
      unobserve = nothing;
      disconnect = nothing;
    },
  });
}

export {};
