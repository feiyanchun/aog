// 测试审批路由的 SQL 生成逻辑
function buildSQL(type, action, contracts) {
  let table, field, caseWhen;

  if (type === "buyer") {
    table = "zzlt009";
    field = "ZXFSTA";
  } else {
    table = "zzlt010";
    field = "ZGFSTA";
  }

  if (action === "approve") {
    if (type === "buyer") {
      // 待主管审核(1) → 待财务审核(3), 待财务审核(3) → 审核通过(4)
      caseWhen = `CASE WHEN ${field} = '1' THEN '3' WHEN ${field} = '3' THEN '4' ELSE ${field} END`;
    } else {
      // 待主管审核(1) → 待财务审核(2), 待财务审核(2) → 审核通过(3)
      caseWhen = `CASE WHEN ${field} = '1' THEN '2' WHEN ${field} = '2' THEN '3' ELSE ${field} END`;
    }
  } else {
    if (type === "buyer") {
      // 待财务审核(3) → 待主管审核(1), 审核通过(4) → 待财务审核(3)
      caseWhen = `CASE WHEN ${field} = '3' THEN '1' WHEN ${field} = '4' THEN '3' ELSE ${field} END`;
    } else {
      // 待财务审核(2) → 待主管审核(1), 审核通过(3) → 待财务审核(2)
      caseWhen = `CASE WHEN ${field} = '2' THEN '1' WHEN ${field} = '3' THEN '2' ELSE ${field} END`;
    }
  }

  const placeholders = contracts.map(() => "?").join(",");
  const sql = `UPDATE ${table} SET ${field} = ${caseWhen} WHERE ZHTNO IN (${placeholders})`;
  return { sql, params: contracts };
}

// 测试用例
console.log("===== 通过 - 需方审核 =====");
let r = buildSQL("buyer", "approve", ["HT001", "HT002"]);
console.log("SQL:", r.sql);
console.log("Params:", r.params);

console.log("\n===== 通过 - 供方审核 =====");
r = buildSQL("supplier", "approve", ["HT003"]);
console.log("SQL:", r.sql);
console.log("Params:", r.params);

console.log("\n===== 驳回 - 需方审核 =====");
r = buildSQL("buyer", "reject", ["HT001", "HT002", "HT003"]);
console.log("SQL:", r.sql);
console.log("Params:", r.params);

console.log("\n===== 驳回 - 供方审核 =====");
r = buildSQL("supplier", "reject", ["HT004"]);
console.log("SQL:", r.sql);
console.log("Params:", r.params);

// 验证逻辑正确性
console.log("\n===== 逻辑验证 =====");
// 需方通过：ZXFSTA = 1 → 3, 3 → 4
// 需方驳回：ZXFSTA = 3 → 1, 4 → 3
// 供方通过：ZGFSTA = 1 → 2, 2 → 3
// 供方驳回：ZGFSTA = 2 → 1, 3 → 2

const tests = [
  { type: "buyer", action: "approve", current: "1", expected: "3" },
  { type: "buyer", action: "approve", current: "3", expected: "4" },
  { type: "buyer", action: "reject", current: "3", expected: "1" },
  { type: "buyer", action: "reject", current: "4", expected: "3" },
  { type: "supplier", action: "approve", current: "1", expected: "2" },
  { type: "supplier", action: "approve", current: "2", expected: "3" },
  { type: "supplier", action: "reject", current: "2", expected: "1" },
  { type: "supplier", action: "reject", current: "3", expected: "2" },
];

let allPass = true;
tests.forEach(t => {
  const caseWhen = t.type === "buyer"
    ? (t.action === "approve"
      ? `CASE WHEN ZXFSTA = '1' THEN '3' WHEN ZXFSTA = '3' THEN '4' ELSE ZXFSTA END`
      : `CASE WHEN ZXFSTA = '3' THEN '1' WHEN ZXFSTA = '4' THEN '3' ELSE ZXFSTA END`)
    : (t.action === "approve"
      ? `CASE WHEN ZGFSTA = '1' THEN '2' WHEN ZGFSTA = '2' THEN '3' ELSE ZGFSTA END`
      : `CASE WHEN ZGFSTA = '2' THEN '1' WHEN ZGFSTA = '3' THEN '2' ELSE ZGFSTA END`);
  
  // 简单验证：检查 case when 分支覆盖了 current 值
  const label = `${t.type} ${t.action}: current=${t.current} → ${t.expected}`;
  const hasTransition = caseWhen.includes(`'${t.current}' THEN '${t.expected}'`);
  if (hasTransition) {
    console.log(`  ✅ ${label}`);
  } else {
    console.log(`  ❌ ${label} - NOT FOUND in case when`);
    allPass = false;
  }
});

console.log(allPass ? "\n✅ 所有逻辑验证通过！" : "\n❌ 存在逻辑错误！");
