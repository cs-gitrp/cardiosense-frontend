/** `<div ref={facts} data-stack className="tbl">`: on a phone the table reads as a list (globals.css), so each cell carries
 *  its column's name. The names come from the table's own head, and rows added later get them too. */
export function facts(el: HTMLElement | null) {
  if (!el) return;
  const name = () => {
    const heads: string[] = [];
    for (const h of Array.from(el.querySelectorAll<HTMLTableCellElement>("thead tr:last-child > *"))) {
      // the name alone, without the small print under it
      const name = Array.from(h.childNodes).filter((n) => n.nodeName !== "SMALL").map((n) => n.textContent ?? "").join("").trim();
      for (let k = 0; k < h.colSpan; k++) heads.push(name);
    }
    for (const row of Array.from(el.querySelectorAll("tbody tr"))) {
      let at = 0;
      for (const cell of Array.from(row.children) as HTMLTableCellElement[]) {
        // a cell over several columns, or one that already says its column's name, needs no label
        const say = cell.tagName === "TD" && cell.colSpan === 1 && heads[at] !== cell.textContent?.trim() ? heads[at] : "";
        if (cell.tagName === "TD") cell.toggleAttribute("data-wide", !say);
        if (say) cell.setAttribute("data-l", say); else cell.removeAttribute("data-l");
        at += cell.colSpan;
      }
    }
  };
  name();
  if (typeof MutationObserver !== "undefined") new MutationObserver(name).observe(el, { childList: true, characterData: true, subtree: true });
}
