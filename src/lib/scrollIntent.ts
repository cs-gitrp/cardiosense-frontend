/** Which way a person is really scrolling: 1 down, -1 up, 0 not enough to tell.
 *  A page that grows or shrinks makes the browser nudge the scroll by itself; that is not the person, and is ignored. */
export function scrollIntent(need = 16, read = () => ({ y: window.scrollY, h: document.documentElement.scrollHeight })) {
  let { y: last, h: height } = read(), sum = 0;
  return (): -1 | 0 | 1 => {
    const { y, h } = read(), dy = h === height ? y - last : 0;
    last = y; height = h;
    if (dy) sum = Math.sign(dy) === Math.sign(sum) ? sum + dy : dy;
    return sum > need ? 1 : sum < -need ? -1 : 0;
  };
}
