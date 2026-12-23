/** Example data for the landing page. Every place that shows it says so. */
export const EXAMPLE = [
  { name: "Amara Osei", address: "0x3f…91c2", amount: 6200, handle: "0x7be2104fc9a35d18e6720bd4419cf53a8e06d127b45f" },
  { name: "Jonas Weber", address: "0xa8…4e07", amount: 4850, handle: "0x19f4c83e6b02da75418fe3906cb72d50a94e1fc3380b" },
  { name: "Mei Tanaka", address: "0x5c…d3b8", amount: 7100, handle: "0xe35a077c12bf946de80149a3f65c2bd87013c6e94fa2" },
  { name: "Rafael Costa", address: "0xe1…07fa", amount: 3900, handle: "0x42d10b9ef8573ac60e2fb4951de867a30c79f2184eb6" },
];
export const EXAMPLE_TOTAL = "0xc06b3fd2714ea985f0173c5ae28d4bb690f7125ec3a4";
export const money = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2 });
