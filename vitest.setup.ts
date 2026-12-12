// jsdom has no canvas. The viewer handles a missing 2D context, so return null
// quietly instead of letting jsdom print "Not implemented" for every canvas.
if (typeof HTMLCanvasElement !== "undefined") {
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    value: () => null,
  });
}
