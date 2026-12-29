/** Every place in CardioSense, shared by the header, the index of rooms and the footer. */
export type Place = { href: string; name: string; what: string };

export const NAV_LINKS: readonly { href: string; name: string; also?: readonly string[] }[] = [
  { href: "/read", name: "Read" },
  { href: "/learn", name: "Learn" },
  { href: "/my-heart", name: "My heart" },
  { href: "/guide", name: "CardioBot" },
  { href: "/evidence", name: "Under the hood", also: ["/research", "/data", "/limits", "/changes"] },
];

export const ROOMS: readonly { verb: string; places: readonly Place[] }[] = [
  { verb: "Read", places: [
    { href: "/read", name: "Read a recording", what: "A file, a photo, a scan or a watch strip" },
    { href: "/see", name: "See your heart", what: "One beat as a heart, a loop and a sound" },
  ] },
  { verb: "Keep", places: [
    { href: "/my-heart", name: "My heart", what: "Your readings over time, on this device" },
    { href: "/my-heart/watch", name: "Watch diary", what: "Every strip, day by day" },
    { href: "/my-heart/experiments", name: "Experiments", what: "Ask your own heart a question" },
  ] },
  { verb: "Ask", places: [
    { href: "/guide", name: "CardioBot", what: "A conversation about hearts, with sources" },
  ] },
  { verb: "Learn", places: [
    { href: "/learn", name: "The heart atlas", what: "71 findings, each with real ECGs" },
    { href: "/learn/playground", name: "Playground", what: "Bend a heartbeat and watch it read" },
    { href: "/learn/habits", name: "Everyday habits", what: "What helps most hearts, with sources" },
  ] },
  { verb: "Test", places: [
    { href: "/lab/break-it", name: "Break it yourself", what: "Damage an ECG until it gives up" },
    { href: "/lab/clinical", name: "Risk Lab", what: "A score you can check by hand" },
    { href: "/lab/viewer", name: "The viewer", what: "Paper, calipers and true scale" },
  ] },
  { verb: "Check", places: [
    { href: "/evidence", name: "Evidence", what: "How well each finding is read" },
    { href: "/see/map", name: "The model’s map", what: "21,799 ECGs, placed by likeness" },
    { href: "/research", name: "Research desk", what: "Every idea, and the rule it had to meet" },
    { href: "/data", name: "Data map", what: "Where the recordings came from" },
    { href: "/limits", name: "Limits", what: "What CardioSense won’t do" },
    { href: "/changes", name: "What changed", what: "New and fixed, day by day" },
  ] },
];
