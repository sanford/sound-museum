/** Fill an element with text in which `words between backticks` are code. */
export function prose(host: Element, text: string) {
  host.replaceChildren(...text.split('`').map((part, i) => {
    if (i % 2 === 0) return part;
    const code = document.createElement('code');
    code.textContent = part;
    return code;
  }));
}
