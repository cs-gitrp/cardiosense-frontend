/** Typeset quotes for text that arrives typed on a keyboard: 'can't' becomes 'can’t', and "x" becomes “x”. */
export const curly = (s: string) => s.replace(/(\w)'(?=\w)/g, "$1’").replace(/(\w)'(?=[\s.,;:)]|$)/g, "$1’").replace(/"([^"\n]+)"/g, "“$1”");
