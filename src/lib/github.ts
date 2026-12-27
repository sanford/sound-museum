/** A link that starts a new issue from one of the forms in .github/ISSUE_TEMPLATE. */
export const newIssue = (form: string, title = '') =>
  `https://github.com/sanford/sound-museum/issues/new?template=${form}${title && `&title=${encodeURIComponent(title)}`}`;
