import type { MentionCandidate } from '../src/rich-text/core';

/** Documents a check opens the editor on: stored markdown, as an app stores it. */
export const FIXTURES = {
  empty: '',
  link: 'see [the documents](https://ok.test/d) here',
  // Long enough to wrap over the whole box, so a tap in the middle of the
  // field lands inside the link.
  longlink:
    '[a long link whose words run on across several lines of the box so that a tap in the middle of the field lands inside the link](https://ok.test/long)',
  rich:
    'Plain, **bold**, *italic* and a [link](https://ok.test/r?a=1&b=2).\n\n- one\n- two\n\n1. first\n2. second\n\nA literal \\* star.',
  itembreak: '- word\n  meaning\n- next',
  listlink: '- one\n\nsee [docs](https://ok.test/e)',
  arabic: 'مرحبا بكم في الدرس\n\nAn English line\n\n- عنصر عربي\n- English item',
} as const;

export const PEOPLE: MentionCandidate[] = [
  { uid: 'u-sara', displayName: 'Sara Example', email: 'sara@example.org' },
  { uid: 'u-omar', displayName: 'Omar Example', email: 'omar@example.org' },
];
