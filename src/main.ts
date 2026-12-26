import { frame } from './frame';
import { GROUPS, ITEMS } from './items';
import './style.css';
frame({
  name: 'Approach', about: 'Bring aircraft home, from the control room and from the cockpit', strip: `${ITEMS.length} flying labs, all in your browser`, foot: 'The runway direction and length follow Dhaka’s real one. The entry points, airlines and procedures are invented. Not for flight training or real navigation.', groups: GROUPS, items: ITEMS,
  hero: async () => ({ lab: (await import('./labs/routes')).lab, line: 'Dhaka to New York, three ways round the world.' }),
  home: { how: ['Every picture here was taken from the page it opens. Open one and it runs in your own browser.', 'Aircraft, wind and wake follow simplified forms of the real physics. The flight model and the wake are written in Rust.'], tries: ['Land the 737 in a crosswind.', 'Board a full cabin from the back, then in any order at all.', 'Fail an engine one knot above V1.'], limits: ['Each page says at the bottom what it leaves out.'] },
});
