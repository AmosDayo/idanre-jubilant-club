import assert from "node:assert/strict";
import { position } from "../src/app/dashboard/finance/ledger.ts";
import { workbook } from "../src/app/dashboard/finance/workbook.ts";
const events = [];
function add(kind, amount, fields = {}) {
  events.push({
    kind,
    amount,
    seq: events.length + 1,
    note: "Test",
    day: "2024-02-01",
    ...fields,
  });
}
const bill = { member: "1", period: "2023-11-01" };
add("Opening", 500);
add("Investment", 200, { rate: 10, maturity: "2025-01-31" });
add("Dues", 80, bill);
add("Payment", 60, bill);
add("Expense", 20, { note: "[Welfare] Support" });
add("Income", 30, { day: "2023-02-28" });
add("Income", 100);
add("Reverse", 0, { target: 7 });
add("Reconcile", 370);
add("Redemption", 50, { target: 2, day: "2024-03-01" });
add("Expense", 10.53, { day: "2024-03-02" });
const data = { events, people: [{ id: "1", name: "Example" }] };
const feb = position(data, "2024", "02", "2024-03-04");
assert.equal(feb.cutoff, "2024-02-29");
assert.equal(feb.comparable, "2023-02-28");
assert.equal(feb.previous.income, 3000);
assert.equal(feb.cashBalance, 37000);
assert.equal(feb.invested, 20000);
assert.equal(feb.capital, 57000);
assert.equal(feb.difference, 0);
assert.deepEqual(feb.age, [0, 0, 2000]);
assert.equal(feb.active[0].projected, 22000);
assert.equal(feb.welfare.net, -2000);
assert.deepEqual(feb.activity, { income: 6000, expense: 2000, net: 4000 });
const march = position(data, "2024", "", "2024-03-04");
assert.equal(march.capital, 55947);
assert.equal(march.months.length, 3);
assert.equal(march.invested, 15000);
assert.equal(march.difference, 0);
const empty = position({ events: [], people: [] }, "2024", "", "2024-03-04");
assert.equal(empty.outstanding, 0);
assert.equal(empty.difference, null);
const book = workbook({
  Summary: [
    ["Date", "NGN"],
    [march.cutoff, march.capital / 100],
  ],
  Transactions: [["Name"], ["=Example & <club>"]],
});
assert.equal(new Uint8Array(await book.arrayBuffer())[0], 80);
if (process.argv[2])
  (await import("node:fs")).writeFileSync(
    process.argv[2],
    new Uint8Array(await book.arrayBuffer()),
  );
console.log(
  "Overview dates, cash, principal, ageing, reversals, bank checks and export passed",
);
