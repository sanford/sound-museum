/** The menu at the top of every page and the footer at the bottom. `vite.config.ts` puts them wherever a page says `<!-- menu -->` and `<!-- footer -->`. */

const LOGO = '<svg viewBox="0 0 49 48" aria-hidden="true"><rect x="0" y="16" width="4" height="8"/><rect x="5" y="6" width="4" height="18"/><rect x="10" y="2" width="4" height="22"/><rect x="15" y="6" width="4" height="18"/><rect x="20" y="16" width="4" height="8"/><rect x="25" y="24" width="4" height="8"/><rect x="30" y="24" width="4" height="18"/><rect x="35" y="24" width="4" height="22"/><rect x="40" y="24" width="4" height="18"/><rect x="45" y="24" width="4" height="8"/></svg>';

/** Each item: its name, where it goes from the home page, and the folders of the pages that belong to it. */
export const MENU: [name: string, to: string, pages: string[]][] = [
  ['Games', '#games', ['defender', 'stargate', 'robotron', 'joust', 'sinistar', 'qbert', 'pacman']],
  ['Tricks', '#tricks', []],
  ['Sound map', '#map', []],
  ['What is sound?', 'primer/', ['primer', 'board']],
  ['Speech chip', 'speech/', ['speech']],
  ['Synth', 'synth/', ['synth']],
  ['BLIP-64', 'blip/', ['blip']],
];

/** The menu for the page in a folder, or for the home page when the folder is ''. */
export function menu(folder: string): string {
  const up = folder ? '../' : '';
  const items = MENU.map(([name, to, pages]) => {
    // `page` is for the very page the item opens, and `true` for another page that belongs to it
    const here = !pages.includes(folder) ? '' : ` aria-current="${to === `${folder}/` ? 'page' : 'true'}"`;
    return `<a${here} href="${up}${to}">${name}</a>`;
  });
  return `<nav class="top" aria-label="Museum"><div class="wrap"><a class="brand" href="${up || './'}">${LOGO}<span>Digital Sound Museum</span></a>${items.join('')}</div></nav>`;
}

const REPO = 'https://github.com/sanford/sound-museum';

/** What the museum asks of its visitors, and where each link goes. */
export const HELP: [name: string, to: string][] = [
  ['Suggest a game, a device or a sound', `${REPO}/issues/new?template=suggestion.yml`],
  ['Tell us what we got wrong', `${REPO}/issues/new?template=correction.yml`],
  ['See what others have asked for', `${REPO}/issues`],
  ['Read the code on GitHub', REPO],
];

/** The footer for the page in a folder, or for the home page when the folder is ''. */
export function footer(folder: string): string {
  const up = folder ? '../' : '';
  const list = (items: [string, string][]) => `<ul>${items.map(([name, to]) => `<li><a href="${to}">${name}</a></li>`).join('')}</ul>`;
  return `<footer class="foot"><div class="wrap">`
    + `<div class="foot-about"><a class="brand" href="${up || './'}">${LOGO}<span>Digital Sound Museum</span></a><p>A love letter to the sound designs of the 1980s and beyond.</p></div>`
    + `<nav aria-label="All of the museum"><b>Visit</b>${list(MENU.map(([name, to]) => [name, up + to]))}</nav>`
    + `<div><b>Help the museum</b>${list(HELP)}</div>`
    + `<small>A fan project, with no connection to the people who own these games. The games and their names belong to them. The museum’s own code is free to use under the <a href="${REPO}/blob/main/LICENSE">MIT License</a>.</small>`
    + `</div></footer>`;
}
